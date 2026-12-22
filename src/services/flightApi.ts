import type { Flight, FlightPhase, FlightSource } from '../types/flight';
import {
  formatFlightNumberFromCallsign,
  inferAirlineFromCallsign,
  parseFlightSearchQuery,
  type FlightSearchQuery,
} from '../data/airlines';
import { AIRCRAFT_TYPE_NAMES } from '../data/aircraftTypes';
import { bearingDeg, haversineNm, nmToLatLonBounds } from '../utils/geo';
import {
  fetchUpstreamJson,
  getApiBase,
  getSavedAirlabsApiKey,
  HttpStatusError,
  isStaticHosted,
} from './apiTransport';

interface AdsbAircraftRaw {
  hex?: string;
  flight?: string;
  r?: string;
  t?: string;
  desc?: string;
  alt_baro?: number | 'ground';
  alt_geom?: number;
  gs?: number;
  track?: number;
  baro_rate?: number;
  geom_rate?: number;
  squawk?: string;
  emergency?: string;
  category?: string;
  lat?: number;
  lon?: number;
  seen_pos?: number;
  seen?: number;
}

interface AdsbResponseRaw {
  ac?: AdsbAircraftRaw[];
  now?: number;
}

interface OpenSkyResponseRaw {
  time?: number;
  states?: Array<Array<string | number | boolean | null>> | null;
}

function derivePhase(
  altitudeFt: number | 'ground' | null,
  verticalRateFpm: number | null
): FlightPhase {
  if (altitudeFt === 'ground') return 'ground';
  if (verticalRateFpm !== null && verticalRateFpm > 250) return 'climbing';
  if (verticalRateFpm !== null && verticalRateFpm < -250) return 'descending';
  return 'cruising';
}

export function normalizeAdsbResponse(
  data: AdsbResponseRaw,
  focusLat: number,
  focusLon: number,
  fetchedAt = Date.now()
): Flight[] {
  const list = data.ac;
  if (!Array.isArray(list)) return [];

  const flights: Flight[] = [];

  for (const ac of list) {
    if (
      typeof ac.lat !== 'number' ||
      typeof ac.lon !== 'number' ||
      !Number.isFinite(ac.lat) ||
      !Number.isFinite(ac.lon) ||
      !ac.hex
    ) {
      continue;
    }

    const hex = ac.hex.toLowerCase().trim();
    const callsign = (ac.flight ?? '').trim() || hex.toUpperCase();
    const altFt: number | 'ground' | null =
      ac.alt_baro === 'ground'
        ? 'ground'
        : typeof ac.alt_baro === 'number' && Number.isFinite(ac.alt_baro)
          ? Math.round(ac.alt_baro)
          : typeof ac.alt_geom === 'number' && Number.isFinite(ac.alt_geom)
            ? Math.round(ac.alt_geom)
            : null;
    const gs = typeof ac.gs === 'number' && Number.isFinite(ac.gs) ? ac.gs : null;
    const track =
      typeof ac.track === 'number' && Number.isFinite(ac.track)
        ? ((ac.track % 360) + 360) % 360
        : null;
    const vrate =
      typeof ac.baro_rate === 'number' && Number.isFinite(ac.baro_rate)
        ? ac.baro_rate
        : typeof ac.geom_rate === 'number' && Number.isFinite(ac.geom_rate)
          ? ac.geom_rate
          : null;
    const typeCode = ac.t?.trim().toUpperCase() || undefined;
    const model = typeCode ? AIRCRAFT_TYPE_NAMES[typeCode] ?? ac.desc?.trim() : ac.desc?.trim();

    flights.push({
      hex,
      callsign,
      flightNumber: formatFlightNumberFromCallsign(callsign),
      registration: ac.r?.trim() || undefined,
      aircraftType: typeCode,
      aircraftModel: model || undefined,
      airline: inferAirlineFromCallsign(callsign),
      category: ac.category?.trim() || undefined,
      lat: ac.lat,
      lon: ac.lon,
      altitudeFt: altFt,
      groundSpeedKt: gs,
      trackDeg: track,
      verticalRateFpm: vrate,
      squawk: ac.squawk?.trim() || undefined,
      emergency: ac.emergency && ac.emergency !== 'none' ? ac.emergency : undefined,
      seenSec: typeof ac.seen_pos === 'number' ? ac.seen_pos : typeof ac.seen === 'number' ? ac.seen : 0,
      distanceNm: haversineNm(focusLat, focusLon, ac.lat, ac.lon),
      bearingFromFocusDeg: bearingDeg(focusLat, focusLon, ac.lat, ac.lon),
      phase: derivePhase(altFt, vrate),
      source: 'adsb.lol',
      updatedAt: fetchedAt,
    });
  }

  return flights.sort((a, b) => a.distanceNm - b.distanceNm);
}

