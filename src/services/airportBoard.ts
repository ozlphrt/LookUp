import type { Airport, BoardEntry, BoardStatus, Flight } from '../types/flight';
import { AIRPORT_BY_IATA } from '../data/airports';
import { formatFlightNumberFromCallsign } from '../data/airlines';
import { angleDiffDeg, bearingDeg, haversineNm } from '../utils/geo';
import { getApiBase, isStaticHosted } from './apiTransport';

function estimateEtaMinutes(distNm: number, speedKt: number | null): number | null {
  if (!speedKt || speedKt < 50) return null;
  const effectiveSpeed = Math.max(120, Math.min(speedKt, 480));
  return Math.max(1, Math.round((distNm / effectiveSpeed) * 60));
}

function getPeerCity(iata?: string): string | undefined {
  if (!iata) return undefined;
  return AIRPORT_BY_IATA.get(iata.toUpperCase())?.city;
}

export function buildLiveAirportBoard(
  airport: Airport,
  flights: Flight[]
): { arrivals: BoardEntry[]; departures: BoardEntry[] } {
  const arrivals: BoardEntry[] = [];
  const departures: BoardEntry[] = [];

  for (const flight of flights) {
    const distNm = haversineNm(flight.lat, flight.lon, airport.lat, airport.lon);
    if (distNm > 80) continue;

    const brngToAirport = bearingDeg(flight.lat, flight.lon, airport.lat, airport.lon);
    const altFt = flight.altitudeFt;
    const isGround = altFt === 'ground';
    const numericAlt = typeof altFt === 'number' ? altFt : null;
    const vrate = flight.verticalRateFpm ?? 0;

    // Case A: Exact route match from enrichment cache
    if (flight.destinationIata?.toUpperCase() === airport.iata.toUpperCase()) {
      let status: BoardStatus = 'Inbound';
      if (isGround) status = 'Taxiing';
      else if (distNm < 8 && (numericAlt === null || numericAlt < 3500)) status = 'Landing';
      else if (distNm < 30 && (vrate < -150 || (numericAlt !== null && numericAlt < 12000))) {
        status = 'On Approach';
      }

      arrivals.push({
        flight,
        direction: 'arrival',
        status,
        etaMinutes: isGround ? 0 : estimateEtaMinutes(distNm, flight.groundSpeedKt),
        peerAirportIata: flight.originIata,
        peerAirportCity: getPeerCity(flight.originIata),
        matchReason: 'route',
      });
      continue;
    }

    if (flight.originIata?.toUpperCase() === airport.iata.toUpperCase()) {
      let status: BoardStatus = 'Departed';
      if (isGround) status = 'Taxiing';
      else if (distNm < 5 && (numericAlt === null || numericAlt < 4000)) status = 'Takeoff';
      else if (vrate > 200 || (numericAlt !== null && numericAlt < 15000)) status = 'Climbing';

      departures.push({
        flight,
        direction: 'departure',
        status,
        peerAirportIata: flight.destinationIata,
        peerAirportCity: getPeerCity(flight.destinationIata),
        matchReason: 'route',
      });
      continue;
    }

    // Case B: Physics / trajectory heuristic when route is not yet known
    if (
      !isGround &&
      distNm <= 50 &&
      numericAlt !== null &&
      numericAlt <= 22000 &&
      flight.trackDeg !== null &&
      angleDiffDeg(flight.trackDeg, brngToAirport) < 55 &&
      (vrate < -200 || (distNm < 15 && numericAlt < 6000))
    ) {
      const status: BoardStatus = distNm < 8 && numericAlt < 3000 ? 'Landing' : 'On Approach';
      arrivals.push({
        flight,
        direction: 'arrival',
        status,
        etaMinutes: estimateEtaMinutes(distNm, flight.groundSpeedKt),
        peerAirportIata: flight.originIata,
        peerAirportCity: getPeerCity(flight.originIata),
        matchReason: 'trajectory',
      });
      continue;
    }

    const isGroundDeparture = isGround && distNm <= 4;
    const isAirDeparture =
      !isGround &&
      distNm <= 30 &&
      numericAlt !== null &&
      numericAlt <= 18000 &&
      flight.trackDeg !== null &&
      angleDiffDeg(flight.trackDeg, brngToAirport) > 105 &&
      (vrate > 250 || (distNm < 10 && numericAlt < 5000));

    if (isGroundDeparture || isAirDeparture) {
      let status: BoardStatus = 'Departed';
      if (isGround) status = 'Taxiing';
      else if (distNm < 5 && (numericAlt === null || numericAlt < 4000)) status = 'Takeoff';
      else if (vrate > 200) status = 'Climbing';

      departures.push({
        flight,
        direction: 'departure',
        status,
        peerAirportIata: flight.destinationIata,
        peerAirportCity: getPeerCity(flight.destinationIata),
        matchReason: 'trajectory',
      });
    }
  }

  arrivals.sort((a, b) => {
    const etaA = a.etaMinutes ?? 999;
    const etaB = b.etaMinutes ?? 999;
    if (etaA !== etaB) return etaA - etaB;
    return (
      haversineNm(a.flight.lat, a.flight.lon, airport.lat, airport.lon) -
      haversineNm(b.flight.lat, b.flight.lon, airport.lat, airport.lon)
    );
  });

  departures.sort(
    (a, b) =>
      haversineNm(a.flight.lat, a.flight.lon, airport.lat, airport.lon) -
      haversineNm(b.flight.lat, b.flight.lon, airport.lat, airport.lon)
  );

  return { arrivals, departures };
}

