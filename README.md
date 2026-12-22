<div align="center">
  <img src="./public/pwa-192x192.png" alt="LookUp logo" width="96" height="96" />

  <h1>LookUp</h1>

  <p><strong>Realtime flight radar &amp; airport arrivals/departures PWA</strong></p>

  <p>
    <a href="https://ozlphrt.github.io/LookUp/"><strong>Open Live App &rarr;</strong></a>
    &nbsp;&middot;&nbsp;
    <a href="https://github.com/ozlphrt/LookUp/actions/workflows/deploy-pages.yml">
      <img src="https://github.com/ozlphrt/LookUp/actions/workflows/deploy-pages.yml/badge.svg" alt="Deploy to GitHub Pages" align="center" />
    </a>
  </p>
</div>

---

LookUp tracks nearby aircraft in real time on a custom-styled terrain map and surfaces live airport arrival/departure boards — installable on mobile and desktop as a Progressive Web App.

## Features

- **Dual Cartographic Themes:**
  - *Midnight Aviation* — deep navy moonlit elevation relief, restrained warm-gold arterial road network, subdued coastlines, and glowing selected-flight tracks.
  - *Alpine* — calm overcast-slate light theme tuned for glare-free readability with crisp high-contrast aircraft silhouettes.
- **Smooth 60 FPS Tracking:** Dead-reckoning interpolation with smooth error reconciliation, geodesic scan-radius rings, short observation wakes, and full flown tracks since takeoff.
- **Terrain & Vector Cartography:** MapLibre GL JS rendering OpenFreeMap vector tiles over AWS Terrarium DEM multidirectional hillshade and GPU color relief.
- **Search & Map Exploration:** GPS location reticle inside the search bar, IATA/ICAO/city autocomplete, and tappable city/town labels directly on the map.
- **Live Airport Boards:** Nearby arrivals and departures inferred from live ADS-B traffic, with optional scheduled gates/terminals via AirLabs.
- **Installable PWA:** Responsive mobile-first bottom sheet UI, offline-ready Workbox service worker, and custom Midnight Aviation icons.

## Tech Stack & Data Sources

| Layer | Technology / Source |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS 4, `vite-plugin-pwa` |
| **Mapping & Terrain** | MapLibre GL JS v6, OpenFreeMap vector tiles, AWS Terrarium DEM |
| **Live ADS-B & Tracks** | `adsb.lol`, `adsb.fi` v3, OpenSky Network (with rate-limit cooldown & backoff) |
| **Route & Aircraft Enrichment** | `hexdb.io` (local proxy), `vrs-standing-data.adsb.lol` & `api.adsbdb.com` (static host) |
| **Geocoding** | OpenStreetMap Nominatim |
| **Optional Schedules & Flight Numbers** | [AirLabs API](https://airlabs.co/) (user-supplied key stored in `localStorage`) |

## Getting Started

```bash
git clone https://github.com/ozlphrt/LookUp.git
cd LookUp
npm install
npm run dev
```

Open `http://localhost:5175/`. Local dev and preview servers proxy live ADS-B, trace, geocoding, and enrichment calls through `/api/*`.

### Commands

```bash
npm test                               # Run Vitest unit tests
npm run typecheck                      # TypeScript check (no emit)
npm run build                          # Standard production build
GITHUB_PAGES=true npm run build        # Build with /LookUp/ base path for GitHub Pages
```

## Optional AirLabs API Key

Live radar works free with **no API key** using open ADS-B feeds (`adsb.lol`, `adsb.fi`, OpenSky Network).

Numeric ATC callsigns (e.g., `KAL082 → KE 82`, `THY1 → TK 1`) convert automatically. To unlock **commercial boarding-pass flight numbers** for randomized alphanumeric European Eurocontrol callsigns (e.g., `THY6RH`), **gates/terminals/scheduled times**, and an extra **direct-CORS live-flight fallback** on static hosting:

1. Grab a free API key from [airlabs.co](https://airlabs.co/).
2. Tap the top-left **LookUp logo** in the app to open **Settings**.
3. Paste your key into **AirLabs API Key** (stored locally in your browser only).

## Deployment

### Deploy on Vercel (Recommended for Live Mobile Radar)

LookUp includes [`vercel.json`](./vercel.json) and serverless `/api/*` proxies (`adsb` with automatic `adsb.fi` fallback, `opensky`, `track`, `hexdb`, `geocode`, and `airlabs`) so live flights and tracks work reliably from mobile browsers with zero CORS issues or API keys required.

**[Import & Deploy on Vercel &rarr;](https://vercel.com/new/clone?repository-url=https://github.com/ozlphrt/LookUp)**

### GitHub Pages

Pushes to `main` automatically run tests, type-check, build with `GITHUB_PAGES=true`, and deploy to **https://ozlphrt.github.io/LookUp/** via [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml).

On static GitHub Pages without a `VITE_API_BASE` backend proxy configured, browsers may hit CORS/rate-limit blocks on public relays unless a free AirLabs API key is entered in **Settings** (which uses AirLabs' direct CORS endpoint).