export function normalizeOpenSkyResponse(
  data: OpenSkyResponseRaw,
  focusLat: number,
  focusLon: number,
  fetchedAt = Date.now()
): Flight[] {
  const states = data.states;
  if (!Array.isArray(states)) return [];

  const flights: Flight[] = [];

  for (const s of states) {
    const icao24 = typeof s[0] === 'string' ? s[0].toLowerCase().trim() : '';
    const lon = typeof s[5] === 'number' ? s[5] : null;
    const lat = typeof s[6] === 'number' ? s[6] : null;
    if (!icao24 || lat === null || lon === null || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      continue;
    }

    const callsignRaw = typeof s[1] === 'string' ? s[1].trim() : '';
    const callsign = callsignRaw || icao24.toUpperCase();
    const onGround = Boolean(s[8]);
    const baroAltM = typeof s[7] === 'number' ? s[7] : null;
    const geoAltM = typeof s[13] === 'number' ? s[13] : null;
    const velocityMs = typeof s[9] === 'number' ? s[9] : null;
    const trueTrack = typeof s[10] === 'number' ? s[10] : null;
    const verticalMs = typeof s[11] === 'number' ? s[11] : null;
    const squawk = typeof s[14] === 'string' ? s[14].trim() : undefined;
    const lastContact = typeof s[4] === 'number' ? s[4] : null;
    const refTime = typeof data.time === 'number' ? data.time : Math.floor(fetchedAt / 1000);

    const altFt: number | 'ground' | null = onGround
      ? 'ground'
      : baroAltM !== null
        ? Math.round(baroAltM * 3.28084)
        : geoAltM !== null
          ? Math.round(geoAltM * 3.28084)
          : null;
    const gs = velocityMs !== null ? velocityMs * 1.94384 : null;
    const vrate = verticalMs !== null ? verticalMs * 196.85 : null;
    const track = trueTrack !== null ? ((trueTrack % 360) + 360) % 360 : null;
    const seenSec = lastContact !== null ? Math.max(0, refTime - lastContact) : 0;

    flights.push({
      hex: icao24,
      callsign,
      flightNumber: formatFlightNumberFromCallsign(callsign),
      airline: inferAirlineFromCallsign(callsign),
      lat,
      lon,
      altitudeFt: altFt,
      groundSpeedKt: gs,
      trackDeg: track,
      verticalRateFpm: vrate,
      squawk: squawk || undefined,
      seenSec,
      distanceNm: haversineNm(focusLat, focusLon, lat, lon),
      bearingFromFocusDeg: bearingDeg(focusLat, focusLon, lat, lon),
      phase: derivePhase(altFt, vrate),
      source: 'opensky',
      updatedAt: fetchedAt,
    });
  }

  return flights.sort((a, b) => a.distanceNm - b.distanceNm);
}

async function fetchWithTimeout(
  url: string,
  timeoutMs: number,
  externalSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onAbort);

  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onAbort);
  }
}

let adsbCooldownUntilMs = 0;
let adsb429Count = 0;
let openskyCooldownUntilMs = 0;
let opensky429Count = 0;

export function computeRetryCooldownMs(
  retryAfterHeader: string | null,
  consecutive429: number,
  baseMs = 90_000,
  maxMs = 300_000
): number {
  if (retryAfterHeader) {
    const parsedSec = Number(retryAfterHeader.trim());
    if (Number.isFinite(parsedSec) && parsedSec > 0) {
      return Math.min(maxMs, Math.max(15_000, parsedSec * 1000));
    }
  }
  return Math.min(maxMs, baseMs * Math.pow(2, Math.max(0, consecutive429 - 1)));
}

export function resetFeedCooldowns(): void {
  adsbCooldownUntilMs = 0;
  adsb429Count = 0;
  openskyCooldownUntilMs = 0;
  opensky429Count = 0;
}

