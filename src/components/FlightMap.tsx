import { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { Airport, Flight, FocusLocation, RadarRadiusNm } from '../types/flight';
import { DESIGN_TOKENS, type ResolvedTheme } from '../theme/tokens';
import { buildLookUpMapStyle, ensureMapLibreWorker } from '../map/mapStyles';
import { AIRPORT_BY_IATA } from '../data/airports';
import { getAircraftSizeClass } from '../data/aircraftTypes';
import {
  fetchAircraftTrack,
  splitAntimeridianSegments,
  type TrackPoint,
} from '../services/trackApi';
import {
  computeAvailableViewportCenter,
  createGeodesicCircleCoords,
  createMotionState,
  easeInOutCubic,
  haversineNm,
  reconcileMotionState,
  stepMotionState,
  type AircraftMotionState,
} from '../utils/geo';

interface FlightMapProps {
  focusLocation: FocusLocation;
  radiusNm: RadarRadiusNm;
  theme: ResolvedTheme;
  flights: Flight[];
  nearbyAirports: Airport[];
  selectedHex: string | null;
  selectedAirportIata: string | null;
  activeAirport: Airport | null;
  centerTrigger: number;
  fitTrackTrigger: number;
  followSelected: boolean;
  isPaused: boolean;
  onSelectFlight: (hex: string | null) => void;
  onSelectAirport: (airport: Airport) => void;
  onSelectCity?: (city: { label: string; lat: number; lon: number }) => void;
  onUserDrag?: () => void;
}

const MIN_ZOOM = 2.0;
const MAX_ZOOM = 15;
const STALE_THRESHOLD_SEC = 30;

function getZoomForRadius(radiusNm: RadarRadiusNm): number {
  if (radiusNm <= 25) return 8.8;
  if (radiusNm <= 50) return 7.8;
  if (radiusNm <= 100) return 6.8;
  return 6.0;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function emptyFeatureCollection(): GeoJSON.FeatureCollection {
  return { type: 'FeatureCollection', features: [] };
}

function buildPlanePath(isHeli: boolean): string {
  if (isHeli) {
    return 'M12 3v4M5 7h14M12 7c-2.2 0-3.5 1.8-3.5 4.2 0 1.9.8 3.2 2.2 3.8l-.2 4.5L8 21h8l-2.5-1.5-.2-4.5c1.4-.6 2.2-1.9 2.2-3.8C15.5 8.8 14.2 7 12 7z';
  }
  return 'M12 2.2c.75 0 1.35.9 1.45 2.4l.15 4.4 7.7 4.7c.4.25.55.65.45 1.05-.1.35-.45.55-.9.45L13.5 13l-.25 5 2.35 1.8c.25.2.35.55.2.85-.1.25-.4.35-.7.25L12 19.7l-3.1 1.2c-.3.1-.6 0-.7-.25-.15-.3-.05-.65.2-.85L10.75 18l-.25-5-7.35 2.2c-.45.1-.8-.1-.9-.45-.1-.4.05-.8.45-1.05l7.7-4.7.15-4.4c.1-1.5.7-2.4 1.45-2.4z';
}

function buildAircraftMarkerEl(
  flight: Flight,
  trackDeg: number,
  isSelected: boolean,
  theme: ResolvedTheme,
  onClick: () => void
): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'lookup-plane-marker';
  el.setAttribute('role', 'button');
  el.setAttribute('tabindex', '0');
  el.setAttribute(
    'aria-label',
    `Select flight ${flight.flightNumber ?? flight.callsign}`
  );
  el.style.zIndex = isSelected ? '35' : '12';

  updateAircraftMarkerEl(el, flight, trackDeg, isSelected, theme);

  el.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    }
  });
  return el;
}

