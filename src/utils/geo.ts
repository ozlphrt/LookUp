const EARTH_RADIUS_NM = 3440.065;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function haversineNm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLon = (lon2 - lon1) * DEG_TO_RAD;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * DEG_TO_RAD) *
      Math.cos(lat2 * DEG_TO_RAD) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_NM * c;
}

export function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const phi1 = lat1 * DEG_TO_RAD;
  const phi2 = lat2 * DEG_TO_RAD;
  const dLon = (lon2 - lon1) * DEG_TO_RAD;
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * RAD_TO_DEG) + 360) % 360;
}

const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export function compassDirection(deg: number): string {
  const normalized = ((deg % 360) + 360) % 360;
  const idx = Math.round(normalized / 45) % 8;
  return COMPASS_POINTS[idx];
}

export function angleDiffDeg(a: number, b: number): number {
  const diff = Math.abs((((a - b) % 360) + 540) % 360 - 180);
  return diff;
}

export function shortestAngleDeltaDeg(fromDeg: number, toDeg: number): number {
  return ((((toDeg - fromDeg) % 360) + 540) % 360) - 180;
}

export function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function lerpHeadingDeg(fromDeg: number, toDeg: number, alpha: number): number {
  const delta = shortestAngleDeltaDeg(fromDeg, toDeg);
  return (((fromDeg + delta * alpha) % 360) + 360) % 360;
}

export function projectPosition(
  lat: number,
  lon: number,
  trackDeg: number,
  speedKt: number,
  elapsedSec: number
): { lat: number; lon: number } {
  const clampedSec = Math.max(0, Math.min(elapsedSec, 28));
  if (clampedSec === 0 || !Number.isFinite(speedKt) || speedKt <= 1) {
    return { lat, lon };
  }
  const distNm = (speedKt / 3600) * clampedSec;
  const angularDist = distNm / EARTH_RADIUS_NM;
  const brng = trackDeg * DEG_TO_RAD;
  const phi1 = lat * DEG_TO_RAD;
  const lam1 = lon * DEG_TO_RAD;

  const phi2 = Math.asin(
    Math.sin(phi1) * Math.cos(angularDist) +
      Math.cos(phi1) * Math.sin(angularDist) * Math.cos(brng)
  );
  const lam2 =
    lam1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(angularDist) * Math.cos(phi1),
      Math.cos(angularDist) - Math.sin(phi1) * Math.sin(phi2)
    );

  return {
    lat: phi2 * RAD_TO_DEG,
    lon: ((((lam2 * RAD_TO_DEG) + 540) % 360) - 180),
  };
}

export function nmToLatLonBounds(
  lat: number,
  lon: number,
  radiusNm: number
): { lamin: number; lomin: number; lamax: number; lomax: number } {
  const latDelta = radiusNm / 60;
  const cosLat = Math.max(0.15, Math.cos(lat * DEG_TO_RAD));
  const lonDelta = radiusNm / (60 * cosLat);
  return {
    lamin: Math.max(-90, lat - latDelta),
    lamax: Math.min(90, lat + latDelta),
    lomin: Math.max(-180, lon - lonDelta),
    lomax: Math.min(180, lon + lonDelta),
  };
}

export function formatAltitude(
  altFt: number | 'ground' | null,
  units: 'aviation' | 'metric'
): string {
  if (altFt === 'ground') return 'GND';
  if (altFt === null || !Number.isFinite(altFt)) return '—';
  if (units === 'metric') {
    return `${Math.round(altFt * 0.3048).toLocaleString()} m`;
  }
  return `${Math.round(altFt).toLocaleString()} ft`;
}

export function formatSpeed(
  speedKt: number | null,
  units: 'aviation' | 'metric'
): string {
  if (speedKt === null || !Number.isFinite(speedKt)) return '—';
  if (units === 'metric') {
    return `${Math.round(speedKt * 1.852)} km/h`;
  }
  return `${Math.round(speedKt)} kt`;
}