interface AirLabsLiveFlightRaw {
  hex?: string;
  reg_number?: string;
  flag?: string;
  lat?: number;
  lng?: number;
  alt?: number;
  dir?: number;
  speed?: number;
  v_speed?: number;
  squawk?: string;
  flight_number?: string;
  flight_icao?: string;
  flight_iata?: string;
  dep_icao?: string;
  dep_iata?: string;
  arr_icao?: string;
  arr_iata?: string;
  airline_icao?: string;
  airline_iata?: string;
  aircraft_icao?: string;
  updated?: number;
  status?: string;
}

function normalizeAirLabsLiveResponse(
  items: AirLabsLiveFlightRaw[],
  focusLat: number,
  focusLon: number,
  fetchedAt = Date.now()
): Flight[] {
  const flights: Flight[] = [];
  const nowSec = Math.floor(fetchedAt / 1000);

  for (const item of items) {
    if (
      typeof item.lat !== 'number' ||
      typeof item.lng !== 'number' ||
      !Number.isFinite(item.lat) ||
      !Number.isFinite(item.lng) ||
      !item.hex
    ) {
      continue;
    }

    const hex = item.hex.toLowerCase().trim();
    const callsign =
      item.flight_icao?.trim().toUpperCase() ||
      item.flight_iata?.trim().toUpperCase() ||
      hex.toUpperCase();
    let flightNumber: string | undefined;
    if (item.flight_iata) {
      const m = /^([A-Z0-9]{2})(\d+)$/i.exec(item.flight_iata.trim());
      flightNumber = m
        ? `${m[1].toUpperCase()} ${Number(m[2])}`
        : item.flight_iata.trim().toUpperCase();
    } else {
      flightNumber = formatFlightNumberFromCallsign(callsign);
    }

    const isGround = item.status === 'landed' || item.alt === 0;
    const altFt: number | 'ground' | null = isGround
      ? 'ground'
      : typeof item.alt === 'number' && Number.isFinite(item.alt)
        ? Math.round(item.alt * 3.28084)
        : null;
    const gs =
      typeof item.speed === 'number' && Number.isFinite(item.speed)
        ? item.speed * 0.539957
        : null;
    const vrate =
      typeof item.v_speed === 'number' && Number.isFinite(item.v_speed)
        ? item.v_speed * 196.85
        : null;
    const track =
      typeof item.dir === 'number' && Number.isFinite(item.dir)
        ? ((item.dir % 360) + 360) % 360
        : null;
    const typeCode = item.aircraft_icao?.trim().toUpperCase() || undefined;
    const seenSec =
      typeof item.updated === 'number' && Number.isFinite(item.updated)
        ? Math.max(0, nowSec - item.updated)
        : 0;

    flights.push({
      hex,
      callsign,
      flightNumber,
      registration: item.reg_number?.trim() || undefined,
      aircraftType: typeCode,
      aircraftModel: typeCode ? AIRCRAFT_TYPE_NAMES[typeCode] : undefined,
      airline: inferAirlineFromCallsign(callsign),
      lat: item.lat,
      lon: item.lng,
      altitudeFt: altFt,
      groundSpeedKt: gs,
      trackDeg: track,
      verticalRateFpm: vrate,
      squawk: item.squawk?.trim() || undefined,
      seenSec,
      distanceNm: haversineNm(focusLat, focusLon, item.lat, item.lng),
      bearingFromFocusDeg: bearingDeg(focusLat, focusLon, item.lat, item.lng),
      phase: derivePhase(altFt, vrate),
      originIata: item.dep_iata?.trim().toUpperCase() || undefined,
      destinationIata: item.arr_iata?.trim().toUpperCase() || undefined,
      source: 'airlabs',
      updatedAt: fetchedAt,
    });
  }

  return flights.sort((a, b) => a.distanceNm - b.distanceNm);
}

