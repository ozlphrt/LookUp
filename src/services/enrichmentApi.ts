import type { EnrichedAircraft, EnrichedRoute, Flight } from '../types/flight';
import { getApiBase, isStaticHosted } from './apiTransport';

const ROUTE_CACHE_KEY = 'lookup_route_cache_v1';
const AIRCRAFT_CACHE_KEY = 'lookup_aircraft_cache_v1';
const MAX_CACHE_ENTRIES = 400;

const routeCache = new Map<string, EnrichedRoute | null>();
const aircraftCache = new Map<string, EnrichedAircraft | null>();
const inflightRoutes = new Map<string, Promise<EnrichedRoute | null>>();
const inflightAircraft = new Map<string, Promise<EnrichedAircraft | null>>();
const inflightAirlabs = new Map<string, Promise<EnrichedRoute | null>>();
const airlabsChecked = new Set<string>();

export function formatIataFlightNumber(iataRaw?: string): string | undefined {
  if (!iataRaw) return undefined;
  const clean = iataRaw.trim().toUpperCase();
  const match = /^([A-Z0-9]{2})(\d+)$/.exec(clean);
  if (!match) return undefined;
  const num = Number(match[2]);
  if (!Number.isFinite(num) || num === 0) return undefined;
  return `${match[1]} ${num}`;
}

export async function fetchFlightFromAirLabs(
  callsign: string,
  hex: string,
  apiKey: string
): Promise<EnrichedRoute | null> {
  const cleanKey = apiKey.trim();
  const key = callsign.trim().toUpperCase();
  const cleanHex = hex.trim().toUpperCase();
  if (!cleanKey || (key.length < 4 && cleanHex.length < 4)) return null;

  const existing = routeCache.get(key);
  if (existing?.flightNumber) return existing;
  const checkedKey = `${key}|${cleanHex}`;
  if (airlabsChecked.has(checkedKey)) return existing ?? null;
  if (inflightAirlabs.has(checkedKey)) return inflightAirlabs.get(checkedKey)!;

  const promise = (async () => {
    try {
      let record: {
        flight_iata?: string;
        dep_iata?: string;
        arr_iata?: string;
      } | null = null;

      const airlabsBase = isStaticHosted() ? 'https://airlabs.co/api/v9' : `${getApiBase()}/api/airlabs`;

      // Step 1: Query live flights by physical Mode-S hex (matches Eurocontrol callsigns!)
      if (cleanHex.length >= 4) {
        const hexRes = await fetch(
          `${airlabsBase}/flights?hex=${encodeURIComponent(cleanHex)}&api_key=${encodeURIComponent(cleanKey)}`
        );
        if (hexRes.ok) {
          const hexJson = (await hexRes.json()) as {
            response?: Array<{
              flight_iata?: string;
              dep_iata?: string;
              arr_iata?: string;
            }>;
          };
          const first = Array.isArray(hexJson.response) ? hexJson.response[0] : undefined;
          if (first) record = first;
        }
      }

      // Step 2: Fall back to single-flight lookup by ICAO callsign if hex did not yield flight_iata
      if (!record?.flight_iata && key.length >= 4) {
        const res = await fetch(
          `${airlabsBase}/flight?flight_icao=${encodeURIComponent(key)}&api_key=${encodeURIComponent(cleanKey)}`
        );
        if (res.ok) {
          const json = (await res.json()) as {
            response?: {
              flight_iata?: string;
              dep_iata?: string;
              arr_iata?: string;
            };
          };
          if (json.response) {
            record = {
              flight_iata: json.response.flight_iata ?? record?.flight_iata,
              dep_iata: json.response.dep_iata ?? record?.dep_iata,
              arr_iata: json.response.arr_iata ?? record?.arr_iata,
            };
          }
        }
      }

      airlabsChecked.add(checkedKey);
      if (!record) return routeCache.get(key) ?? null;

      const flightNumber = formatIataFlightNumber(record.flight_iata);
      const originIata = record.dep_iata?.trim().toUpperCase() || undefined;
      const destinationIata = record.arr_iata?.trim().toUpperCase() || undefined;
      if (!flightNumber && !originIata && !destinationIata) {
        return routeCache.get(key) ?? null;
      }

      const prev = routeCache.get(key) ?? {};
      const merged: EnrichedRoute = {
        ...prev,
        originIata: originIata ?? prev.originIata,
        destinationIata: destinationIata ?? prev.destinationIata,
        flightNumber: flightNumber ?? prev.flightNumber,
      };
      routeCache.set(key, merged);
      saveSessionCache(ROUTE_CACHE_KEY, routeCache);
      return merged;
    } catch {
      return routeCache.get(key) ?? null;
    } finally {
      inflightAirlabs.delete(checkedKey);
    }
  })();

  inflightAirlabs.set(checkedKey, promise);
  return promise;
}

