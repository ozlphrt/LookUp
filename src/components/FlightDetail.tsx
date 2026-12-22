import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronUp,
  Crosshair,
  Gauge,
  Loader2,
  MoreHorizontal,
  Navigation2,
  Plane,
  Radio,
  Route,
  Target,
  X,
} from 'lucide-react';
import type { Flight, UserSettings } from '../types/flight';
import { AIRPORT_BY_IATA } from '../data/airports';
import {
  fetchAircraftByHex,
  fetchFlightFromAirLabs,
  fetchRouteByCallsign,
} from '../services/enrichmentApi';
import {
  compassDirection,
  formatAltitude,
  formatDistance,
  formatSpeed,
  haversineNm,
} from '../utils/geo';

interface FlightDetailProps {
  flight: Flight;
  settings: UserSettings;
  followSelected: boolean;
  onToggleFollow: () => void;
  onFitTrack: () => void;
  onClose: () => void;
  onEnriched: () => void;
}

const STALE_THRESHOLD_SEC = 30;

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function splitMetricValue(
  value: number | 'ground' | null,
  convert: (v: number) => string
): string {
  if (value === 'ground') return 'GND';
  if (value === null || !Number.isFinite(value)) return '—';
  return convert(value);
}

export function FlightDetail({
  flight,
  settings,
  followSelected,
  onToggleFollow,
  onFitTrack,
  onClose,
  onEnriched,
}: FlightDetailProps) {
  const [isEnriching, setIsEnriching] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  useEffect(() => {
    setIsMinimized(false);
    setMenuOpen(false);
  }, [flight.hex]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (menuOpen) setMenuOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [menuOpen]);

  useEffect(() => {
    let active = true;
    const needRoute =
      !flight.originIata && !flight.destinationIata && /^[A-Z]{2,3}\d/.test(flight.callsign);
    const needAc = !flight.aircraftModel || !flight.registration;
    const needFlightNumber =
      !flight.flightNumber && Boolean(settings.airlabsApiKey.trim());
    if (!needRoute && !needAc && !needFlightNumber) return;

    setIsEnriching(true);
    Promise.all([
      needRoute ? fetchRouteByCallsign(flight.callsign) : Promise.resolve(null),
      needAc ? fetchAircraftByHex(flight.hex) : Promise.resolve(null),
      needFlightNumber
        ? fetchFlightFromAirLabs(flight.callsign, flight.hex, settings.airlabsApiKey)
        : Promise.resolve(null),
    ])
      .then(() => {
        if (active) onEnriched();
      })
      .finally(() => {
        if (active) setIsEnriching(false);
      });

    return () => {
      active = false;
    };
  }, [
    flight.hex,
    flight.callsign,
    flight.flightNumber,
    flight.originIata,
    flight.destinationIata,
    flight.aircraftModel,
    flight.registration,
    settings.airlabsApiKey,
    onEnriched,
  ]);

  const origin = flight.originIata
    ? AIRPORT_BY_IATA.get(flight.originIata.toUpperCase())
    : undefined;
  const dest = flight.destinationIata
    ? AIRPORT_BY_IATA.get(flight.destinationIata.toUpperCase())
    : undefined;

  const hasRoute = Boolean(flight.originIata || flight.destinationIata);
  const isStale = flight.seenSec >= STALE_THRESHOLD_SEC;

  const routeProgress = useMemo(() => {
    if (!origin || !dest) return null;
    const fromOrigin = haversineNm(origin.lat, origin.lon, flight.lat, flight.lon);
    const toDest = haversineNm(flight.lat, flight.lon, dest.lat, dest.lon);
    const total = Math.max(1, fromOrigin + toDest);
    const pct = Math.max(2, Math.min(98, Math.round((fromOrigin / total) * 100)));
    const etaMin =
      flight.groundSpeedKt && flight.groundSpeedKt > 80
        ? (toDest / flight.groundSpeedKt) * 60
        : null;
    return { pct, toDestNm: toDest, etaMin };
  }, [origin, dest, flight.lat, flight.lon, flight.groundSpeedKt]);

  const altUnit = settings.units === 'metric' ? 'm' : 'ft';
  const spdUnit = settings.units === 'metric' ? 'km/h' : 'kt';
  const altValue = splitMetricValue(flight.altitudeFt, (v) =>
    settings.units === 'metric'
      ? Math.round(v * 0.3048).toLocaleString()
      : Math.round(v).toLocaleString()
  );
  const spdValue = splitMetricValue(flight.groundSpeedKt, (v) =>
    settings.units === 'metric' ? String(Math.round(v * 1.852)) : String(Math.round(v))
  );

  const altSecondarySpeed =
    flight.groundSpeedKt !== null && Number.isFinite(flight.groundSpeedKt)
      ? settings.units === 'metric'
        ? `${Math.round(flight.groundSpeedKt)} kt`
        : `${Math.round(flight.groundSpeedKt * 1.852)} km/h`
      : '—';

  const vrate = (() => {
    const fpm = flight.verticalRateFpm;
    if (fpm === null || !Number.isFinite(fpm)) {
      return { text: '—', color: 'var(--lu-text-muted)', dir: 'flat' as const };
    }
    if (Math.abs(fpm) < 100) {
      return { text: 'Level flight', color: 'var(--lu-text-secondary)', dir: 'flat' as const };
    }
    const up = fpm > 0;
    const formatted =
      settings.units === 'metric'
        ? `${Math.abs(fpm * 0.00508).toFixed(1)} m/s`
        : `${Math.abs(Math.round(fpm)).toLocaleString()} ft/min`;
    return {
      text: `${up ? '▲' : '▼'} ${formatted}`,
      color: up ? 'var(--lu-ascent)' : 'var(--lu-descent)',
      dir: up ? ('up' as const) : ('down' as const),
    };
  })();

  const rangeParts = formatDistance(flight.distanceNm, settings.units).split(' ');
  const bearingDegRounded = Math.round(((flight.bearingFromFocusDeg % 360) + 360) % 360);
  const trackDegRounded =
    flight.trackDeg !== null ? Math.round(((flight.trackDeg % 360) + 360) % 360) : null;

  const displayId = flight.flightNumber ?? flight.callsign;
  const subtitleParts = [
    flight.airline || 'Private operator',
    flight.aircraftModel && flight.aircraftModel !== flight.aircraftType
      ? flight.aircraftModel
      : flight.aircraftType || null,
  ].filter(Boolean);

  const footerItems = [
    flight.aircraftType || null,
    flight.flightNumber ? flight.callsign : null,
    `HEX ${flight.hex.toUpperCase()}`,
    `SQK ${flight.squawk || '—'}`,
  ].filter(Boolean);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
    const delta = endY - touchStartYRef.current;
    touchStartYRef.current = null;
    if (delta > 36) setIsMinimized(true);
    else if (delta < -36) setIsMinimized(false);
  };

  // Collapsed slim ticker summary
  if (isMinimized) {
    return (
      <section
        data-hud="detail"
        aria-label={`Selected flight ${displayId} summary`}
        className="lu-sheet-surface lu-sheet-surface-card lu-sheet-transition pointer-events-auto max-w-full fixed bottom-0 left-0 right-0 md:left-1/2 md:-translate-x-1/2 md:w-full md:max-w-[720px] rounded-t-[26px] z-[550] px-5 pt-2 pb-[max(14px,env(safe-area-inset-bottom))]"
      >
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          aria-label="Expand flight details"
          className="w-full flex flex-col items-center cursor-pointer"
        >
          <div
            className="w-[40px] h-[4px] rounded-full mb-2.5"
            style={{ background: 'var(--lu-handle)' }}
          />
          <div className="w-full flex items-center justify-between gap-3">
            <div className="min-w-0 flex items-center gap-2.5">
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                style={{
                  background: 'var(--lu-selected-soft)',
                  color: 'var(--lu-selected)',
                }}
              >
                <Plane className="w-4 h-4" />
              </div>
              <span
                className="text-[17px] font-bold tracking-[-0.01em] shrink-0 tabular-nums"
                style={{ color: 'var(--lu-text-primary)' }}
              >
                {displayId}
              </span>
              <span
                className="text-[13px] truncate tabular-nums"
                style={{ color: 'var(--lu-text-secondary)' }}
              >
                {hasRoute
                  ? `${flight.originIata || '—'} → ${flight.destinationIata || '—'}`
                  : `${formatAltitude(flight.altitudeFt, settings.units)} · ${formatSpeed(
                      flight.groundSpeedKt,
                      settings.units
                    )}`}
              </span>
            </div>
            <ChevronUp
              className="w-5 h-5 shrink-0"
              style={{ color: 'var(--lu-text-secondary)' }}
            />
          </div>
        </button>
      </section>
    );
  }

  return (
    <section
      data-hud="detail"
      aria-label={`Flight details for ${displayId}`}
      className="lu-sheet-surface lu-sheet-surface-card lu-sheet-transition pointer-events-auto max-w-full max-h-[calc(100%-76px)] overflow-y-auto fixed bottom-0 left-0 right-0 md:left-1/2 md:-translate-x-1/2 md:w-full md:max-w-[720px] rounded-t-[32px] z-[550] pb-[max(16px,env(safe-area-inset-bottom))]"
    >
      {/* Drag Handle */}
      <button
        type="button"
        onClick={() => setIsMinimized(true)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        aria-label="Collapse flight details"
        className="w-full pt-[10px] pb-2 flex items-center justify-center cursor-pointer"
      >
        <span
          className="w-[40px] h-[4px] rounded-full"
          style={{ background: 'var(--lu-handle)' }}
        />
      </button>

      <div className="px-5">
        {/* Header Row */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex items-center gap-3 flex-1">
            {/* Neutral Circular Airline Emblem */}
            <div
              className="w-[34px] h-[34px] rounded-full flex items-center justify-center shrink-0"
              style={{
                background: 'var(--lu-selected-soft)',
                border: '1px solid var(--lu-border-subtle)',
                color: 'var(--lu-selected)',
              }}
              aria-hidden="true"
            >
              <Plane className="w-[17px] h-[17px] -rotate-45" strokeWidth={2} />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <h2
                  className="text-[20px] font-bold leading-none tracking-[-0.015em] shrink-0 tabular-nums"
                  style={{ color: 'var(--lu-text-primary)' }}
                >
                  {displayId}
                </h2>
                {flight.registration && (
                  <span
                    className="hidden min-[355px]:inline-flex text-[10px] font-semibold leading-none px-2 py-[5px] rounded-full shrink-0 tabular-nums"
                    style={{
                      background: 'var(--lu-pill-bg)',
                      border: '1px solid var(--lu-border-subtle)',
                      color: 'var(--lu-text-secondary)',
                    }}
                  >
                    {flight.registration}
                  </span>
                )}
                {isEnriching && (
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin shrink-0"
                    style={{ color: 'var(--lu-selected)' }}
                  />
                )}
              </div>
              <div
                className="mt-1 text-[13px] font-medium truncate"
                style={{ color: 'var(--lu-text-secondary)' }}
                title={subtitleParts.join(' · ')}
              >
                {subtitleParts.join(' · ')}
              </div>
            </div>
          </div>

          {/* Right: SINGLE LIVE/STALE Pill + 3-dot Menu */}
          <div className="flex items-center gap-1 shrink-0 -mr-1.5" ref={menuRef}>
            <span
              className="inline-flex items-center gap-1 px-2.5 py-[5px] rounded-full text-[10px] font-bold uppercase tracking-[0.07em] leading-none"
              style={
                isStale
                  ? {
                      border: '1px solid var(--lu-stale)',
                      color: 'var(--lu-stale)',
                    }
                  : {
                      border: '1px solid var(--lu-selected)',
                      color: 'var(--lu-selected)',
                      background: 'var(--lu-selected-soft)',
                    }
              }
            >
              <Radio className="w-[11px] h-[11px]" strokeWidth={2.1} />
              <span>{isStale ? 'STALE' : 'LIVE'}</span>
            </span>

            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Flight options"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="h-[36px] w-[36px] rounded-full flex items-center justify-center transition-colors hover:bg-[var(--lu-hover-bg)] cursor-pointer"
                style={{ color: 'var(--lu-text-primary)' }}
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="lu-modal-surface absolute right-0 bottom-full mb-2 w-[200px] rounded-2xl p-1.5 z-20 flex flex-col gap-0.5"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onToggleFollow();
                      setMenuOpen(false);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl text-[13px] font-medium flex items-center gap-2.5 text-left transition-colors hover:bg-[var(--lu-hover-bg)] cursor-pointer"
                    style={{ color: 'var(--lu-text-primary)' }}
                  >
                    <Crosshair
                      className="w-4 h-4 shrink-0"
                      style={{ color: followSelected ? 'var(--lu-selected)' : 'var(--lu-text-secondary)' }}
                    />
                    <span>{followSelected ? 'Stop following' : 'Follow aircraft'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onFitTrack();
                      setMenuOpen(false);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl text-[13px] font-medium flex items-center gap-2.5 text-left transition-colors hover:bg-[var(--lu-hover-bg)] cursor-pointer"
                    style={{ color: 'var(--lu-text-primary)' }}
                  >
                    <Route className="w-4 h-4 shrink-0" style={{ color: 'var(--lu-text-secondary)' }} />
                    <span>Show entire track</span>
                  </button>
                  <div className="my-1 h-px" style={{ background: 'var(--lu-divider)' }} />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMinimized(true);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl text-[13px] font-medium flex items-center gap-2.5 text-left transition-colors hover:bg-[var(--lu-hover-bg)] cursor-pointer"
                    style={{ color: 'var(--lu-text-secondary)' }}
                  >
                    <ArrowDown className="w-4 h-4 shrink-0" />
                    <span>Minimize sheet</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onClose();
                    }}
                    className="w-full px-3 py-2.5 rounded-xl text-[13px] font-medium flex items-center gap-2.5 text-left transition-colors hover:bg-[var(--lu-hover-bg)] cursor-pointer"
                    style={{ color: 'var(--lu-text-primary)' }}
                  >
                    <X className="w-4 h-4 shrink-0" style={{ color: 'var(--lu-text-secondary)' }} />
                    <span>Close details</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Route Block */}
        <div className="mt-5 grid grid-cols-[minmax(60px,1fr)_2.4fr_minmax(60px,1fr)] items-start gap-2.5">
          <div className="min-w-0">
            <div
              className="text-[30px] font-extrabold leading-[1.05] tracking-[-0.025em] tabular-nums"
              style={{ color: 'var(--lu-text-primary)' }}
            >
              {flight.originIata || '—'}
            </div>
            <div
              className="mt-1 text-[12px] font-medium truncate"
              style={{ color: 'var(--lu-text-secondary)' }}
            >
              {origin?.city || (flight.originIata ? flight.originIata : 'Origin unknown')}
            </div>
          </div>

          <div className="pt-[12px] min-w-0 flex flex-col items-center">
            <div
              className="relative w-full h-[2px] rounded-full"
              style={{ background: 'var(--lu-divider)' }}
            >
              {routeProgress && (
                <>
                  <div
                    className="absolute inset-y-0 left-0 rounded-full"
                    style={{
                      width: `${routeProgress.pct}%`,
                      background: 'var(--lu-selected)',
                    }}
                  />
                  <div
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2"
                    style={{ left: `${routeProgress.pct}%`, color: 'var(--lu-selected)' }}
                    aria-hidden="true"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" className="rotate-90 block">
                      <path
                        d="M12 2.2c.75 0 1.35.9 1.45 2.4l.15 4.4 7.7 4.7c.4.25.55.65.45 1.05-.1.35-.45.55-.9.45L13.5 13l-.25 5 2.35 1.8c.25.2.35.55.2.85-.1.25-.4.35-.7.25L12 19.7l-3.1 1.2c-.3.1-.6 0-.7-.25-.15-.3-.05-.65.2-.85L10.75 18l-.25-5-7.35 2.2c-.45.1-.8-.1-.9-.45-.1-.4.05-.8.45-1.05l7.7-4.7.15-4.4c.1-1.5.7-2.4 1.45-2.4z"
                        fill="currentColor"
                      />
                    </svg>
                  </div>
                </>
              )}
            </div>
            <div
              className="mt-3 text-[12px] font-medium text-center truncate max-w-full tabular-nums"
              style={{ color: 'var(--lu-text-secondary)' }}
            >
              {routeProgress
                ? `${routeProgress.pct}% · ${formatDistance(routeProgress.toDestNm, settings.units)}${
                    routeProgress.etaMin !== null ? ` · ~${formatDuration(routeProgress.etaMin)}` : ''
                  }`
                : isEnriching
                  ? 'Checking route…'
                  : 'Live ADS-B track'}
            </div>
          </div>

          <div className="min-w-0 text-right">
            <div
              className="text-[30px] font-extrabold leading-[1.05] tracking-[-0.025em] tabular-nums"
              style={{ color: 'var(--lu-text-primary)' }}
            >
              {flight.destinationIata || '—'}
            </div>
            <div
              className="mt-1 text-[12px] font-medium truncate"
              style={{ color: 'var(--lu-text-secondary)' }}
            >
              {dest?.city || (flight.destinationIata ? flight.destinationIata : 'Destination unknown')}
            </div>
          </div>
        </div>

        {/* Hairline Divider */}
        <div className="mt-4 h-px w-full" style={{ background: 'var(--lu-divider)' }} />

        {/* 4-Column Telemetry Strip */}
        <div className="mt-3.5 grid grid-cols-[1.35fr_1fr_0.95fr_0.85fr]">
          {/* ALT */}
          <div
            className="pr-2 min-w-0"
            style={{ borderRight: '1px solid var(--lu-divider)' }}
          >
            <div
              className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-[0.07em]"
              style={{ color: 'var(--lu-text-secondary)' }}
            >
              {vrate.dir === 'up' ? (
                <ArrowUp className="w-[12px] h-[12px] shrink-0" strokeWidth={1.9} />
              ) : (
                <ArrowDown className="w-[12px] h-[12px] shrink-0" strokeWidth={1.9} />
              )}
              <span>ALT</span>
            </div>
            <div className="mt-1.5 flex items-baseline gap-0.5 min-w-0">
              <span
                className="text-[18px] min-[390px]:text-[20px] font-semibold leading-none tracking-[-0.02em] tabular-nums whitespace-nowrap"
                style={{ color: 'var(--lu-text-primary)' }}
              >
                {altValue}
              </span>
              {altValue !== 'GND' && altValue !== '—' && (
                <span
                  className="text-[12px] font-medium shrink-0"
                  style={{ color: 'var(--lu-text-secondary)' }}
                >
                  {altUnit}
                </span>
              )}
            </div>
            <div
              className="mt-1.5 text-[11px] font-medium truncate tabular-nums"
              style={{ color: vrate.color }}
            >
              {vrate.text}
            </div>
          </div>

          {/* SPD */}
          <div
            className="px-2 min-w-0"
            style={{ borderRight: '1px solid var(--lu-divider)' }}
          >
            <div
              className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-[0.07em]"
              style={{ color: 'var(--lu-text-secondary)' }}
            >
              <Gauge className="w-[12px] h-[12px] shrink-0" strokeWidth={1.9} />
              <span>SPD</span>
            </div>
            <div className="mt-1.5 flex items-baseline gap-0.5 min-w-0">
              <span
                className="text-[18px] min-[390px]:text-[20px] font-semibold leading-none tracking-[-0.02em] tabular-nums whitespace-nowrap"
                style={{ color: 'var(--lu-text-primary)' }}
              >
                {spdValue}
              </span>
              {spdValue !== '—' && (
                <span
                  className="text-[12px] font-medium shrink-0"
                  style={{ color: 'var(--lu-text-secondary)' }}
                >
                  {spdUnit}
                </span>
              )}
            </div>
            <div
              className="mt-1.5 text-[11px] font-normal truncate tabular-nums"
              style={{ color: 'var(--lu-text-secondary)' }}
            >
              {altSecondarySpeed}
            </div>
          </div>

          {/* HDG */}
          <div
            className="px-2 min-w-0"
            style={{ borderRight: '1px solid var(--lu-divider)' }}
          >
            <div
              className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-[0.07em]"
              style={{ color: 'var(--lu-text-secondary)' }}
            >
              <Navigation2 className="w-[12px] h-[12px] shrink-0" strokeWidth={1.9} />
              <span>HDG</span>
            </div>
            <div className="mt-1.5 flex items-center gap-0.5 min-w-0">
              <span
                className="text-[18px] min-[390px]:text-[20px] font-semibold leading-none tracking-[-0.02em] tabular-nums whitespace-nowrap"
                style={{ color: 'var(--lu-text-primary)' }}
              >
                {trackDegRounded !== null ? `${trackDegRounded}°` : '—'}
              </span>
              {trackDegRounded !== null && (
                <svg
                  width="11"
                  height="11"
                  viewBox="0 0 16 16"
                  className="shrink-0"
                  style={{ transform: `rotate(${trackDegRounded}deg)` }}
                  aria-hidden="true"
                >
                  <polygon points="8,1 13,14 8,11 3,14" fill="var(--lu-descent)" />
                </svg>
              )}
            </div>
            <div
              className="mt-1.5 text-[11px] font-normal truncate"
              style={{ color: 'var(--lu-text-secondary)' }}
            >
              {trackDegRounded !== null ? compassDirection(trackDegRounded) : '—'}
            </div>
          </div>

          {/* RNG */}
          <div className="pl-2 min-w-0">
            <div
              className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-[0.07em]"
              style={{ color: 'var(--lu-text-secondary)' }}
            >
              <Target className="w-[12px] h-[12px] shrink-0" strokeWidth={1.9} />
              <span>RNG</span>
            </div>
            <div className="mt-1.5 flex items-baseline gap-0.5 min-w-0">
              <span
                className="text-[18px] min-[390px]:text-[20px] font-semibold leading-none tracking-[-0.02em] tabular-nums whitespace-nowrap"
                style={{ color: 'var(--lu-text-primary)' }}
              >
                {rangeParts[0]}
              </span>
              {rangeParts[1] && (
                <span
                  className="text-[12px] font-medium shrink-0"
                  style={{ color: 'var(--lu-text-secondary)' }}
                >
                  {rangeParts[1]}
                </span>
              )}
            </div>
            <div
              className="mt-1.5 text-[11px] font-normal truncate tabular-nums"
              style={{ color: 'var(--lu-text-secondary)' }}
            >
              {bearingDegRounded}° {compassDirection(bearingDegRounded)}
            </div>
          </div>
        </div>

        {/* Technical Footer (NO duplicate LIVE status per Spec §6) */}
        <div
          className="mt-4 pt-3 flex items-center justify-between gap-2 text-[11px] font-medium tabular-nums"
          style={{
            borderTop: '1px solid var(--lu-divider)',
            color: 'var(--lu-text-muted)',
          }}
        >
          <span className="truncate">{footerItems.join('  ·  ')}</span>
          {isStale && (
            <span className="shrink-0">{Math.round(flight.seenSec)}s ago</span>
          )}
        </div>

        {flight.emergency && (
          <div
            className="mt-2.5 px-3 py-2 rounded-xl text-[12px] font-medium"
            style={{
              background: 'rgba(225, 29, 72, 0.14)',
              border: '1px solid rgba(225, 29, 72, 0.4)',
              color: '#fda4af',
            }}
          >
            Emergency squawk active: {flight.emergency}
          </div>
        )}
      </div>
    </section>
  );
}