export async function fetchLiveFlights(
  lat: number,
  lon: number,
  radiusNm: number,
  signal?: AbortSignal
): Promise<{ flights: Flight[]; source: FlightSource; fetchedAt: number }> {
  const fetchedAt = Date.now();
  const { lamin, lomin, lamax, lomax } = nmToLatLonBounds(lat, lon, radiusNm);

  if (isStaticHosted()) {
    // 1. AirLabs direct CORS first if user configured an API key (avoids public proxy timeouts)
    const airlabsKey = getSavedAirlabsApiKey();
    if (airlabsKey) {
      try {
        const res = await fetchWithTimeout(
          `https://airlabs.co/api/v9/flights?bbox=${lamin.toFixed(4)},${lomin.toFixed(4)},${lamax.toFixed(4)},${lomax.toFixed(4)}&api_key=${encodeURIComponent(airlabsKey)}`,
          8000,
          signal
        );
        if (res.ok) {
          const json = (await res.json()) as { response?: AirLabsLiveFlightRaw[] };
          if (Array.isArray(json.response)) {
            return {
              flights: normalizeAirLabsLiveResponse(json.response, lat, lon, fetchedAt),
              source: 'airlabs',
              fetchedAt,
            };
          }
        }
      } catch (err) {
        if (signal?.aborted) throw err;
      }
    }

    // 2. adsb.lol (direct or CORS relay fallback)
    if (fetchedAt >= adsbCooldownUntilMs) {
      try {
        const data = await fetchUpstreamJson<AdsbResponseRaw>(
          `https://api.adsb.lol/v2/point/${lat.toFixed(4)}/${lon.toFixed(4)}/${radiusNm}`,
          8000,
          signal
        );
        adsb429Count = 0;
        adsbCooldownUntilMs = 0;
        return {
          flights: normalizeAdsbResponse(data, lat, lon, fetchedAt),
          source: 'adsb.lol',
          fetchedAt,
        };
      } catch (err) {
        if (signal?.aborted) throw err;
        if (err instanceof HttpStatusError && err.status === 429) {
          adsb429Count += 1;
          adsbCooldownUntilMs =
            Date.now() +
            computeRetryCooldownMs(err.retryAfter, adsb429Count, 90_000, 300_000);
        }
      }
    }

    // 3. opendata.adsb.fi v3 (direct or CORS relay fallback)
    try {
      const data = await fetchUpstreamJson<AdsbResponseRaw>(
        `https://opendata.adsb.fi/api/v3/lat/${lat.toFixed(4)}/lon/${lon.toFixed(4)}/dist/${radiusNm}`,
        8000,
        signal
      );
      const flights = normalizeAdsbResponse(data, lat, lon, fetchedAt).map((f) => ({
        ...f,
        source: 'adsb.fi' as const,
      }));
      return { flights, source: 'adsb.fi', fetchedAt };
    } catch (err) {
      if (signal?.aborted) throw err;
    }

    // 4. OpenSky Network (direct or CORS relay fallback)
    if (Date.now() >= openskyCooldownUntilMs) {
      try {
        const data = await fetchUpstreamJson<OpenSkyResponseRaw>(
          `https://opensky-network.org/api/states/all?lamin=${lamin.toFixed(4)}&lomin=${lomin.toFixed(4)}&lamax=${lamax.toFixed(4)}&lomax=${lomax.toFixed(4)}`,
          10000,
          signal
        );
        opensky429Count = 0;
        openskyCooldownUntilMs = 0;
        return {
          flights: normalizeOpenSkyResponse(data, lat, lon, fetchedAt),
          source: 'opensky',
          fetchedAt,
        };
      } catch (err) {
        if (signal?.aborted) throw err;
        if (err instanceof HttpStatusError && err.status === 429) {
          opensky429Count += 1;
          openskyCooldownUntilMs =
            Date.now() +
            computeRetryCooldownMs(err.retryAfter, opensky429Count, 60_000, 300_000);
        }
      }
    }

    throw new Error('Live feeds unavailable from browser — try again shortly or add a free AirLabs key in Settings');
  }

  const apiBase = getApiBase();
  if (fetchedAt >= adsbCooldownUntilMs) {
    try {
      const res = await fetchWithTimeout(
        `${apiBase}/api/adsb/v2/point/${lat.toFixed(4)}/${lon.toFixed(4)}/${radiusNm}`,
        8000,
        signal
      );
      if (res.status === 429) {
        adsb429Count += 1;
        adsbCooldownUntilMs =
          Date.now() +
          computeRetryCooldownMs(res.headers.get('Retry-After'), adsb429Count, 90_000, 300_000);
        throw new Error('adsb.lol HTTP 429');
      }
      if (!res.ok) throw new Error(`adsb.lol HTTP ${res.status}`);
      adsb429Count = 0;
      adsbCooldownUntilMs = 0;
      const data = (await res.json()) as AdsbResponseRaw;
      return {
        flights: normalizeAdsbResponse(data, lat, lon, fetchedAt),
        source: 'adsb.lol',
        fetchedAt,
      };
    } catch (err) {
      if (signal?.aborted) throw err;
      // Fall through to OpenSky Network
    }
  }

  const nowAfterAdsb = Date.now();
  if (nowAfterAdsb < openskyCooldownUntilMs) {
    const remainingSec = Math.max(1, Math.ceil((openskyCooldownUntilMs - nowAfterAdsb) / 1000));
    throw new Error(`Rate-limited by live feeds — cooling down for ${remainingSec}s`);
  }

  const url = `${apiBase}/api/opensky/states/all?lamin=${lamin.toFixed(4)}&lomin=${lomin.toFixed(4)}&lamax=${lamax.toFixed(4)}&lomax=${lomax.toFixed(4)}`;
  const res = await fetchWithTimeout(url, 10000, signal);
  if (res.status === 429) {
    opensky429Count += 1;
    openskyCooldownUntilMs =
      Date.now() +
      computeRetryCooldownMs(res.headers.get('Retry-After'), opensky429Count, 60_000, 300_000);
    throw new Error('Rate-limited by OpenSky (HTTP 429) — cooling down');
  }
  if (!res.ok) throw new Error(`Live feeds unavailable (OpenSky HTTP ${res.status})`);
  opensky429Count = 0;
  openskyCooldownUntilMs = 0;
  const data = (await res.json()) as OpenSkyResponseRaw;
  return {
    flights: normalizeOpenSkyResponse(data, lat, lon, fetchedAt),
    source: 'opensky',
    fetchedAt,
  };
}

