const SETTINGS_STORAGE_KEY = 'lookup_settings_v1';

const CORS_PROXIES: Array<(url: string) => string> = [
  (url) => `https://corsproxy.io/?url=${encodeURIComponent(url)}`,
  (url) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
  (url) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}`,
];

let preferredProxyIndex = 0;

export class HttpStatusError extends Error {
  status: number;
  retryAfter: string | null;

  constructor(status: number, retryAfter: string | null = null, message?: string) {
    super(message ?? `HTTP ${status}`);
    this.name = 'HttpStatusError';
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

export function getApiBase(): string {
  const raw = import.meta.env.VITE_API_BASE;
  return typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : '';
}

export function isStaticHosted(): boolean {
  if (typeof window === 'undefined' || import.meta.env.DEV || Boolean(getApiBase())) return false;
  return window.location.hostname.endsWith('.github.io');
}

export function getSavedAirlabsApiKey(): string {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { airlabsApiKey?: unknown };
    return typeof parsed.airlabsApiKey === 'string' ? parsed.airlabsApiKey.trim() : '';
  } catch {
    return '';
  }
}

async function tryFetchJson<T>(
  url: string,
  timeoutMs: number,
  outerSignal?: AbortSignal
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  outerSignal?.addEventListener('abort', onAbort, { once: true });

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (res.status === 429) {
      throw new HttpStatusError(429, res.headers.get('Retry-After'));
    }
    if (!res.ok) {
      throw new HttpStatusError(res.status, res.headers.get('Retry-After'));
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
    outerSignal?.removeEventListener('abort', onAbort);
  }
}

export async function fetchUpstreamJson<T>(
  upstreamUrl: string,
  timeoutMs = 8000,
  signal?: AbortSignal
): Promise<T> {
  let lastError: unknown;
  const relayTimeoutMs = Math.min(timeoutMs, 3500);

  try {
    return await tryFetchJson<T>(upstreamUrl, relayTimeoutMs, signal);
  } catch (err) {
    if (signal?.aborted) throw err;
    if (err instanceof HttpStatusError && err.status === 429) throw err;
    lastError = err;
  }

  for (let offset = 0; offset < CORS_PROXIES.length; offset++) {
    const idx = (preferredProxyIndex + offset) % CORS_PROXIES.length;
    const proxiedUrl = CORS_PROXIES[idx](upstreamUrl);
    try {
      const data = await tryFetchJson<T>(proxiedUrl, relayTimeoutMs, signal);
      preferredProxyIndex = idx;
      return data;
    } catch (err) {
      if (signal?.aborted) throw err;
      if (err instanceof HttpStatusError && err.status === 429) throw err;
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Failed to fetch upstream JSON');
}
