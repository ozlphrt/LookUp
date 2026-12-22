import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  KeyRound,
  PanelLeftClose,
  PanelLeftOpen,
  PlaneLanding,
  PlaneTakeoff,
  Radio,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { Airport, BoardEntry, Flight, FlightSource, FocusLocation, UserSettings } from '../types/flight';
import {
  compassDirection,
  formatAltitude,
  formatDistance,
  formatSpeed,
} from '../utils/geo';

interface FlightSheetProps {
  focusLocation: FocusLocation;
  flights: Flight[];
  nearbyAirports: Array<Airport & { distanceNm: number }>;
  activeAirport: Airport;
  board: { arrivals: BoardEntry[]; departures: BoardEntry[] };
  boardMode: 'adsb' | 'airlabs';
  boardLoading: boolean;
  activeTab: 'nearby' | 'board';
  selectedHex: string | null;
  dataSource: FlightSource | null;
  lastUpdated: number | null;
  isPaused: boolean;
  error: string | null;
  settings: UserSettings;
  hiddenOnMobile?: boolean;
  onTabChange: (tab: 'nearby' | 'board') => void;
  onSelectFlight: (hex: string) => void;
  onSelectAirport: (airport: Airport) => void;
  onOpenSettings: () => void;
}

type SortKey = 'distance' | 'altitude' | 'speed';
type SheetSnap = 'collapsed' | 'half' | 'full';