function updateAircraftMarkerEl(
  el: HTMLDivElement,
  flight: Flight,
  trackDeg: number,
  isSelected: boolean,
  theme: ResolvedTheme
): void {
  const isDark = theme === 'dark';
  const p = DESIGN_TOKENS.themes[theme];
  const isStale = flight.seenSec >= STALE_THRESHOLD_SEC;
  const isGround = flight.altitudeFt === 'ground';
  const sizeClass = getAircraftSizeClass(flight.aircraftType, flight.category);
  const isHeli = sizeClass === 'heli';

  const baseSize = isSelected
    ? DESIGN_TOKENS.aircraft.selectedSize
    : sizeClass === 'heavy'
      ? DESIGN_TOKENS.aircraft.normalSize + 2
      : sizeClass === 'light'
        ? DESIGN_TOKENS.aircraft.normalSize - 2
        : DESIGN_TOKENS.aircraft.normalSize;

  const fillColor = isSelected
    ? isDark
      ? p.selectedAircraft
      : p.selected
    : isGround || isStale
      ? isDark
        ? p.stale
        : '#3D5270'
      : p.unselectedAircraft;

  const haloOpacity = isSelected ? 1 : isGround || isStale ? (isDark ? 0.56 : 0.72) : 1;
  const strokeColor = isSelected
    ? 'transparent'
    : isDark
      ? 'rgba(6, 18, 36, 0.85)'
      : 'rgba(238, 244, 251, 0.94)';
  const strokeWidth = isSelected ? 0 : isDark ? 1.4 : 2.0;

  const svgFilter = isSelected
    ? isDark
      ? 'drop-shadow(0 0 6px rgba(197,223,255,0.45))'
      : 'drop-shadow(0 1px 2px rgba(13,28,61,0.18))'
    : isDark
      ? 'drop-shadow(0 1px 3px rgba(0,0,0,0.65))'
      : 'drop-shadow(0 1.5px 2.5px rgba(11, 22, 44, 0.34))';

  const ringHtml = isSelected
    ? `<div style="
        position:absolute;
        width:${DESIGN_TOKENS.aircraft.selectedRingDiameter}px;
        height:${DESIGN_TOKENS.aircraft.selectedRingDiameter}px;
        border-radius:9999px;
        border:${DESIGN_TOKENS.aircraft.selectedRingWidth}px solid ${p.selected};
        background:${isDark ? 'rgba(47, 127, 255, 0.14)' : 'rgba(232, 240, 249, 0.88)'};
        box-shadow:${p.selectedGlow};
        pointer-events:none;
      "></div>`
    : '';

  const labelText = flight.flightNumber ?? flight.callsign;
  const labelHtml = isSelected
    ? `<div style="
        position:absolute;
        top:calc(50% + ${DESIGN_TOKENS.aircraft.selectedRingDiameter / 2 + DESIGN_TOKENS.aircraft.callsignOffsetY}px);
        left:50%;
        transform:translateX(-50%);
        white-space:nowrap;
        padding:3px 8px;
        border-radius:${DESIGN_TOKENS.aircraft.callsignRadius}px;
        background:${isDark ? p.selectedLabelBackground : '#E7EEF6'};
        border:${isDark ? '1px' : '1.5px'} solid ${p.selected};
        color:${isDark ? p.selectedLabelText : p.textPrimary};
        font-size:12px;
        font-weight:700;
        letter-spacing:0.03em;
        font-variant-numeric:tabular-nums;
        box-shadow:${isDark ? '0 4px 12px rgba(0,0,0,0.55)' : '0 2px 10px rgba(22,78,236,0.18)'};
        pointer-events:none;
      ">${labelText}</div>`
    : '';

  const hasTrack = flight.trackDeg !== null && Number.isFinite(flight.trackDeg);
  const svgHtml = hasTrack
    ? `<svg data-plane-svg="true" width="${baseSize}" height="${baseSize}" viewBox="0 0 24 24" style="transform:rotate(${trackDeg.toFixed(1)}deg);filter:${svgFilter};will-change:transform;display:block;">
        <path d="${buildPlanePath(isHeli)}" fill="${fillColor}" stroke="${strokeColor}" stroke-width="${strokeWidth}" paint-order="stroke fill" stroke-linejoin="round" stroke-linecap="round" />
      </svg>`
    : `<div data-plane-svg="true" style="width:9px;height:9px;border-radius:9999px;background:${fillColor};border:1.5px solid ${strokeColor};"></div>`;

  el.style.zIndex = isSelected ? '35' : isGround ? '8' : '14';
  el.innerHTML = `
    <div class="lookup-plane-hit" style="position:relative;width:${isSelected ? 48 : 36}px;height:${isSelected ? 48 : 36}px;display:flex;align-items:center;justify-content:center;opacity:${haloOpacity};">
      ${ringHtml}
      ${svgHtml}
      ${labelHtml}
    </div>
  `;
}

function buildAirportMarkerEl(
  airport: Airport,
  isSelected: boolean,
  theme: ResolvedTheme,
  onClick: () => void
): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'lookup-airport-marker';
  el.setAttribute('role', 'button');
  el.setAttribute('tabindex', '0');
  el.setAttribute('title', `${airport.name} (${airport.iata} / ${airport.icao})`);
  el.setAttribute('aria-label', `${airport.name} airport board`);
  el.style.zIndex = isSelected ? '24' : '18';

  const isDark = theme === 'dark';
  const p = DESIGN_TOKENS.themes[theme];
  const diamondFill = isSelected ? p.selected : p.mapAirport;
  const diamondBorder = isDark ? p.mapWater : '#FFFFFF';
  const pillBg = isSelected
    ? p.selected
    : isDark
      ? 'rgba(11, 21, 37, 0.82)'
      : 'rgba(34, 58, 91, 0.82)';
  const pillFg = isSelected ? '#FFFFFF' : isDark ? p.textPrimary : '#FFFFFF';
  const pillBorder = isSelected
    ? p.selected
    : isDark
      ? 'rgba(100, 125, 153, 0.55)'
      : 'rgba(255, 255, 255, 0.55)';

  el.innerHTML = `
    <div style="display:flex;align-items:center;gap:6px;padding:4px;">
      <div style="
        width:13px;
        height:13px;
        border-radius:9999px;
        border:1px solid ${isDark ? 'rgba(244,235,216,0.5)' : 'rgba(19,36,70,0.45)'};
        display:flex;
        align-items:center;
        justify-content:center;
        background:${isDark ? 'rgba(7,20,37,0.45)' : 'rgba(255,255,255,0.65)'};
      ">
        <div style="width:6px;height:6px;transform:rotate(45deg);background:${diamondFill};border:1px solid ${diamondBorder};"></div>
      </div>
      <div style="
        padding:2px 6px;
        border-radius:5px;
        background:${pillBg};
        border:1px solid ${pillBorder};
        color:${pillFg};
        font-size:11px;
        font-weight:700;
        letter-spacing:0.06em;
        line-height:1.15;
        font-variant-numeric:tabular-nums;
        box-shadow:${isDark ? '0 2px 8px rgba(0,0,0,0.45)' : '0 2px 6px rgba(13,28,61,0.16)'};
        white-space:nowrap;
      ">${airport.iata}</div>
    </div>
  `;

  el.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    }
  });
  return el;
}