function loadSessionCache<T>(key: string, target: Map<string, T>) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    const obj = JSON.parse(raw) as Record<string, T>;
    for (const [k, v] of Object.entries(obj)) {
      target.set(k, v);
    }
  } catch {
    // ignore storage errors
  }
}

function saveSessionCache<T>(key: string, source: Map<string, T>) {
  try {
    const entries = Array.from(source.entries()).slice(-MAX_CACHE_ENTRIES);
    sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore storage errors
  }
}

loadSessionCache(ROUTE_CACHE_KEY, routeCache);
loadSessionCache(AIRCRAFT_CACHE_KEY, aircraftCache);

export function getCachedRoute(callsign: string): EnrichedRoute | null | undefined {
  const key = callsign.trim().toUpperCase();
  return routeCache.has(key) ? routeCache.get(key) : undefined;
}

export function getCachedAircraft(hex: string): EnrichedAircraft | null | undefined {
  const key = hex.trim().toLowerCase();
  return aircraftCache.has(key) ? aircraftCache.get(key) : undefined;
}

function unwrapHexdbPayload<T>(raw: unknown): T | null {
  if (!raw || typeof raw !== 'object') return null;
  if ('found' in raw && 'data' in raw) {
    const wrapped = raw as { found: boolean; data: T | null };
    return wrapped.found ? wrapped.data : null;
  }
  return raw as T;
}

export async function fetchRouteByCallsign(callsign: string): Promise<EnrichedRoute | null> {
  const key = callsign.trim().toUpperCase();
  if (!key || key.length < 4 || !/^[A-Z]{2,3}\d/.test(key)) {
    return null;
  }
  if (routeCache.has(key)) return routeCache.get(key) ?? null;
  if (inflightRoutes.has(key)) return inflightRoutes.get(key)!;

  const promise = (async () => {
    try {
      let parsed: EnrichedRoute | null = null;

      if (isStaticHosted()) {
        const prefix = key.slice(0, 2);
        try {
          const vrsRes = await fetch(
            `https://vrs-standing-data.adsb.lol/routes/${encodeURIComponent(prefix)}/${encodeURIComponent(key)}.json`
          );
          if (vrsRes.ok) {
            const vrs = (await vrsRes.json()) as { _airport_codes_iata?: string };
            if (vrs._airport_codes_iata && vrs._airport_codes_iata.includes('-')) {
              const parts = vrs._airport_codes_iata
                .split('-')
                .map((p) => p.trim().toUpperCase())
                .filter(Boolean);
              if (parts.length >= 2) {
                parsed = {
                  originIata: parts[0],
                  destinationIata: parts[parts.length - 1],
                  routeRaw: vrs._airport_codes_iata,
                };
              }
            }
          }
        } catch {
          // continue to adsbdb
        }

        if (!parsed) {
          const adsbdbRes = await fetch(
            `https://api.adsbdb.com/v0/callsign/${encodeURIComponent(key)}`
          );
          if (adsbdbRes.ok) {
            const json = (await adsbdbRes.json()) as {
              response?: {
                flightroute?: {
                  origin?: { iata_code?: string };
                  destination?: { iata_code?: string };
                };
              };
            };
            const orig = json.response?.flightroute?.origin?.iata_code?.trim().toUpperCase();
            const dest = json.response?.flightroute?.destination?.iata_code?.trim().toUpperCase();
            if (orig && dest) {
              parsed = {
                originIata: orig,
                destinationIata: dest,
                routeRaw: `${orig}-${dest}`,
              };
            }
          }
        }
      } else {
        const res = await fetch(`${getApiBase()}/api/hexdb/route/iata/${encodeURIComponent(key)}`);
        if (!res.ok) {
          routeCache.set(key, null);
          saveSessionCache(ROUTE_CACHE_KEY, routeCache);
          return null;
        }
        const data = unwrapHexdbPayload<{ route?: string }>(await res.json());
        if (data?.route && data.route.includes('-')) {
          const parts = data.route.split('-').map((p) => p.trim().toUpperCase()).filter(Boolean);
          parsed = {
            originIata: parts[0],
            destinationIata: parts[parts.length - 1],
            routeRaw: data.route,
          };
        }
      }

      if (!parsed) {
        routeCache.set(key, null);
        saveSessionCache(ROUTE_CACHE_KEY, routeCache);
        return null;
      }
      routeCache.set(key, parsed);
      saveSessionCache(ROUTE_CACHE_KEY, routeCache);
      return parsed;
    } catch {
      return null;
    } finally {
      inflightRoutes.delete(key);
    }
  })();

  inflightRoutes.set(key, promise);
  return promise;
}