interface AirLabsScheduleItem {
  flight_icao?: string;
  flight_iata?: string;
  airline_icao?: string;
  airline_iata?: string;
  dep_iata?: string;
  arr_iata?: string;
  dep_time?: string;
  arr_time?: string;
  dep_gate?: string;
  arr_gate?: string;
  dep_terminal?: string;
  arr_terminal?: string;
  delayed?: number | null;
  status?: string;
}

export async function fetchAirLabsSchedule(
  airportIata: string,
  apiKey: string
): Promise<{ arrivals: BoardEntry[]; departures: BoardEntry[] } | null> {
  const key = apiKey.trim();
  if (!key) return null;

  try {
    const airlabsBase = isStaticHosted() ? 'https://airlabs.co/api/v9' : `${getApiBase()}/api/airlabs`;
    const [arrRes, depRes] = await Promise.all([
      fetch(`${airlabsBase}/schedules?arr_iata=${encodeURIComponent(airportIata)}&api_key=${encodeURIComponent(key)}`),
      fetch(`${airlabsBase}/schedules?dep_iata=${encodeURIComponent(airportIata)}&api_key=${encodeURIComponent(key)}`),
    ]);
    if (!arrRes.ok || !depRes.ok) return null;

    const arrJson = (await arrRes.json()) as { response?: AirLabsScheduleItem[] };
    const depJson = (await depRes.json()) as { response?: AirLabsScheduleItem[] };
    const airport = AIRPORT_BY_IATA.get(airportIata.toUpperCase());

    const formatIataFlight = (iataRaw?: string): string | undefined => {
      if (!iataRaw) return undefined;
      const m = /^([A-Z0-9]{2})(\d+)$/i.exec(iataRaw.trim());
      return m ? `${m[1].toUpperCase()} ${Number(m[2])}` : iataRaw.trim().toUpperCase();
    };

    const mapItem = (item: AirLabsScheduleItem, direction: 'arrival' | 'departure'): BoardEntry => {
      const callsign = item.flight_icao || item.flight_iata || 'UNKNOWN';
      const flightNumber =
        formatIataFlight(item.flight_iata) ?? formatFlightNumberFromCallsign(callsign);
      const peerIata = direction === 'arrival' ? item.dep_iata : item.arr_iata;
      const scheduledRaw = direction === 'arrival' ? item.arr_time : item.dep_time;
      const scheduledTime = scheduledRaw ? scheduledRaw.slice(11, 16) : undefined;

      return {
        flight: {
          hex: `sched-${direction}-${callsign}-${scheduledTime ?? ''}`,
          callsign,
          flightNumber,
          airline: item.airline_icao || item.airline_iata || undefined,
          lat: airport?.lat ?? 0,
          lon: airport?.lon ?? 0,
          altitudeFt: null,
          groundSpeedKt: null,
          trackDeg: null,
          verticalRateFpm: null,
          seenSec: 0,
          distanceNm: 0,
          bearingFromFocusDeg: 0,
          phase: 'cruising',
          originIata: item.dep_iata,
          destinationIata: item.arr_iata,
          source: 'adsb.lol',
          updatedAt: Date.now(),
        },
        direction,
        status: item.status === 'landed' ? 'Landing' : item.status === 'active' ? (direction === 'arrival' ? 'Inbound' : 'Departed') : 'Scheduled',
        peerAirportIata: peerIata,
        peerAirportCity: getPeerCity(peerIata),
        matchReason: 'schedule',
        gate: direction === 'arrival' ? item.arr_gate : item.dep_gate,
        terminal: direction === 'arrival' ? item.arr_terminal : item.dep_terminal,
        scheduledTime,
        delayMin: item.delayed ?? null,
      };
    };

    return {
      arrivals: (arrJson.response ?? []).slice(0, 40).map((i) => mapItem(i, 'arrival')),
      departures: (depJson.response ?? []).slice(0, 40).map((i) => mapItem(i, 'departure')),
    };
  } catch {
    return null;
  }
}