function buildFocusMarkerEl(theme: ResolvedTheme): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'lookup-focus-marker';
  const p = DESIGN_TOKENS.themes[theme];
  el.innerHTML = `
    <div style="width:10px;height:10px;border-radius:9999px;background:${p.selected};border:2px solid ${theme === 'dark' ? p.mapWater : '#FFFFFF'};box-shadow:0 0 0 4px ${theme === 'dark' ? 'rgba(47,127,255,0.22)' : 'rgba(22,78,236,0.2)'};"></div>
  `;
  return el;
}

function ensureDynamicLayers(map: maplibregl.Map, theme: ResolvedTheme): void {
  const isDark = theme === 'dark';
  const p = DESIGN_TOKENS.themes[theme];

  const sourceIds = [
    'range-rings',
    'plane-wakes',
    'selected-track-past',
    'selected-track-future',
    'selected-track-origin',
  ];

  for (const id of sourceIds) {
    if (!map.getSource(id)) {
      map.addSource(id, { type: 'geojson', data: emptyFeatureCollection() });
    }
  }

  if (!map.getLayer('range-rings-line')) {
    map.addLayer({
      id: 'range-rings-line',
      type: 'line',
      source: 'range-rings',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': p.rangeRing,
        'line-width': DESIGN_TOKENS.aircraft.rangeRingWidth,
        'line-dasharray': DESIGN_TOKENS.aircraft.rangeRingDashPx,
        'line-opacity': ['coalesce', ['get', 'opacity'], isDark ? 0.4 : 0.62],
      },
    });
  }

  if (!map.getLayer('plane-wakes-line')) {
    map.addLayer({
      id: 'plane-wakes-line',
      type: 'line',
      source: 'plane-wakes',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isDark ? p.unselectedAircraft : '#E8F0F8',
        'line-width': ['interpolate', ['linear'], ['get', 'alpha'], 0, 1.0, 1, 2.0],
        'line-opacity': ['*', ['coalesce', ['get', 'alpha'], 0.2], isDark ? 0.28 : 0.45],
      },
    });
  }

  if (!map.getLayer('selected-track-future-line')) {
    map.addLayer({
      id: 'selected-track-future-line',
      type: 'line',
      source: 'selected-track-future',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': p.selectedTrack,
        'line-width': DESIGN_TOKENS.aircraft.trackWidth,
        'line-dasharray': DESIGN_TOKENS.aircraft.estimatedRouteDashPx,
        'line-opacity': isDark ? 0.72 : 0.78,
      },
    });
  }

  if (!map.getLayer('selected-track-past-glow')) {
    map.addLayer({
      id: 'selected-track-past-glow',
      type: 'line',
      source: 'selected-track-past',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': p.selectedTrack,
        'line-width': isDark ? 5.2 : 4.0,
        'line-blur': isDark ? 2.5 : 1.0,
        'line-opacity': isDark ? 0.28 : 0.14,
      },
    });
  }

  if (!map.getLayer('selected-track-past-line')) {
    map.addLayer({
      id: 'selected-track-past-line',
      type: 'line',
      source: 'selected-track-past',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': p.selectedTrack,
        'line-width': DESIGN_TOKENS.aircraft.trackWidth + 0.1,
        'line-opacity': 0.94,
      },
    });
  }

  if (!map.getLayer('selected-track-origin-dot')) {
    map.addLayer({
      id: 'selected-track-origin-dot',
      type: 'circle',
      source: 'selected-track-origin',
      paint: {
        'circle-radius': 4,
        'circle-color': isDark ? p.mapWater : '#FFFFFF',
        'circle-stroke-color': p.selectedTrack,
        'circle-stroke-width': 2,
      },
    });
  }
}