export async function fetchAircraftByHex(hex: string): Promise<EnrichedAircraft | null> {
  const key = hex.trim().toLowerCase();
  if (!key || key.length < 4) return null;
  if (aircraftCache.has(key)) return aircraftCache.get(key) ?? null;
  if (inflightAircraft.has(key)) return inflightAircraft.get(key)!;

  const promise = (async () => {
    try {
      let parsed: EnrichedAircraft | null = null;

      if (isStaticHosted()) {
        const res = await fetch(
          `https://api.adsbdb.com/v0/aircraft/${encodeURIComponent(key.toUpperCase())}`
        );
        if (!res.ok) {
          aircraftCache.set(key, null);
          saveSessionCache(AIRCRAFT_CACHE_KEY, aircraftCache);
          return null;
        }
        const json = (await res.json()) as {
          response?: {
            aircraft?: {
              registration?: string;
              manufacturer?: string;
              icao_type?: string;
              type?: string;
              registered_owner?: string;
            };
          };
        };
        const ac = json.response?.aircraft;
        if (ac) {
          parsed = {
            registration: ac.registration?.trim() || undefined,
            manufacturer: ac.manufacturer?.trim() || undefined,
            aircraftType: ac.icao_type?.trim().toUpperCase() || undefined,
            aircraftModel: ac.type?.trim()
              ? ac.manufacturer
                ? `${ac.manufacturer.trim()} ${ac.type.trim()}`
                : ac.type.trim()
              : undefined,
            airline: ac.registered_owner?.trim() || undefined,
          };
        }
      } else {
        const res = await fetch(`${getApiBase()}/api/hexdb/aircraft/${encodeURIComponent(key)}`);
        if (!res.ok) {
          aircraftCache.set(key, null);
          saveSessionCache(AIRCRAFT_CACHE_KEY, aircraftCache);
          return null;
        }
        const data = unwrapHexdbPayload<{
          Registration?: string;
          Manufacturer?: string;
          ICAOTypeCode?: string;
          Type?: string;
          RegisteredOwners?: string;
        }>(await res.json());
        if (data) {
          parsed = {
            registration: data.Registration?.trim() || undefined,
            manufacturer: data.Manufacturer?.trim() || undefined,
            aircraftType: data.ICAOTypeCode?.trim().toUpperCase() || undefined,
            aircraftModel: data.Type?.trim()
              ? data.Manufacturer
                ? `${data.Manufacturer.trim()} ${data.Type.trim()}`
                : data.Type.trim()
              : undefined,
            airline: data.RegisteredOwners?.trim() || undefined,
          };
        }
      }

      if (!parsed) {
        aircraftCache.set(key, null);
        saveSessionCache(AIRCRAFT_CACHE_KEY, aircraftCache);
        return null;
      }
      aircraftCache.set(key, parsed);
      saveSessionCache(AIRCRAFT_CACHE_KEY, aircraftCache);
      return parsed;
    } catch {
      return null;
    } finally {
      inflightAircraft.delete(key);
    }
  })();

  inflightAircraft.set(key, promise);
  return promise;
}

export interface EnrichmentPatch {
  routes: Record<string, EnrichedRoute>;
  aircraft: Record<string, EnrichedAircraft>;
}

export async function enrichFlightsBatch(
  flights: Flight[],
  maxCount = 12
): Promise<EnrichmentPatch> {
  const candidates = flights
    .filter((f) => {
      const cs = f.callsign.trim().toUpperCase();
      return !routeCache.has(cs) && /^[A-Z]{3}\d{1,4}$/.test(cs);
    })
    .slice(0, maxCount);

  const routes: Record<string, EnrichedRoute> = {};
  const aircraft: Record<string, EnrichedAircraft> = {};

  if (candidates.length === 0) return { routes, aircraft };

  const concurrency = 3;
  let index = 0;

  async function worker() {
    while (index < candidates.length) {
      const flight = candidates[index++];
      const cs = flight.callsign.trim().toUpperCase();
      const route = await fetchRouteByCallsign(cs);
      if (route) {
        routes[cs] = route;
      }
      if (!flight.aircraftModel && !aircraftCache.has(flight.hex)) {
        const ac = await fetchAircraftByHex(flight.hex);
        if (ac) {
          aircraft[flight.hex] = ac;
        }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, candidates.length) }, worker));
  return { routes, aircraft };
}

export function applyEnrichmentToFlight(flight: Flight): Flight {
  const cs = flight.callsign.trim().toUpperCase();
  const route = routeCache.get(cs);
  const ac = aircraftCache.get(flight.hex);

  return {
    ...flight,
    flightNumber: flight.flightNumber ?? route?.flightNumber,
    originIata: flight.originIata ?? route?.originIata,
    destinationIata: flight.destinationIata ?? route?.destinationIata,
    registration: flight.registration ?? ac?.registration,
    manufacturer: flight.manufacturer ?? ac?.manufacturer,
    aircraftType: flight.aircraftType ?? ac?.aircraftType,
    aircraftModel: flight.aircraftModel ?? ac?.aircraftModel,
    airline: flight.airline ?? ac?.airline,
  };
}