export function FlightSheet({
  focusLocation,
  flights,
  nearbyAirports,
  activeAirport,
  board,
  boardMode,
  boardLoading,
  activeTab,
  selectedHex,
  dataSource,
  lastUpdated,
  isPaused,
  error,
  settings,
  hiddenOnMobile = false,
  onTabChange,
  onSelectFlight,
  onSelectAirport,
  onOpenSettings,
}: FlightSheetProps) {
  // Default collapsed on mobile so the map owns the viewport on first launch
  const [snap, setSnap] = useState<SheetSnap>('collapsed');
  const [isDesktopMinimized, setIsDesktopMinimized] = useState(true);
  const [filterText, setFilterText] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('distance');
  const [airborneOnly, setAirborneOnly] = useState(false);
  const [boardDir, setBoardDir] = useState<'arrivals' | 'departures'>('arrivals');

  const filteredFlights = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const qCompact = q.replace(/\s+/g, '');
    const list = flights.filter((f) => {
      if (airborneOnly && f.altitudeFt === 'ground') return false;
      if (!q) return true;
      const fn = (f.flightNumber ?? '').toLowerCase();
      return (
        f.callsign.toLowerCase().includes(q) ||
        fn.includes(q) ||
        fn.replace(/\s+/g, '').includes(qCompact) ||
        (f.airline ?? '').toLowerCase().includes(q) ||
        (f.aircraftType ?? '').toLowerCase().includes(q) ||
        (f.aircraftModel ?? '').toLowerCase().includes(q) ||
        (f.originIata ?? '').toLowerCase().includes(q) ||
        (f.destinationIata ?? '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'altitude') {
        const altA = typeof a.altitudeFt === 'number' ? a.altitudeFt : -1;
        const altB = typeof b.altitudeFt === 'number' ? b.altitudeFt : -1;
        return altB - altA;
      }
      if (sortBy === 'speed') {
        return (b.groundSpeedKt ?? -1) - (a.groundSpeedKt ?? -1);
      }
      return a.distanceNm - b.distanceNm;
    });
  }, [flights, filterText, sortBy, airborneOnly]);

  const toggleHandleSnap = () => {
    setSnap((prev) => (prev === 'collapsed' ? 'half' : 'collapsed'));
  };

  const expandSnap = () => {
    setSnap((prev) => (prev === 'collapsed' ? 'half' : 'full'));
  };

  const minimizeSnap = () => {
    setSnap('collapsed');
  };

  const snapHeightClass =
    snap === 'collapsed'
      ? 'h-auto'
      : snap === 'full'
        ? 'h-[76dvh]'
        : 'h-[45dvh]';

  const boardRows = boardDir === 'arrivals' ? board.arrivals : board.departures;
  const lastUpdatedLabel = lastUpdated
    ? new Date(lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '—';

  return (
    <aside
      data-hud="sheet"
      aria-label="Nearby flights and airport board"
      className={`fixed z-[500] pointer-events-auto max-w-full max-h-[calc(100%-76px)] lu-sheet-surface lu-sheet-surface-card lu-sheet-transition ${
        hiddenOnMobile ? 'hidden md:flex' : 'flex'
      } flex-col overflow-hidden
        bottom-0 left-0 right-0 rounded-t-[28px] md:rounded-[24px] ${snapHeightClass}
        md:top-[76px] md:left-4 md:right-auto ${
          isDesktopMinimized
            ? 'md:bottom-auto md:h-auto md:w-[320px]'
            : 'md:bottom-4 md:w-[376px] md:h-auto'
        }`}
    >
      {/* Mobile drag/tap handle */}
      <button
        type="button"
        onClick={toggleHandleSnap}
        className="md:hidden w-full flex flex-col items-center pt-2.5 pb-1 shrink-0 cursor-pointer"
        aria-label={snap === 'collapsed' ? 'Expand flight panel' : 'Collapse flight panel'}
      >
        <div
          className="w-[40px] h-[4px] rounded-full"
          style={{ background: 'var(--lu-handle)' }}
        />
      </button>

      {/* Panel header */}
      <div
        className={`px-4 pt-1 md:pt-3 pb-[max(12px,env(safe-area-inset-bottom))] md:pb-3 shrink-0 space-y-2.5 ${
          snap === 'collapsed' ? '' : 'pb-2.5'
        }`}
        style={
          snap !== 'collapsed' || !isDesktopMinimized
            ? { borderBottom: '1px solid var(--lu-divider)' }
            : undefined
        }
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              if (window.innerWidth >= 768) setIsDesktopMinimized((v) => !v);
              else toggleHandleSnap();
            }}
            className="min-w-0 flex-1 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <h1
                className="text-[16px] font-bold tracking-[-0.01em] truncate"
                style={{ color: 'var(--lu-text-primary)' }}
              >
                {focusLocation.label}
              </h1>
              <span
                className="px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums shrink-0"
                style={{
                  background: 'var(--lu-pill-bg)',
                  border: '1px solid var(--lu-border-subtle)',
                  color: 'var(--lu-text-secondary)',
                }}
              >
                {flights.length} live
              </span>
            </div>
            <div
              className="flex items-center gap-1.5 text-[11px] mt-0.5 truncate tabular-nums"
              style={{ color: 'var(--lu-text-muted)' }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{
                  background: error
                    ? '#e11d48'
                    : isPaused
                      ? 'var(--lu-descent)'
                      : 'var(--lu-live)',
                }}
              />
              <span className="truncate">
                {error
                  ? 'Feed unavailable'
                  : isPaused
                    ? 'Paused'
                    : dataSource
                      ? `${dataSource} · ${lastUpdatedLabel}`
                      : 'Connecting…'}
              </span>
            </div>
          </button>

          {/* Mobile expand & collapse buttons */}
          <div className="flex md:hidden items-center gap-1 shrink-0">
            {snap !== 'full' && (
              <button
                type="button"
                onClick={expandSnap}
                title="Expand panel"
                aria-label="Expand panel"
                className="h-[36px] w-[36px] rounded-full flex items-center justify-center transition-colors hover:bg-[var(--lu-hover-bg)] cursor-pointer"
                style={{ color: 'var(--lu-text-primary)' }}
              >
                <ChevronUp className="w-[18px] h-[18px]" />
              </button>
            )}
            {snap !== 'collapsed' && (
              <button
                type="button"
                onClick={minimizeSnap}
                title="Minimize panel"
                aria-label="Minimize panel"
                className="h-[36px] w-[36px] rounded-full flex items-center justify-center transition-colors hover:bg-[var(--lu-hover-bg)] cursor-pointer"
                style={{ color: 'var(--lu-text-primary)' }}
              >
                <ChevronDown className="w-[18px] h-[18px]" />
              </button>
            )}
          </div>

          {/* Desktop toggle */}
          <button
            type="button"
            onClick={() => setIsDesktopMinimized((v) => !v)}
            title={isDesktopMinimized ? 'Expand flight panel' : 'Minimize flight panel'}
            aria-label={isDesktopMinimized ? 'Expand flight panel' : 'Minimize flight panel'}
            className="hidden md:flex h-8 w-8 rounded-full items-center justify-center transition-colors hover:bg-[var(--lu-hover-bg)] cursor-pointer shrink-0"
            style={{ color: 'var(--lu-text-secondary)' }}
          >
            {isDesktopMinimized ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Tab switcher */}
        <div
          className={`grid-cols-2 p-0.5 rounded-xl ${
            snap === 'collapsed' ? 'hidden md:grid' : 'grid'
          } ${isDesktopMinimized ? 'md:hidden' : ''}`}
          style={{
            background: 'var(--lu-pill-bg)',
            border: '1px solid var(--lu-border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => {
              onTabChange('nearby');
              if (snap === 'collapsed') setSnap('half');
            }}
            className="py-1.5 rounded-[9px] text-[13px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
            style={
              activeTab === 'nearby'
                ? {
                    background: 'var(--lu-selected)',
                    color: '#FFFFFF',
                  }
                : { color: 'var(--lu-text-secondary)' }
            }
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Nearby ({flights.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onTabChange('board');
              if (snap === 'collapsed') setSnap('half');
            }}
            className="py-1.5 rounded-[9px] text-[13px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
            style={
              activeTab === 'board'
                ? {
                    background: 'var(--lu-selected)',
                    color: '#FFFFFF',
                  }
                : { color: 'var(--lu-text-secondary)' }
            }
          >
            <PlaneLanding className="w-3.5 h-3.5" />
            <span>Board</span>
          </button>
        </div>
      </div>

      {/* Collapsible body */}
      <div
        className={`flex-1 flex flex-col min-h-0 ${
          snap === 'collapsed' ? 'hidden md:flex' : 'flex'
        } ${isDesktopMinimized ? 'md:hidden' : ''}`}
      >
        {error && (
          <div
            className="mx-3 mt-2 px-3 py-2 rounded-xl text-[12px] shrink-0"
            style={{
              background: 'rgba(225, 29, 72, 0.12)',
              border: '1px solid rgba(225, 29, 72, 0.35)',
              color: 'var(--lu-text-primary)',
            }}
          >
            {error}. Retrying automatically.
          </div>
        )}

        {activeTab === 'nearby' ? (
          <div className="flex-1 flex flex-col min-h-0">
            <div
              className="px-3 py-2.5 space-y-2 shrink-0"
              style={{ borderBottom: '1px solid var(--lu-divider)' }}
            >
              <div className="relative">
                <Search
                  className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--lu-text-muted)' }}
                />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter flight, airline, type, route…"
                  className="w-full h-9 pl-9 pr-3 rounded-full text-[16px] sm:text-[13px] focus:outline-none placeholder:text-[var(--lu-text-muted)]"
                  style={{
                    background: 'var(--lu-pill-bg)',
                    border: '1px solid var(--lu-border-subtle)',
                    color: 'var(--lu-text-primary)',
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {(['distance', 'altitude', 'speed'] as SortKey[]).map((key) => {
                    const active = sortBy === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSortBy(key)}
                        className="px-2.5 py-1 rounded-full text-[12px] font-medium capitalize transition cursor-pointer"
                        style={
                          active
                            ? {
                                background: 'var(--lu-selected-soft)',
                                color: 'var(--lu-selected)',
                                border: '1px solid var(--lu-selected)',
                              }
                            : {
                                color: 'var(--lu-text-secondary)',
                                border: '1px solid transparent',
                              }
                        }
                      >
                        {key === 'distance' ? 'Closest' : key}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setAirborneOnly((v) => !v)}
                  className="px-2.5 py-1 rounded-full text-[12px] font-medium transition cursor-pointer"
                  style={
                    airborneOnly
                      ? {
                          background: 'var(--lu-selected-soft)',
                          color: 'var(--lu-selected)',
                          border: '1px solid var(--lu-selected)',
                        }
                      : {
                          color: 'var(--lu-text-secondary)',
                          border: '1px solid var(--lu-border-subtle)',
                        }
                  }
                >
                  Airborne
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scroll p-2.5 space-y-2 pb-[max(12px,env(safe-area-inset-bottom))]">
              {filteredFlights.length === 0 ? (
                <div
                  className="py-10 text-center text-[13px] px-4"
                  style={{ color: 'var(--lu-text-secondary)' }}
                >
                  No aircraft match this filter. Try widening Scan Radius in Settings.
                </div>
              ) : (
                filteredFlights.map((flight) => {
                  const isSelected = flight.hex === selectedHex;
                  const dotColor = isSelected
                    ? 'var(--lu-selected)'
                    : flight.altitudeFt === 'ground'
                      ? 'var(--lu-stale)'
                      : 'var(--lu-text-primary)';
                  return (
                    <button
                      key={flight.hex}
                      type="button"
                      onClick={() => onSelectFlight(flight.hex)}
                      className="w-full text-left p-3 rounded-2xl transition hover:bg-[var(--lu-hover-bg)] cursor-pointer"
                      style={{
                        background: isSelected ? 'var(--lu-selected-soft)' : 'var(--lu-pill-bg)',
                        border: isSelected
                          ? '1px solid var(--lu-selected)'
                          : '1px solid var(--lu-border-subtle)',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ background: dotColor }}
                            />
                            <span
                              className="text-[14px] font-bold tabular-nums"
                              style={{ color: 'var(--lu-text-primary)' }}
                            >
                              {flight.flightNumber ?? flight.callsign}
                            </span>
                            {flight.flightNumber && (
                              <span
                                className="text-[11px] tabular-nums"
                                style={{ color: 'var(--lu-text-muted)' }}
                              >
                                {flight.callsign}
                              </span>
                            )}
                            {flight.aircraftType && (
                              <span
                                className="px-1.5 py-0.5 rounded text-[10px] font-semibold tabular-nums"
                                style={{
                                  background: 'var(--lu-pill-bg)',
                                  color: 'var(--lu-text-secondary)',
                                }}
                              >
                                {flight.aircraftType}
                              </span>
                            )}
                          </div>
                          <div
                            className="text-[12px] truncate mt-0.5"
                            style={{ color: 'var(--lu-text-secondary)' }}
                          >
                            {flight.airline || flight.aircraftModel || flight.hex.toUpperCase()}
                          </div>
                        </div>

                        {flight.originIata && flight.destinationIata && (
                          <div
                            className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums shrink-0"
                            style={{
                              background: 'var(--lu-surface)',
                              border: '1px solid var(--lu-border-subtle)',
                              color: 'var(--lu-text-primary)',
                            }}
                          >
                            <span>{flight.originIata}</span>
                            <ArrowRight className="w-3 h-3 opacity-60" />
                            <span>{flight.destinationIata}</span>
                          </div>
                        )}
                      </div>

                      <div
                        className="mt-2 flex items-center justify-between text-[12px] tabular-nums"
                        style={{ color: 'var(--lu-text-secondary)' }}
                      >
                        <div className="flex items-center gap-1">
                          {flight.phase === 'climbing' && (
                            <TrendingUp className="w-3.5 h-3.5" style={{ color: 'var(--lu-ascent)' }} />
                          )}
                          {flight.phase === 'descending' && (
                            <TrendingDown className="w-3.5 h-3.5" style={{ color: 'var(--lu-descent)' }} />
                          )}
                          <span style={{ color: 'var(--lu-text-primary)' }}>
                            {formatAltitude(flight.altitudeFt, settings.units)}
                          </span>
                        </div>
                        <span>{formatSpeed(flight.groundSpeedKt, settings.units)}</span>
                        <span>
                          {formatDistance(flight.distanceNm, settings.units)}{' '}
                          {compassDirection(flight.bearingFromFocusDeg)}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0">
            <div
              className="px-3 py-2.5 space-y-2.5 shrink-0"
              style={{ borderBottom: '1px solid var(--lu-divider)' }}
            >
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 custom-scroll">
                {nearbyAirports.slice(0, 4).map((ap) => {
                  const active = ap.iata === activeAirport.iata;
                  return (
                    <button
                      key={ap.iata}
                      type="button"
                      onClick={() => onSelectAirport(ap)}
                      className="px-3 py-1 rounded-full text-[12px] font-semibold tabular-nums shrink-0 transition cursor-pointer"
                      style={
                        active
                          ? {
                              background: 'var(--lu-selected)',
                              color: '#FFFFFF',
                            }
                          : {
                              background: 'var(--lu-pill-bg)',
                              border: '1px solid var(--lu-border-subtle)',
                              color: 'var(--lu-text-secondary)',
                            }
                      }
                    >
                      {ap.iata}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="min-w-0">
                  <div
                    className="text-[14px] font-semibold truncate"
                    style={{ color: 'var(--lu-text-primary)' }}
                  >
                    {activeAirport.name}
                  </div>
                  <div className="text-[12px]" style={{ color: 'var(--lu-text-secondary)' }}>
                    {activeAirport.city} ·{' '}
                    <span className="tabular-nums">
                      {activeAirport.iata} / {activeAirport.icao}
                    </span>
                  </div>
                </div>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-[0.06em] shrink-0"
                  style={{
                    background:
                      boardMode === 'airlabs' ? 'rgba(38,196,111,0.16)' : 'var(--lu-pill-bg)',
                    color: boardMode === 'airlabs' ? 'var(--lu-live)' : 'var(--lu-text-secondary)',
                    border: '1px solid var(--lu-border-subtle)',
                  }}
                >
                  {boardMode === 'airlabs' ? 'Schedule' : 'ADS-B'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setBoardDir('arrivals')}
                  className="py-1.5 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  style={
                    boardDir === 'arrivals'
                      ? {
                          background: 'var(--lu-selected-soft)',
                          color: 'var(--lu-selected)',
                          border: '1px solid var(--lu-selected)',
                        }
                      : {
                          background: 'var(--lu-pill-bg)',
                          color: 'var(--lu-text-secondary)',
                          border: '1px solid var(--lu-border-subtle)',
                        }
                  }
                >
                  <PlaneLanding className="w-3.5 h-3.5" />
                  <span>Arrivals ({board.arrivals.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBoardDir('departures')}
                  className="py-1.5 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  style={
                    boardDir === 'departures'
                      ? {
                          background: 'var(--lu-selected-soft)',
                          color: 'var(--lu-selected)',
                          border: '1px solid var(--lu-selected)',
                        }
                      : {
                          background: 'var(--lu-pill-bg)',
                          color: 'var(--lu-text-secondary)',
                          border: '1px solid var(--lu-border-subtle)',
                        }
                  }
                >
                  <PlaneTakeoff className="w-3.5 h-3.5" />
                  <span>Departures ({board.departures.length})</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scroll p-2.5 space-y-2 pb-[max(12px,env(safe-area-inset-bottom))]">
              {boardLoading ? (
                <div
                  className="py-10 text-center text-[13px]"
                  style={{ color: 'var(--lu-text-secondary)' }}
                >
                  Loading timetable for {activeAirport.iata}…
                </div>
              ) : boardRows.length === 0 ? (
                <div
                  className="py-8 text-center text-[13px] px-4 space-y-2"
                  style={{ color: 'var(--lu-text-secondary)' }}
                >
                  <div>No live {boardDir} detected near {activeAirport.iata}.</div>
                  <div className="text-[12px]" style={{ color: 'var(--lu-text-muted)' }}>
                    Widen Scan Radius in Settings or add an optional AirLabs API key.
                  </div>
                </div>
              ) : (
                boardRows.map((entry) => {
                  const isClickable = entry.matchReason !== 'schedule';
                  return (
                    <button
                      key={`${entry.direction}-${entry.flight.hex}`}
                      type="button"
                      disabled={!isClickable}
                      onClick={() => isClickable && onSelectFlight(entry.flight.hex)}
                      className="w-full text-left p-3 rounded-2xl transition hover:bg-[var(--lu-hover-bg)] disabled:cursor-default cursor-pointer"
                      style={{
                        background: 'var(--lu-pill-bg)',
                        border: '1px solid var(--lu-border-subtle)',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="text-[14px] font-bold tabular-nums"
                              style={{ color: 'var(--lu-text-primary)' }}
                            >
                              {entry.flight.flightNumber ?? entry.flight.callsign}
                            </span>
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-[0.04em]"
                              style={{
                                background: 'var(--lu-selected-soft)',
                                color: 'var(--lu-selected)',
                              }}
                            >
                              {entry.status}
                            </span>
                          </div>
                          <div
                            className="text-[12px] truncate mt-1"
                            style={{ color: 'var(--lu-text-secondary)' }}
                          >
                            {boardDir === 'arrivals' ? 'From ' : 'To '}
                            <span
                              className="font-semibold tabular-nums"
                              style={{ color: 'var(--lu-text-primary)' }}
                            >
                              {entry.peerAirportIata || '—'}
                            </span>
                            {entry.peerAirportCity ? ` · ${entry.peerAirportCity}` : ''}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          {entry.scheduledTime ? (
                            <div
                              className="text-[13px] font-semibold tabular-nums"
                              style={{ color: 'var(--lu-text-primary)' }}
                            >
                              {entry.scheduledTime}
                            </div>
                          ) : entry.etaMinutes !== undefined && entry.etaMinutes !== null ? (
                            <div
                              className="text-[13px] font-semibold flex items-center gap-1 justify-end tabular-nums"
                              style={{ color: 'var(--lu-live)' }}
                            >
                              <Clock className="w-3.5 h-3.5" />
                              <span>{entry.etaMinutes === 0 ? 'NOW' : `~${entry.etaMinutes}m`}</span>
                            </div>
                          ) : (
                            <div
                              className="text-[13px] font-medium tabular-nums"
                              style={{ color: 'var(--lu-text-primary)' }}
                            >
                              {formatAltitude(entry.flight.altitudeFt, settings.units)}
                            </div>
                          )}
                          <div
                            className="text-[11px] mt-0.5 tabular-nums"
                            style={{ color: 'var(--lu-text-muted)' }}
                          >
                            {entry.terminal || entry.gate
                              ? `T${entry.terminal || '–'} · G${entry.gate || '–'}`
                              : entry.delayMin
                                ? `+${entry.delayMin}m delay`
                                : entry.matchReason === 'route'
                                  ? 'Route match'
                                  : formatSpeed(entry.flight.groundSpeedKt, settings.units)}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {boardMode === 'adsb' && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="px-3 py-2.5 text-[11px] font-medium flex items-center justify-center gap-1.5 transition hover:opacity-100 opacity-85 shrink-0 cursor-pointer"
                style={{
                  borderTop: '1px solid var(--lu-divider)',
                  color: 'var(--lu-text-secondary)',
                }}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Add optional AirLabs key for gates &amp; delays</span>
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
