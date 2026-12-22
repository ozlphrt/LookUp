import { angleDiffDeg, bearingDeg, haversineNm } from '../utils/geo';
import { fetchUpstreamJson, getApiBase, isStaticHosted } from './apiTransport';

export interface TrackPoint {
  lat: number;
  lon: number;
  altFt: number | 'ground' | null;
  timestampSec: number;
}

export interface AdsbTraceRaw {
  timestamp?: number;
  trace?: unknown[];
}

export interface OpenSkyTrackRaw {
  path?: Array<[number, number | null, number | null, number | null, number | null, boolean]>;
}

const MAX_GAP_SEC = 1200; // 20 minutes
const MAX_POINTS = 260;

function downsampleTrack(points: TrackPoint[]): TrackPoint[] {
  if (points.length <= MAX_POINTS) return points;

  const result: TrackPoint[] = [points[0]];
  let lastKept = points[0];
  let prevHeading: number | null = null;

  for (let i = 1; i < points.length - 1; i++) {
    const pt = points[i];
    const dist = haversineNm(lastKept.lat, lastKept.lon, pt.lat, pt.lon);
    const heading: number | null =
      dist > 0.05 ? bearingDeg(lastKept.lat, lastKept.lon, pt.lat, pt.lon) : prevHeading;
    const turn =
      prevHeading !== null && heading !== null ? angleDiffDeg(prevHeading, heading) : 0;

    if (dist >= 0.45 || turn >= 8) {
      result.push(pt);
      lastKept = pt;
      prevHeading = heading;
    }
  }

  result.push(points[points.length - 1]);

  if (result.length > MAX_POINTS) {
    const stride = Math.ceil((result.length - 2) / (MAX_POINTS - 2));
    const thinned: TrackPoint[] = [result[0]];
    for (let i = stride; i < result.length - 1; i += stride) {
      thinned.push(result[i]);
    }
    thinned.push(result[result.length - 1]);
    return thinned;
  }

  return result;
}

export function extractCurrentLegFromAdsbTrace(
  raw: AdsbTraceRaw,
  currentCallsign?: string
): TrackPoint[] {
  const trace = raw.trace;
  if (!Array.isArray(trace) || trace.length === 0) return [];

  const baseTs = typeof raw.timestamp === 'number' ? raw.timestamp : 0;
  let activeCallsign = currentCallsign ? currentCallsign.trim().toUpperCase() : '';
  const legReversed: TrackPoint[] = [];
  let prevTs: number | null = null;
  let wasAirborne = false;

  for (let i = trace.length - 1; i >= 0; i--) {
    const row = trace[i];
    if (!Array.isArray(row) || row.length < 4) continue;

    const offsetSec = typeof row[0] === 'number' ? row[0] : NaN;
    const lat = typeof row[1] === 'number' ? row[1] : NaN;
    const lon = typeof row[2] === 'number' ? row[2] : NaN;
    if (!Number.isFinite(offsetSec) || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const ts = baseTs + offsetSec;
    if (prevTs !== null && prevTs - ts > MAX_GAP_SEC) {
      break;
    }

    const meta =
      row[8] && typeof row[8] === 'object' ? (row[8] as { flight?: string }) : null;
    const rowFlight = typeof meta?.flight === 'string' ? meta.flight.trim().toUpperCase() : '';
    if (rowFlight) {
      if (!activeCallsign) {
        activeCallsign = rowFlight;
      } else if (rowFlight !== activeCallsign) {
        break;
      }
    }

    const rawAlt = row[3];
    const altFt: number | 'ground' | null =
      rawAlt === 'ground'
        ? 'ground'
        : typeof rawAlt === 'number' && Number.isFinite(rawAlt)
          ? rawAlt
          : null;
    const flags = typeof row[6] === 'number' ? row[6] : 0;

    if (wasAirborne && altFt === 'ground') {
      // Include liftoff/ground boundary point, then stop before previous landing
      legReversed.push({ lat, lon, altFt, timestampSec: ts });
      break;
    }

    if ((flags & 2) !== 0 && legReversed.length > 0) {
      // readsb leg-start flag
      legReversed.push({ lat, lon, altFt, timestampSec: ts });
      break;
    }

    legReversed.push({ lat, lon, altFt, timestampSec: ts });
    prevTs = ts;

    if (typeof altFt === 'number' && altFt > 1500) {
      wasAirborne = true;
    }
  }

  return downsampleTrack(legReversed.reverse());
}

export function extractLegFromOpenSkyTrack(raw: OpenSkyTrackRaw): TrackPoint[] {
  const path = raw.path;
  if (!Array.isArray(path) || path.length === 0) return [];

  const legReversed: TrackPoint[] = [];
  let prevTs: number | null = null;
  let wasAirborne = false;

  for (let i = path.length - 1; i >= 0; i--) {
    const row = path[i];
    if (!Array.isArray(row) || row.length < 6) continue;

    const ts = row[0];
    const lat = row[1];
    const lon = row[2];
    const altM = row[3];
    const onGround = Boolean(row[5]);

    if (typeof ts !== 'number' || typeof lat !== 'number' || typeof lon !== 'number') continue;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    if (prevTs !== null && prevTs - ts > MAX_GAP_SEC) {
      break;
    }

    const altFt: number | 'ground' | null = onGround
      ? 'ground'
      : typeof altM === 'number' && Number.isFinite(altM)
        ? Math.round(altM * 3.28084)
        : null;

    if (wasAirborne && onGround) {
      legReversed.push({ lat, lon, altFt, timestampSec: ts });
      break;
    }

    legReversed.push({ lat, lon, altFt, timestampSec: ts });
    prevTs = ts;

    if (typeof altM === 'number' && altM > 450 && !onGround) {
      wasAirborne = true;
    }
  }

  return downsampleTrack(legReversed.reverse());
}

export function splitAntimeridianSegments(
  points: Array<[number, number]>
): Array<Array<[number, number]>> {
  if (points.length === 0) return [];
  const segments: Array<Array<[number, number]>> = [[points[0]]];

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    if (Math.abs(cur[1] - prev[1]) > 180) {
      segments.push([cur]);
    } else {
      segments[segments.length - 1].push(cur);
    }
  }

  return segments;
}

