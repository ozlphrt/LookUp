export interface Airport {
  iata: string;
  icao: string;
  name: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
}

export interface FocusLocation {
  label: string;
  sublabel?: string;
  lat: number;
  lon: number;
  kind: 'gps' | 'airport' | 'city';
  airport?: Airport;
}

export type FlightPhase = 'ground' | 'climbing' | 'descending' | 'cruising';
export type FlightSource = 'adsb.lol' | 'adsb.fi' | 'opensky' | 'airlabs';

export interface Flight {
  hex: string;
  callsign: string;
  flightNumber?: string;
  registration?: string;
  aircraftType?: string;
  aircraftModel?: string;
  manufacturer?: string;
  airline?: string;
  category?: string;
  lat: number;
  lon: number;
  altitudeFt: number | 'ground' | null;
  groundSpeedKt: number | null;
  trackDeg: number | null;
  verticalRateFpm: number | null;
  squawk?: string;
  emergency?: string;
  seenSec: number;
  distanceNm: number;
  bearingFromFocusDeg: number;
  phase: FlightPhase;
  originIata?: string;
  destinationIata?: string;
  source: FlightSource;
  updatedAt: number;
}

export type BoardStatus =
  | 'Landing'
  | 'On Approach'
  | 'Inbound'
  | 'Taxiing'
  | 'Takeoff'
  | 'Climbing'
  | 'Departed'
  | 'Scheduled';

export interface BoardEntry {
  flight: Flight;
  direction: 'arrival' | 'departure';
  status: BoardStatus;
  etaMinutes?: number | null;
  peerAirportIata?: string;
  peerAirportCity?: string;
  matchReason: 'route' | 'trajectory' | 'schedule';
  gate?: string;
  terminal?: string;
  scheduledTime?: string;
  delayMin?: number | null;
}

export type RadarRadiusNm = 25 | 50 | 100 | 150;
export type ThemePreference = 'dark' | 'light' | 'system';

export interface UserSettings {
  units: 'aviation' | 'metric';
  theme: ThemePreference;
  /** @deprecated Legacy key migrated into `theme` on load. */
  mapStyle?: 'dark' | 'light';
  radiusNm: RadarRadiusNm;
  airlabsApiKey: string;
}

export interface EnrichedRoute {
  originIata?: string;
  destinationIata?: string;
  routeRaw?: string;
  flightNumber?: string;
}

export interface EnrichedAircraft {
  registration?: string;
  manufacturer?: string;
  aircraftModel?: string;
  airline?: string;
  aircraftType?: string;
}