export function formatDistance(nm: number, units: 'aviation' | 'metric'): string {
  if (!Number.isFinite(nm)) return '—';
  if (units === 'metric') {
    const km = nm * 1.852;
    return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
  }
  return `${nm < 10 ? nm.toFixed(1) : Math.round(nm)} nm`;
}

export function formatVerticalRate(
  fpm: number | null,
  units: 'aviation' | 'metric'
): string {
  if (fpm === null || !Number.isFinite(fpm)) return '—';
  const sign = fpm > 0 ? '+' : '';
  if (units === 'metric') {
    return `${sign}${(fpm * 0.00508).toFixed(1)} m/s`;
  }
  return `${sign}${Math.round(fpm)} fpm`;
}

export function createGeodesicCircleCoords(
  lat: number,
  lon: number,
  radiusNm: number,
  steps = 96
): Array<[number, number]> {
  const coords: Array<[number, number]> = [];
  const angularDist = radiusNm / EARTH_RADIUS_NM;
  const phi1 = lat * DEG_TO_RAD;
  const lam1 = lon * DEG_TO_RAD;
  const sinPhi1 = Math.sin(phi1);
  const cosPhi1 = Math.cos(phi1);
  const sinAd = Math.sin(angularDist);
  const cosAd = Math.cos(angularDist);

  for (let i = 0; i <= steps; i++) {
    const brng = (i / steps) * 2 * Math.PI;
    const phi2 = Math.asin(
      sinPhi1 * cosAd + cosPhi1 * sinAd * Math.cos(brng)
    );
    const lam2 =
      lam1 +
      Math.atan2(
        Math.sin(brng) * sinAd * cosPhi1,
        cosAd - sinPhi1 * Math.sin(phi2)
      );
    coords.push([
      ((((lam2 * RAD_TO_DEG) + 540) % 360) - 180),
      phi2 * RAD_TO_DEG,
    ]);
  }
  return coords;
}

export function getAircraftStateColor(
  altFt: number | 'ground' | null,
  isSelected = false,
  theme: 'dark' | 'light' = 'dark'
): string {
  if (isSelected) return theme === 'light' ? '#164EEC' : '#2F7FFF';
  if (altFt === 'ground') return theme === 'light' ? '#62758F' : '#8B97AA';
  return theme === 'light' ? '#20365B' : '#F4EBD8';
}

export interface MotionInputFlight {
  lat: number;
  lon: number;
  trackDeg: number | null;
  groundSpeedKt: number | null;
  altitudeFt: number | 'ground' | null;
  updatedAt: number;
  seenSec: number;
}

export interface AircraftMotionState {
  baseLat: number;
  baseLon: number;
  baseTimeMs: number;
  targetTrack: number;
  renderTrack: number;
  speedKt: number;
  isGround: boolean;
  errLat: number;
  errLon: number;
  renderLat: number;
  renderLon: number;
}

function getBaseTimeMs(flight: MotionInputFlight): number {
  const seenClamped = Math.min(Math.max(flight.seenSec, 0), 12);
  return flight.updatedAt - seenClamped * 1000;
}

function computeProjectedTarget(
  baseLat: number,
  baseLon: number,
  baseTimeMs: number,
  trackDeg: number,
  speedKt: number,
  isGround: boolean,
  nowMs: number
): { lat: number; lon: number } {
  if (isGround || !Number.isFinite(speedKt) || speedKt < 15) {
    return { lat: baseLat, lon: baseLon };
  }
  const elapsedSec = Math.max(0, Math.min((nowMs - baseTimeMs) / 1000, 25));
  return projectPosition(baseLat, baseLon, trackDeg, speedKt, elapsedSec);
}

export function createMotionState(
  flight: MotionInputFlight,
  nowMs: number
): AircraftMotionState {
  const baseTimeMs = getBaseTimeMs(flight);
  const track = flight.trackDeg ?? 0;
  const speedKt = flight.groundSpeedKt ?? 0;
  const isGround = flight.altitudeFt === 'ground';
  const target = computeProjectedTarget(
    flight.lat,
    flight.lon,
    baseTimeMs,
    track,
    speedKt,
    isGround,
    nowMs
  );

  return {
    baseLat: flight.lat,
    baseLon: flight.lon,
    baseTimeMs,
    targetTrack: track,
    renderTrack: track,
    speedKt,
    isGround,
    errLat: 0,
    errLon: 0,
    renderLat: target.lat,
    renderLon: target.lon,
  };
}