const CACHE_TTL_MS = 45_000;
const trackCache = new Map<
  string,
  { fetchedAt: number; points: TrackPoint[]; source: 'adsb.lol' | 'opensky' | null }
>();

export async function fetchAircraftTrack(
  hex: string,
  currentCallsign?: string,
  signal?: AbortSignal
): Promise<{ points: TrackPoint[]; source: 'adsb.lol' | 'opensky' | null }> {
  const key = hex.trim().toLowerCase();
  if (!key) return { points: [], source: null };

  const cached = trackCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return { points: cached.points, source: cached.source };
  }

  try {
    if (isStaticHosted()) {
      const sub = key.slice(-2);
      const adsbCandidates = [
        `https://globe.adsb.lol/data/traces/${encodeURIComponent(sub)}/trace_full_${encodeURIComponent(key)}.json`,
        `https://globe.adsb.lol/data/traces/${encodeURIComponent(sub)}/trace_recent_${encodeURIComponent(key)}.json`,
      ];

      for (const traceUrl of adsbCandidates) {
        try {
          const traceData = await fetchUpstreamJson<AdsbTraceRaw>(traceUrl, 7000, signal);
          if (traceData && Array.isArray(traceData.trace) && traceData.trace.length > 0) {
            const points = extractCurrentLegFromAdsbTrace(traceData, currentCallsign);
            trackCache.set(key, { fetchedAt: Date.now(), points, source: 'adsb.lol' });
            return { points, source: 'adsb.lol' };
          }
        } catch (err) {
          if (signal?.aborted) throw err;
        }
      }

      try {
        const osData = await fetchUpstreamJson<OpenSkyTrackRaw>(
          `https://opensky-network.org/api/tracks/all?icao24=${encodeURIComponent(key)}&time=0`,
          8000,
          signal
        );
        if (osData && Array.isArray(osData.path) && osData.path.length > 0) {
          const points = extractLegFromOpenSkyTrack(osData);
          trackCache.set(key, { fetchedAt: Date.now(), points, source: 'opensky' });
          return { points, source: 'opensky' };
        }
      } catch (err) {
        if (signal?.aborted) throw err;
      }

      trackCache.set(key, { fetchedAt: Date.now(), points: [], source: null });
      return { points: [], source: null };
    }

    const res = await fetch(`${getApiBase()}/api/track/${encodeURIComponent(key)}`, { signal });
    if (!res.ok) return { points: [], source: null };
    const payload = (await res.json()) as {
      found: boolean;
      source: 'adsb.lol' | 'opensky' | null;
      data: unknown;
    };
    if (!payload.found || !payload.data || !payload.source) {
      trackCache.set(key, { fetchedAt: Date.now(), points: [], source: null });
      return { points: [], source: null };
    }

    const points =
      payload.source === 'adsb.lol'
        ? extractCurrentLegFromAdsbTrace(payload.data as AdsbTraceRaw, currentCallsign)
        : extractLegFromOpenSkyTrack(payload.data as OpenSkyTrackRaw);

    trackCache.set(key, { fetchedAt: Date.now(), points, source: payload.source });
    return { points, source: payload.source };
  } catch (err) {
    if (signal?.aborted) throw err;
    return { points: [], source: null };
  }
}