export function FlightMap({
  focusLocation,
  radiusNm,
  theme,
  flights,
  nearbyAirports,
  selectedHex,
  selectedAirportIata,
  activeAirport,
  centerTrigger,
  fitTrackTrigger,
  followSelected,
  isPaused,
  onSelectFlight,
  onSelectAirport,
  onSelectCity,
  onUserDrag,
}: FlightMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const styleReadyRef = useRef<boolean>(false);
  const currentThemeRef = useRef<ResolvedTheme>(theme);
  const focusMarkerRef = useRef<maplibregl.Marker | null>(null);
  const airportMarkersRef = useRef<maplibregl.Marker[]>([]);
  const planeMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const markerStateRef = useRef<
    Map<string, { selected: boolean; theme: ResolvedTheme; isStale: boolean; isGround: boolean; label: string; hasTrack: boolean }>
  >(new Map());
  const motionRef = useRef<Map<string, AircraftMotionState>>(new Map());
  const wakeHistoryRef = useRef<Map<string, Array<{ lat: number; lon: number }>>>(new Map());

  // Track geometry caches so theme switches preserve live tracks immediately
  const flownSegmentsBaseRef = useRef<Array<Array<[number, number]>>>([]);
  const flownOriginRef = useRef<[number, number] | null>(null);
  const destLonLatRef = useRef<[number, number] | null>(null);
  const flownTrackLatLonRef = useRef<Array<[number, number]>>([]);

  const selectedHexRef = useRef<string | null>(selectedHex);
  const followSelectedRef = useRef<boolean>(followSelected);
  const flightsRef = useRef<Flight[]>(flights);
  const focusLocationRef = useRef<FocusLocation>(focusLocation);
  const radiusNmRef = useRef<RadarRadiusNm>(radiusNm);
  const isPausedRef = useRef<boolean>(isPaused);
  const isZoomingRef = useRef<boolean>(false);
  const isDraggingRef = useRef<boolean>(false);
  const anchorRef = useRef<{ lat: number; lon: number } | null>({
    lat: focusLocation.lat,
    lon: focusLocation.lon,
  });
  const anchorLockedRef = useRef<boolean>(true);
  const cameraGlideRef = useRef<{
    startLon: number;
    startLat: number;
    startMs: number;
    durationMs: number;
  } | null>(null);
  const lastTargetCenterRef = useRef<{ lat: number; lon: number } | null>(null);

  const onSelectFlightRef = useRef(onSelectFlight);
  const onSelectAirportRef = useRef(onSelectAirport);
  const onSelectCityRef = useRef(onSelectCity);
  const onUserDragRef = useRef(onUserDrag);

  selectedHexRef.current = selectedHex;
  followSelectedRef.current = followSelected;
  flightsRef.current = flights;
  focusLocationRef.current = focusLocation;
  radiusNmRef.current = radiusNm;
  isPausedRef.current = isPaused;
  onSelectFlightRef.current = onSelectFlight;
  onSelectAirportRef.current = onSelectAirport;
  onSelectCityRef.current = onSelectCity;
  onUserDragRef.current = onUserDrag;

  const syncRangeRingsSource = (map: maplibregl.Map) => {
    const src = map.getSource('range-rings') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    const f = focusLocationRef.current;
    const r = radiusNmRef.current;
    const isDark = currentThemeRef.current === 'dark';
    src.setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { opacity: isDark ? 0.42 : 0.65 },
          geometry: {
            type: 'LineString',
            coordinates: createGeodesicCircleCoords(f.lat, f.lon, r, 112),
          },
        },
        {
          type: 'Feature',
          properties: { opacity: isDark ? 0.28 : 0.48 },
          geometry: {
            type: 'LineString',
            coordinates: createGeodesicCircleCoords(f.lat, f.lon, r * 0.5, 96),
          },
        },
      ],
    });
  };

  const syncWakeLinesSource = (map: maplibregl.Map) => {
    const src = map.getSource('plane-wakes') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    const features: GeoJSON.Feature<GeoJSON.LineString>[] = [];
    const selHex = selectedHexRef.current;

    for (const [hex, hist] of wakeHistoryRef.current.entries()) {
      if (hex === selHex || hist.length < 2) continue;
      for (let i = 1; i < hist.length; i++) {
        const a = hist[i - 1];
        const b = hist[i];
        const d = haversineNm(a.lat, a.lon, b.lat, b.lon);
        if (d < 0.08 || d > 15) continue;
        features.push({
          type: 'Feature',
          properties: { alpha: i / (hist.length - 1) },
          geometry: {
            type: 'LineString',
            coordinates: [
              [a.lon, a.lat],
              [b.lon, b.lat],
            ],
          },
        });
      }
    }

    src.setData({ type: 'FeatureCollection', features });
  };

  const syncTrackSources = (
    map: maplibregl.Map,
    curLonLat: [number, number] | null
  ) => {
    const pastSrc = map.getSource('selected-track-past') as maplibregl.GeoJSONSource | undefined;
    const futureSrc = map.getSource('selected-track-future') as maplibregl.GeoJSONSource | undefined;
    const originSrc = map.getSource('selected-track-origin') as maplibregl.GeoJSONSource | undefined;

    if (pastSrc) {
      const segs = flownSegmentsBaseRef.current;
      if (segs.length === 0) {
        pastSrc.setData(emptyFeatureCollection());
      } else {
        const features: GeoJSON.Feature<GeoJSON.LineString>[] = segs.map((seg, idx) => {
          const isLast = idx === segs.length - 1;
          const coords =
            isLast && curLonLat && Math.abs(curLonLat[0] - seg[seg.length - 1][0]) <= 180
              ? [...seg, curLonLat]
              : seg;
          return {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: coords },
          };
        });
        pastSrc.setData({ type: 'FeatureCollection', features });
      }
    }

    if (originSrc) {
      if (flownOriginRef.current) {
        originSrc.setData({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {},
              geometry: { type: 'Point', coordinates: flownOriginRef.current },
            },
          ],
        });
      } else {
        originSrc.setData(emptyFeatureCollection());
      }
    }

    if (futureSrc) {
      const dest = destLonLatRef.current;
      if (dest && curLonLat && Math.abs(dest[0] - curLonLat[0]) <= 180) {
        futureSrc.setData({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {},
              geometry: { type: 'LineString', coordinates: [curLonLat, dest] },
            },
          ],
        });
      } else {
        futureSrc.setData(emptyFeatureCollection());
      }
    }
  };

  const getAvailCenterPx = (map: maplibregl.Map): { x: number; y: number } => {
    const mapRect = map.getContainer().getBoundingClientRect();
    const readRect = (selector: string) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? r : null;
    };
    return computeAvailableViewportCenter(mapRect, {
      top: readRect('[data-hud="top"]'),
      sheet: readRect('[data-hud="sheet"]'),
      detail: readRect('[data-hud="detail"]'),
      isDesktop: window.innerWidth >= 768,
    });
  };

  const computeOffsetMapCenter = (
    map: maplibregl.Map,
    lat: number,
    lon: number
  ): { lng: number; lat: number } => {
    const avail = getAvailCenterPx(map);
    const rect = map.getContainer().getBoundingClientRect();
    const offsetX = avail.x - rect.width / 2;
    const offsetY = avail.y - rect.height / 2;
    const targetPx = map.project([lon, lat]);
    const desiredCenterPx = { x: targetPx.x - offsetX, y: targetPx.y - offsetY };
    const ll = map.unproject([desiredCenterPx.x, desiredCenterPx.y]);
    return { lng: ll.lng, lat: ll.lat };
  };

  const getActiveTargetLatLon = (): { lat: number; lon: number } | null => {
    if (followSelectedRef.current && selectedHexRef.current) {
      const hex = selectedHexRef.current;
      const motion = motionRef.current.get(hex);
      const fallback = motion ? undefined : flightsRef.current.find((f) => f.hex === hex);
      const lat = motion ? motion.renderLat : fallback?.lat;
      const lon = motion ? motion.renderLon : fallback?.lon;
      if (lat !== undefined && lon !== undefined) return { lat, lon };
      return null;
    }
    if (anchorLockedRef.current && anchorRef.current) {
      return anchorRef.current;
    }
    return null;
  };

  const startCameraGlide = (durationMs = 560) => {
    const map = mapRef.current;
    if (!map || isZoomingRef.current || isDraggingRef.current) return;
    const target = getActiveTargetLatLon();
    if (!target) return;

    const desired = computeOffsetMapCenter(map, target.lat, target.lon);
    if (prefersReducedMotion()) {
      cameraGlideRef.current = null;
      map.jumpTo({ center: [desired.lng, desired.lat] });
      lastTargetCenterRef.current = { lat: desired.lat, lon: desired.lng };
      return;
    }

    lastTargetCenterRef.current = { lat: desired.lat, lon: desired.lng };
    const c = map.getCenter();
    cameraGlideRef.current = {
      startLon: c.lng,
      startLat: c.lat,
      startMs: performance.now(),
      durationMs,
    };
  };

  // Initialize MapLibre GL map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    ensureMapLibreWorker();

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildLookUpMapStyle(theme),
      center: [focusLocation.lon, focusLocation.lat],
      zoom: getZoomForRadius(radiusNm),
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      pitch: 0,
      bearing: 0,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      attributionControl: false,
    });

    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');

    const handleStyleLoad = () => {
      styleReadyRef.current = true;
      ensureDynamicLayers(map, currentThemeRef.current);
      syncRangeRingsSource(map);
      syncWakeLinesSource(map);
      const sel = selectedHexRef.current;
      const m = sel ? motionRef.current.get(sel) : undefined;
      syncTrackSources(map, m ? [m.renderLon, m.renderLat] : null);
    };

    map.on('style.load', handleStyleLoad);

    map.on('click', (e) => {
      const hitLayers = ['place-city', 'place-town'].filter((id) => Boolean(map.getLayer(id)));
      if (hitLayers.length > 0 && onSelectCityRef.current) {
        const pad = 14;
        const hits = map.queryRenderedFeatures(
          [
            [e.point.x - pad, e.point.y - pad],
            [e.point.x + pad, e.point.y + pad],
          ],
          { layers: hitLayers }
        );
        const hit = hits[0];
        if (hit) {
          const props = (hit.properties ?? {}) as Record<string, unknown>;
          const rawName =
            (typeof props['name:en'] === 'string' && props['name:en'].trim()) ||
            (typeof props['name:latin'] === 'string' && props['name:latin'].trim()) ||
            (typeof props.name === 'string' && props.name.trim()) ||
            '';
          if (rawName) {
            const coords =
              hit.geometry.type === 'Point' && Array.isArray(hit.geometry.coordinates)
                ? (hit.geometry.coordinates as [number, number])
                : ([e.lngLat.lng, e.lngLat.lat] as [number, number]);
            onSelectCityRef.current({
              label: rawName,
              lat: coords[1],
              lon: coords[0],
            });
            return;
          }
        }
      }
      onSelectFlightRef.current(null);
    });

    map.on('mousemove', (e) => {
      const hitLayers = ['place-city', 'place-town'].filter((id) => Boolean(map.getLayer(id)));
      if (hitLayers.length === 0) {
        map.getCanvas().style.cursor = '';
        return;
      }
      const hits = map.queryRenderedFeatures(e.point, { layers: hitLayers });
      map.getCanvas().style.cursor = hits.length > 0 ? 'pointer' : '';
    });

    map.on('mouseout', () => {
      map.getCanvas().style.cursor = '';
    });

    map.on('zoomstart', () => {
      isZoomingRef.current = true;
      cameraGlideRef.current = null;
    });
    map.on('zoomend', () => {
      isZoomingRef.current = false;
    });
    map.on('dragstart', () => {
      isDraggingRef.current = true;
      cameraGlideRef.current = null;
      anchorLockedRef.current = false;
      onUserDragRef.current?.();
    });
    map.on('dragend', () => {
      isDraggingRef.current = false;
    });

    // ResizeObserver keeps map sharp and re-centers active subject smoothly when sheet expands/collapses
    const ro = new ResizeObserver(() => {
      map.resize();
      if (getActiveTargetLatLon()) {
        startCameraGlide(260);
      }
    });
    ro.observe(containerRef.current);

    mapRef.current = map;

    return () => {
      ro.disconnect();
      focusMarkerRef.current?.remove();
      focusMarkerRef.current = null;
      for (const m of airportMarkersRef.current) m.remove();
      airportMarkersRef.current = [];
      for (const m of planeMarkersRef.current.values()) m.remove();
      planeMarkersRef.current.clear();
      markerStateRef.current.clear();
      motionRef.current.clear();
      map.remove();
      mapRef.current = null;
      styleReadyRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Theme switch without recreating map, camera, or losing selection
  useEffect(() => {
    const map = mapRef.current;
    if (!map || currentThemeRef.current === theme) return;
    currentThemeRef.current = theme;
    styleReadyRef.current = false;

    const c = map.getCenter();
    const z = map.getZoom();
    map.setStyle(buildLookUpMapStyle(theme), { diff: false });
    map.once('style.load', () => {
      map.jumpTo({ center: c, zoom: z, pitch: 0, bearing: 0 });
    });
  }, [theme]);

  // Update focus dot & geodesic range rings when focus, radius, or theme changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (styleReadyRef.current) {
      syncRangeRingsSource(map);
    }

    focusMarkerRef.current?.remove();
    const isSameAsAirport = nearbyAirports.some(
      (ap) => haversineNm(ap.lat, ap.lon, focusLocation.lat, focusLocation.lon) < 1.2
    );
    if (!isSameAsAirport) {
      const m = new maplibregl.Marker({
        element: buildFocusMarkerEl(theme),
        anchor: 'center',
      })
        .setLngLat([focusLocation.lon, focusLocation.lat])
        .addTo(map);
      focusMarkerRef.current = m;
    } else {
      focusMarkerRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusLocation.lat, focusLocation.lon, radiusNm, theme, nearbyAirports]);

  // Fly to new focus location / radius change (do NOT re-fly just on theme toggle!)
  const prevFocusKeyRef = useRef(`${focusLocation.lat},${focusLocation.lon},${radiusNm}`);
  useEffect(() => {
    const key = `${focusLocation.lat},${focusLocation.lon},${radiusNm}`;
    if (prevFocusKeyRef.current === key) return;
    prevFocusKeyRef.current = key;

    const map = mapRef.current;
    if (!map) return;
    anchorRef.current = { lat: focusLocation.lat, lon: focusLocation.lon };
    anchorLockedRef.current = true;
    const targetZoom = getZoomForRadius(radiusNm);
    cameraGlideRef.current = null;

    const raf = window.requestAnimationFrame(() => {
      if (!mapRef.current) return;
      map.jumpTo({ zoom: targetZoom });
      const offset = computeOffsetMapCenter(map, focusLocation.lat, focusLocation.lon);
      lastTargetCenterRef.current = { lat: offset.lat, lon: offset.lng };
      if (prefersReducedMotion()) {
        map.jumpTo({ center: [offset.lng, offset.lat], zoom: targetZoom });
      } else {
        map.flyTo({ center: [offset.lng, offset.lat], zoom: targetZoom, duration: 680 });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [focusLocation.lat, focusLocation.lon, radiusNm]);

  // Initial viewport offset centering on first load
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const raf = window.requestAnimationFrame(() => {
      startCameraGlide(0);
    });
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Render airport markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    for (const m of airportMarkersRef.current) m.remove();
    airportMarkersRef.current = [];

    for (const airport of nearbyAirports) {
      const isSelected = airport.iata === selectedAirportIata;
      const el = buildAirportMarkerEl(airport, isSelected, theme, () =>
        onSelectAirportRef.current(airport)
      );
      const marker = new maplibregl.Marker({ element: el, anchor: 'left' })
        .setLngLat([airport.lon, airport.lat])
        .addTo(map);
      airportMarkersRef.current.push(marker);
    }
  }, [nearbyAirports, selectedAirportIata, theme]);

  // Reconcile incoming ADS-B snapshots into smooth motion states & short real-observation wakes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const now = Date.now();
    const activeHexes = new Set<string>();

    for (const flight of flights) {
      activeHexes.add(flight.hex);
      const isSelected = flight.hex === selectedHex;
      const isStale = flight.seenSec >= STALE_THRESHOLD_SEC;
      const isGround = flight.altitudeFt === 'ground';
      const label = flight.flightNumber ?? flight.callsign;
      const hasTrack = flight.trackDeg !== null && Number.isFinite(flight.trackDeg);

      const prevMotion = motionRef.current.get(flight.hex);
      const motion = prevMotion
        ? reconcileMotionState(prevMotion, flight, now)
        : createMotionState(flight, now);
      motionRef.current.set(flight.hex, motion);

      // Record genuine observation history (max 4 real points) for subtle wakes
      if (!isGround && !isStale) {
        const hist = wakeHistoryRef.current.get(flight.hex) ?? [];
        const last = hist[hist.length - 1];
        if (!last || haversineNm(last.lat, last.lon, flight.lat, flight.lon) >= 0.15) {
          const nextHist = [...hist, { lat: flight.lat, lon: flight.lon }];
          if (nextHist.length > 4) nextHist.shift();
          wakeHistoryRef.current.set(flight.hex, nextHist);
        }
      }

      const existing = planeMarkersRef.current.get(flight.hex);
      const prevState = markerStateRef.current.get(flight.hex);

      if (!existing) {
        const hex = flight.hex;
        const el = buildAircraftMarkerEl(flight, motion.renderTrack, isSelected, theme, () =>
          onSelectFlightRef.current(hex)
        );
        const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([motion.renderLon, motion.renderLat])
          .addTo(map);
        planeMarkersRef.current.set(hex, marker);
        markerStateRef.current.set(hex, { selected: isSelected, theme, isStale, isGround, label, hasTrack });
      } else {
        existing.setLngLat([motion.renderLon, motion.renderLat]);
        const needsUpdate =
          !prevState ||
          prevState.selected !== isSelected ||
          prevState.theme !== theme ||
          prevState.isStale !== isStale ||
          prevState.isGround !== isGround ||
          prevState.label !== label ||
          prevState.hasTrack !== hasTrack;
        if (needsUpdate) {
          updateAircraftMarkerEl(
            existing.getElement() as HTMLDivElement,
            flight,
            motion.renderTrack,
            isSelected,
            theme
          );
          markerStateRef.current.set(flight.hex, { selected: isSelected, theme, isStale, isGround, label, hasTrack });
        }
      }
    }

    // Prune vanished aircraft
    for (const [hex, marker] of planeMarkersRef.current.entries()) {
      if (!activeHexes.has(hex)) {
        marker.remove();
        planeMarkersRef.current.delete(hex);
        markerStateRef.current.delete(hex);
        motionRef.current.delete(hex);
        wakeHistoryRef.current.delete(hex);
      }
    }

    if (styleReadyRef.current) {
      syncWakeLinesSource(map);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flights, selectedHex, theme]);

  // 60 FPS smooth dead-reckoning & camera glide loop
  useEffect(() => {
    let rafId = 0;
    let lastFrameMs = performance.now();
    let lastTrackSyncMs = 0;

    const animate = (frameNow: number) => {
      const dtSec = (frameNow - lastFrameMs) / 1000;
      lastFrameMs = frameNow;
      const nowMs = Date.now();
      const map = mapRef.current;

      if (!isPausedRef.current && !prefersReducedMotion()) {
        for (const [hex, motion] of motionRef.current.entries()) {
          const marker = planeMarkersRef.current.get(hex);
          if (!marker) continue;

          const next = stepMotionState(motion, nowMs, dtSec);
          motionRef.current.set(hex, next);
          marker.setLngLat([next.renderLon, next.renderLat]);

          const el = marker.getElement();
          const svg = el.querySelector('[data-plane-svg]') as HTMLElement | null;
          if (svg && svg.tagName.toLowerCase() === 'svg') {
            svg.style.transform = `rotate(${next.renderTrack.toFixed(1)}deg)`;
          }
        }
      }

      // Keep selected flight track tip synced at ~30fps
      if (
        map &&
        styleReadyRef.current &&
        selectedHexRef.current &&
        frameNow - lastTrackSyncMs > 32
      ) {
        const tracked = motionRef.current.get(selectedHexRef.current);
        if (tracked) {
          syncTrackSources(map, [tracked.renderLon, tracked.renderLat]);
          lastTrackSyncMs = frameNow;
        }
      }

      if (map && !isZoomingRef.current && !isDraggingRef.current) {
        const isAircraftFollow = Boolean(followSelectedRef.current && selectedHexRef.current);
        const target = getActiveTargetLatLon();
        const glide = cameraGlideRef.current;

        if (target && glide) {
          const desired = computeOffsetMapCenter(map, target.lat, target.lon);
          const rawT = (frameNow - glide.startMs) / Math.max(1, glide.durationMs);
          const t = Math.min(1, Math.max(0, rawT));
          const eased = easeInOutCubic(t);
          const startPx = map.project([glide.startLon, glide.startLat]);
          const endPx = map.project([desired.lng, desired.lat]);
          const nextLL = map.unproject([
            startPx.x + (endPx.x - startPx.x) * eased,
            startPx.y + (endPx.y - startPx.y) * eased,
          ]);
          map.jumpTo({ center: [nextLL.lng, nextLL.lat] });
          lastTargetCenterRef.current = { lat: desired.lat, lon: desired.lng };
          if (t >= 1) {
            cameraGlideRef.current = null;
          }
        } else if (target && isAircraftFollow) {
          const desired = computeOffsetMapCenter(map, target.lat, target.lon);
          const curCenter = map.getCenter();
          const curPx = map.project([curCenter.lng, curCenter.lat]);
          const endPx = map.project([desired.lng, desired.lat]);
          const distPx = Math.hypot(endPx.x - curPx.x, endPx.y - curPx.y);
          if (distPx > 0.35) {
            const alpha = prefersReducedMotion()
              ? 1
              : 1 - Math.exp(-Math.min(Math.max(dtSec, 0.008), 0.1) / 0.16);
            const nextLL = map.unproject([
              curPx.x + (endPx.x - curPx.x) * alpha,
              curPx.y + (endPx.y - curPx.y) * alpha,
            ]);
            map.jumpTo({ center: [nextLL.lng, nextLL.lat] });
            lastTargetCenterRef.current = { lat: desired.lat, lon: desired.lng };
          }
        }
      }

      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-center selected aircraft cleanly into available viewport
  useEffect(() => {
    if (!followSelected || !selectedHex) {
      if (!activeAirport) {
        cameraGlideRef.current = null;
      }
      return;
    }
    const raf = window.requestAnimationFrame(() => startCameraGlide(580));
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followSelected, selectedHex]);

  // Center selected airport or recenter trigger when no aircraft is selected
  useEffect(() => {
    if (selectedHex) return;
    if (activeAirport) {
      anchorRef.current = { lat: activeAirport.lat, lon: activeAirport.lon };
      anchorLockedRef.current = true;
    } else {
      anchorRef.current = { lat: focusLocation.lat, lon: focusLocation.lon };
      anchorLockedRef.current = true;
    }
    const raf = window.requestAnimationFrame(() => startCameraGlide(560));
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAirport?.iata, centerTrigger]);

  // Fetch & render selected aircraft flown track since takeoff
  const selectedDestIata = selectedHex
    ? flights.find((f) => f.hex === selectedHex)?.destinationIata
    : undefined;

  useEffect(() => {
    const clearTrack = () => {
      flownSegmentsBaseRef.current = [];
      flownOriginRef.current = null;
      destLonLatRef.current = null;
      flownTrackLatLonRef.current = [];
      if (mapRef.current && styleReadyRef.current) {
        syncTrackSources(mapRef.current, null);
      }
    };

    if (!selectedHex) {
      clearTrack();
      return;
    }

    const controller = new AbortController();
    const currentFlight = flightsRef.current.find((f) => f.hex === selectedHex);
    clearTrack();

    const applyDest = (curPos: [number, number] | null) => {
      const code = flightsRef.current.find((f) => f.hex === selectedHex)?.destinationIata;
      const ap = code ? AIRPORT_BY_IATA.get(code.toUpperCase()) : undefined;
      if (ap && curPos && Math.abs(ap.lon - curPos[0]) <= 180) {
        destLonLatRef.current = [ap.lon, ap.lat];
      } else {
        destLonLatRef.current = null;
      }
    };

    const initialMotion = motionRef.current.get(selectedHex);
    const initialPos: [number, number] | null = initialMotion
      ? [initialMotion.renderLon, initialMotion.renderLat]
      : currentFlight
        ? [currentFlight.lon, currentFlight.lat]
        : null;
    applyDest(initialPos);
    if (mapRef.current && styleReadyRef.current) {
      syncTrackSources(mapRef.current, initialPos);
    }

    fetchAircraftTrack(selectedHex, currentFlight?.callsign, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        const motion = motionRef.current.get(selectedHex);
        const live = flightsRef.current.find((f) => f.hex === selectedHex);
        const curPos: [number, number] | null = motion
          ? [motion.renderLon, motion.renderLat]
          : live
            ? [live.lon, live.lat]
            : null;

        if (res.points.length >= 2) {
          const latLon: Array<[number, number]> = res.points.map((pt: TrackPoint) => [
            pt.lat,
            pt.lon,
          ]);
          const segsLatLon = splitAntimeridianSegments(latLon);
          flownSegmentsBaseRef.current = segsLatLon.map((seg) =>
            seg.map(([lat, lon]) => [lon, lat] as [number, number])
          );
          flownTrackLatLonRef.current = segsLatLon[segsLatLon.length - 1] ?? [];
          flownOriginRef.current = [res.points[0].lon, res.points[0].lat];
        } else {
          flownSegmentsBaseRef.current = [];
          flownTrackLatLonRef.current = [];
          flownOriginRef.current = null;
        }

        applyDest(curPos);
        if (mapRef.current && styleReadyRef.current) {
          syncTrackSources(mapRef.current, curPos);
        }
      })
      .catch(() => {
        // non-fatal
      });

    return () => {
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedHex]);

  // Update dashed remaining route if destination enrichment arrives after selection
  useEffect(() => {
    if (!selectedHex) return;
    const motion = motionRef.current.get(selectedHex);
    const live = flightsRef.current.find((f) => f.hex === selectedHex);
    const curPos: [number, number] | null = motion
      ? [motion.renderLon, motion.renderLat]
      : live
        ? [live.lon, live.lat]
        : null;

    const ap = selectedDestIata
      ? AIRPORT_BY_IATA.get(selectedDestIata.toUpperCase())
      : undefined;
    if (ap && curPos && Math.abs(ap.lon - curPos[0]) <= 180) {
      destLonLatRef.current = [ap.lon, ap.lat];
    } else {
      destLonLatRef.current = null;
    }

    if (mapRef.current && styleReadyRef.current) {
      syncTrackSources(mapRef.current, curPos);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDestIata, selectedHex]);

  // Fit entire flown track into the unobstructed viewport
  const prevFitTriggerRef = useRef(fitTrackTrigger);
  useEffect(() => {
    if (fitTrackTrigger === prevFitTriggerRef.current) return;
    prevFitTriggerRef.current = fitTrackTrigger;

    const map = mapRef.current;
    if (!map || !selectedHex) return;

    const pts: Array<[number, number]> = [...flownTrackLatLonRef.current];
    const motion = motionRef.current.get(selectedHex);
    const live = flightsRef.current.find((f) => f.hex === selectedHex);
    if (motion) pts.push([motion.renderLat, motion.renderLon]);
    else if (live) pts.push([live.lat, live.lon]);

    if (pts.length < 2) {
      startCameraGlide(520);
      return;
    }

    const bounds = new maplibregl.LngLatBounds(
      [pts[0][1], pts[0][0]],
      [pts[0][1], pts[0][0]]
    );
    for (const [lat, lon] of pts) {
      bounds.extend([lon, lat]);
    }

    const readRect = (selector: string) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? r : null;
    };
    const isDesktop = window.innerWidth >= 768;
    const topRect = readRect('[data-hud="top"]');
    const sheetRect = readRect('[data-hud="sheet"]');
    const detailRect = readRect('[data-hud="detail"]');

    const mapRect = map.getContainer().getBoundingClientRect();
    const padTop = (topRect ? Math.max(24, topRect.bottom - mapRect.top) : 96) + 28;
    let padBottom = 40;
    let padLeft = 36;
    let padRight = 36;

    if (isDesktop) {
      if (sheetRect && sheetRect.height > 120) {
        padLeft = Math.max(36, sheetRect.right - mapRect.left + 28);
      }
      if (detailRect) {
        padRight = Math.max(36, mapRect.right - detailRect.left + 28);
      }
    } else {
      const bOverlay = detailRect ?? sheetRect;
      if (bOverlay) {
        padBottom = Math.max(40, mapRect.bottom - bOverlay.top + 28);
      }
    }

    cameraGlideRef.current = null;
    anchorLockedRef.current = false;
    map.fitBounds(bounds, {
      padding: { top: padTop, bottom: padBottom, left: padLeft, right: padRight },
      maxZoom: 11,
      duration: prefersReducedMotion() ? 0 : 720,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitTrackTrigger]);

  return (
    <div
      ref={containerRef}
      className="lookup-map-root absolute inset-0 w-full h-full"
      aria-label="Live aircraft radar map"
    />
  );
}