export async function searchLiveFlightsByNumber(
  query: string,
  focusLat: number,
  focusLon: number,
  signal?: AbortSignal
): Promise<{ parsed: FlightSearchQuery | null; flights: Flight[] }> {
  const parsed = parseFlightSearchQuery(query);
  if (!parsed) return { parsed: null, flights: [] };

  const fetchedAt = Date.now();
  const byHex = new Map<string, Flight>();
  const numericCandidates = new Set(parsed.callsignCandidates.map((c) => c.toUpperCase()));

  // 1. Batch callsign lookup via adsb.lol (with server-side adsb.fi fallback on Vercel)
  if (parsed.callsignCandidates.length > 0) {
    const joined = parsed.callsignCandidates.join(',');
    try {
      let data: AdsbResponseRaw;
      if (isStaticHosted()) {
        data = await fetchUpstreamJson<AdsbResponseRaw>(
          `https://api.adsb.lol/v2/callsign/${encodeURIComponent(joined)}`,
          8000,
          signal
        );
      } else {
        const res = await fetchWithTimeout(
          `${getApiBase()}/api/adsb/v2/callsign/${encodeURIComponent(joined)}`,
          8000,
          signal
        );
        if (!res.ok) throw new Error(`Callsign HTTP ${res.status}`);
        data = (await res.json()) as AdsbResponseRaw;
      }

      for (const f of normalizeAdsbResponse(data, focusLat, focusLon, fetchedAt)) {
        const csUpper = f.callsign.trim().toUpperCase();
        const flightNumber =
          f.flightNumber ??
          (parsed.displayFlightNumber && numericCandidates.has(csUpper)
            ? parsed.displayFlightNumber
            : undefined);
        byHex.set(f.hex, flightNumber ? { ...f, flightNumber } : f);
      }
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }

  // 2. Fallback to AirLabs flight_iata lookup when key is configured (resolves Eurocontrol callsigns!)
  if (byHex.size === 0 && parsed.flightIataCompact) {
    const airlabsKey = getSavedAirlabsApiKey();
    if (airlabsKey) {
      try {
        const airlabsBase = isStaticHosted() ? 'https://airlabs.co/api/v9' : `${getApiBase()}/api/airlabs`;
        const res = await fetchWithTimeout(
          `${airlabsBase}/flights?flight_iata=${encodeURIComponent(parsed.flightIataCompact)}&api_key=${encodeURIComponent(airlabsKey)}`,
          8000,
          signal
        );
        if (res.ok) {
          const json = (await res.json()) as { response?: AirLabsLiveFlightRaw[] };
          if (Array.isArray(json.response)) {
            for (const f of normalizeAirLabsLiveResponse(json.response, focusLat, focusLon, fetchedAt)) {
              byHex.set(f.hex, f.flightNumber || !parsed.displayFlightNumber ? f : { ...f, flightNumber: parsed.displayFlightNumber });
            }
          }
        }
      } catch (err) {
        if (signal?.aborted) throw err;
      }
    }
  }

  return {
    parsed,
    flights: Array.from(byHex.values()),
  };
}
