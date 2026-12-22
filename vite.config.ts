import { defineConfig, type Connect, type Plugin, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

function createHexdbMiddleware(): Connect.NextHandleFunction {
  return async (req, res, next) => {
    const rawUrl = (req as { url?: string }).url ?? '';
    if (!rawUrl.startsWith('/api/hexdb/')) {
      next();
      return;
    }

    const upstreamPath = rawUrl.replace(/^\/api\/hexdb/, '');
    const upstreamUrl = `https://hexdb.io/api/v1${upstreamPath}`;
    res.setHeader('Content-Type', 'application/json');

    const g = globalThis as unknown as {
      AbortController: new () => { signal: unknown; abort: () => void };
      setTimeout: (fn: () => void, ms: number) => unknown;
      clearTimeout: (id: unknown) => void;
      fetch: (
        url: string,
        init: { headers: Record<string, string>; signal: unknown }
      ) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;
    };

    const controller = new g.AbortController();
    const timer = g.setTimeout(() => controller.abort(), 6000);
    try {
      const upstream = await g.fetch(upstreamUrl, {
        headers: { 'User-Agent': 'LookUpFlightPWA/1.0' },
        signal: controller.signal,
      });
      if (!upstream.ok) {
        res.statusCode = 200;
        res.end(JSON.stringify({ found: false, data: null }));
        return;
      }
      const data = await upstream.json();
      res.statusCode = 200;
      res.end(JSON.stringify({ found: true, data }));
    } catch {
      res.statusCode = 200;
      res.end(JSON.stringify({ found: false, data: null }));
    } finally {
      g.clearTimeout(timer);
    }
  };
}

function hexdbSoftProxy(): Plugin {
  return {
    name: 'hexdb-soft-proxy',
    configureServer(server) {
      server.middlewares.use(createHexdbMiddleware());
    },
    configurePreviewServer(server) {
      server.middlewares.use(createHexdbMiddleware());
    },
  };
}

function createTrackMiddleware(): Connect.NextHandleFunction {
  return async (req, res, next) => {
    const rawUrl = (req as { url?: string }).url ?? '';
    if (!rawUrl.startsWith('/api/track/')) {
      next();
      return;
    }

    res.setHeader('Content-Type', 'application/json');
    const hexRaw = rawUrl.replace(/^\/api\/track\//, '').split('?')[0].trim().toLowerCase();
    if (!/^[0-9a-f]{4,8}$/.test(hexRaw)) {
      res.statusCode = 200;
      res.end(JSON.stringify({ found: false, source: null, data: null }));
      return;
    }

    const g = globalThis as unknown as {
      AbortController: new () => { signal: unknown; abort: () => void };
      setTimeout: (fn: () => void, ms: number) => unknown;
      clearTimeout: (id: unknown) => void;
      fetch: (
        url: string,
        init: { headers: Record<string, string>; signal: unknown }
      ) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;
    };

    const sub = hexRaw.slice(-2);
    const candidates: Array<{ url: string; source: 'adsb.lol' | 'opensky' }> = [
      {
        url: `https://globe.adsb.lol/data/traces/${sub}/trace_full_${hexRaw}.json`,
        source: 'adsb.lol',
      },
      {
        url: `https://globe.adsb.lol/data/traces/${sub}/trace_recent_${hexRaw}.json`,
        source: 'adsb.lol',
      },
      {
        url: `https://opensky-network.org/api/tracks/all?icao24=${hexRaw}&time=0`,
        source: 'opensky',
      },
    ];

    for (const candidate of candidates) {
      const controller = new g.AbortController();
      const timer = g.setTimeout(() => controller.abort(), 6000);
      try {
        const upstream = await g.fetch(candidate.url, {
          headers: { 'User-Agent': 'LookUpFlightPWA/1.0' },
          signal: controller.signal,
        });
        if (!upstream.ok) continue;
        const data = await upstream.json();
        const hasPoints =
          candidate.source === 'adsb.lol'
            ? Array.isArray((data as { trace?: unknown[] })?.trace) &&
              ((data as { trace?: unknown[] }).trace?.length ?? 0) > 1
            : Array.isArray((data as { path?: unknown[] })?.path) &&
              ((data as { path?: unknown[] }).path?.length ?? 0) > 1;
        if (!hasPoints) continue;
        res.statusCode = 200;
        res.end(JSON.stringify({ found: true, source: candidate.source, data }));
        return;
      } catch {
        // try next source
      } finally {
        g.clearTimeout(timer);
      }
    }

    res.statusCode = 200;
    res.end(JSON.stringify({ found: false, source: null, data: null }));
  };
}

function trackSoftProxy(): Plugin {
  return {
    name: 'track-soft-proxy',
    configureServer(server) {
      server.middlewares.use(createTrackMiddleware());
    },
    configurePreviewServer(server) {
      server.middlewares.use(createTrackMiddleware());
    },
  };
}

const apiProxy: Record<string, ProxyOptions> = {
  '/api/adsb': {
    target: 'https://api.adsb.lol',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/api\/adsb/, ''),
    headers: { 'User-Agent': 'LookUpFlightPWA/1.0' },
  },
  '/api/opensky': {
    target: 'https://opensky-network.org/api',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/api\/opensky/, ''),
    headers: { 'User-Agent': 'LookUpFlightPWA/1.0' },
  },
  '/api/geocode': {
    target: 'https://nominatim.openstreetmap.org',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/api\/geocode/, ''),
    headers: { 'User-Agent': 'LookUpFlightPWA/1.0' },
  },
  '/api/airlabs': {
    target: 'https://airlabs.co/api/v9',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/api\/airlabs/, ''),
    headers: { 'User-Agent': 'LookUpFlightPWA/1.0' },
  },
};

const nodeEnv = (
  globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }
).process?.env;
const isGitHubPages = nodeEnv?.GITHUB_PAGES === 'true';

export default defineConfig({
  base: isGitHubPages ? '/LookUp/' : '/',
  plugins: [
    hexdbSoftProxy(),
    trackSoftProxy(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'pwa-192x192.png', 'pwa-512x512.png'],
      manifest: {
        name: 'LookUp — Realtime Flight Radar',
        short_name: 'LookUp',
        description: 'Live nearby aircraft radar & airport arrivals/departures board',
        theme_color: '#071425',
        background_color: '#071425',
        display: 'standalone',
        orientation: 'any',
        start_url: './',
        scope: './',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2}'],
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'openfreemap-vector-tiles',
              expiration: {
                maxEntries: 500,
                maxAgeSeconds: 60 * 60 * 24 * 14,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/s3\.amazonaws\.com\/elevation-tiles-prod\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'terrarium-dem-tiles',
              expiration: {
                maxEntries: 250,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
  server: {
    port: 5175,
    open: false,
    proxy: apiProxy,
  },
  preview: {
    port: 4175,
    open: false,
    proxy: apiProxy,
  },
});