export function reconcileMotionState(
  prev: AircraftMotionState,
  flight: MotionInputFlight,
  nowMs: number
): AircraftMotionState {
  const baseTimeMs = getBaseTimeMs(flight);
  const targetTrack = flight.trackDeg ?? prev.targetTrack;
  const speedKt = flight.groundSpeedKt ?? 0;
  const isGround = flight.altitudeFt === 'ground';

  const target = computeProjectedTarget(
    flight.lat,
    flight.lon,
    baseTimeMs,
    targetTrack,
    speedKt,
    isGround,
    nowMs
  );

  const driftNm = haversineNm(prev.renderLat, prev.renderLon, target.lat, target.lon);
  const snap = driftNm > 5;

  const errLat = snap ? 0 : prev.renderLat - target.lat;
  const errLon = snap ? 0 : prev.renderLon - target.lon;

  return {
    baseLat: flight.lat,
    baseLon: flight.lon,
    baseTimeMs,
    targetTrack,
    renderTrack: snap ? targetTrack : prev.renderTrack,
    speedKt,
    isGround,
    errLat,
    errLon,
    renderLat: target.lat + errLat,
    renderLon: target.lon + errLon,
  };
}

export function stepMotionState(
  state: AircraftMotionState,
  nowMs: number,
  dtSec: number
): AircraftMotionState {
  const clampedDt = Math.max(0, Math.min(dtSec, 0.25));
  const target = computeProjectedTarget(
    state.baseLat,
    state.baseLon,
    state.baseTimeMs,
    state.targetTrack,
    state.speedKt,
    state.isGround,
    nowMs
  );

  const posDecay = Math.exp(-clampedDt / 0.85);
  const errLat = state.errLat * posDecay;
  const errLon = state.errLon * posDecay;

  const headingAlpha = 1 - Math.exp(-clampedDt / 0.6);
  const renderTrack = lerpHeadingDeg(state.renderTrack, state.targetTrack, headingAlpha);

  return {
    ...state,
    errLat,
    errLon,
    renderTrack,
    renderLat: target.lat + errLat,
    renderLon: target.lon + errLon,
  };
}

export interface ViewportRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface HudBounds {
  top?: ViewportRect | null;
  sheet?: ViewportRect | null;
  detail?: ViewportRect | null;
  isDesktop: boolean;
}

export function computeAvailableViewportCenter(
  mapRect: ViewportRect,
  hud: HudBounds
): { x: number; y: number } {
  let left = mapRect.left;
  let right = mapRect.right;
  let top = mapRect.top;
  let bottom = mapRect.bottom;

  if (hud.top && hud.top.width > 0 && hud.top.height > 0) {
    top = Math.max(top, hud.top.bottom + 8);
  }

  if (hud.isDesktop) {
    if (hud.sheet && hud.sheet.width > 0 && hud.sheet.height > 120) {
      left = Math.max(left, hud.sheet.right + 12);
    }
    if (hud.detail && hud.detail.width > 0 && hud.detail.height > 0) {
      right = Math.min(right, hud.detail.left - 12);
    }
  } else {
    const bottomOverlay =
      hud.detail && hud.detail.width > 0 && hud.detail.height > 0
        ? hud.detail
        : hud.sheet && hud.sheet.width > 0 && hud.sheet.height > 0
          ? hud.sheet
          : null;
    if (bottomOverlay) {
      bottom = Math.min(bottom, bottomOverlay.top - 12);
    }
  }

  const x =
    right - left > 40
      ? (left + right) / 2 - mapRect.left
      : (mapRect.right - mapRect.left) / 2;
  const y =
    bottom - top > 40
      ? (top + bottom) / 2 - mapRect.top
      : (mapRect.bottom - mapRect.top) / 2;

  return { x, y };
}
