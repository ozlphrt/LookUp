import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Loader2,
  MapPin,
  Plane,
  Search,
  X,
} from 'lucide-react';
import type { Airport, Flight, FocusLocation } from '../types/flight';
import { searchAirports } from '../data/airports';
import { parseFlightSearchQuery } from '../data/airlines';
import { searchLiveFlightsByNumber } from '../services/flightApi';
import { getSavedAirlabsApiKey } from '../services/apiTransport';
import { searchCities, type GeocodeResult } from '../services/geocodeApi';
import { formatAltitude, formatSpeed } from '../utils/geo';

interface SearchBarProps {
  focusLocation: FocusLocation;
  flights: Flight[];
  canInstall: boolean;
  onSelectLocation: (loc: FocusLocation) => void;
  onSelectFlight: (flight: Flight) => void;
  onOpenSettings: () => void;
  onInstallPwa: () => void;
}

function LookUpLogoMark() {
  return (
    <svg
      width="44"
      height="44"
      viewBox="12 12 104 104"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M18 42V26a8 8 0 0 1 8-8h16"
        stroke="currentColor"
        strokeWidth="8.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M86 18h16a8 8 0 0 1 8 8v16"
        stroke="currentColor"
        strokeWidth="8.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M110 86v16a8 8 0 0 1-8 8H86"
        stroke="currentColor"
        strokeWidth="8.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M42 110H26a8 8 0 0 1-8-8V86"
        stroke="currentColor"
        strokeWidth="8.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g fill="currentColor">
        <rect x="48.5" y="50" width="7" height="12" rx="3.2" />
        <rect x="72.5" y="50" width="7" height="12" rx="3.2" />
        <path d="M64 26c3.3 0 5.6 5.2 5.8 14l.2 13 28.5 15c1.3.7 1.9 2 1.6 3.2-.3 1.1-1.4 1.8-2.7 1.4l-27.5-8.7-.7 17.6 11.2 7.5c.85.58 1.25 1.55.95 2.5-.32.9-1.25 1.3-2.3.95L64 87.5l-15.1 4.95c-1.05.35-1.98-.05-2.3-.95-.3-.95.1-1.92.95-2.5l11.2-7.5-.7-17.6-27.5 8.7c-1.3.4-2.4-.3-2.7-1.4-.3-1.2.3-2.5 1.6-3.2L58 53l.2-13C58.4 31.2 60.7 26 64 26z" />
      </g>
    </svg>
  );
}

function GpsReticleIcon() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="2" x2="5" y1="12" y2="12" />
      <line x1="19" x2="22" y1="12" y2="12" />
      <line x1="12" x2="12" y1="2" y2="5" />
      <line x1="12" x2="12" y1="19" y2="22" />
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

type ResultItem =
  | { kind: 'flight'; flight: Flight }
  | { kind: 'airport'; airport: Airport }
  | { kind: 'city'; city: GeocodeResult };

export function SearchBar({
  focusLocation,
  flights,
  canInstall,
  onSelectLocation,
  onSelectFlight,
  onOpenSettings,
  onInstallPwa,
}: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [cityResults, setCityResults] = useState<GeocodeResult[]>([]);
  const [isSearchingCities, setIsSearchingCities] = useState(false);
  const [remoteFlightResults, setRemoteFlightResults] = useState<Flight[]>([]);
  const [isSearchingFlights, setIsSearchingFlights] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const parsedFlight = useMemo(() => parseFlightSearchQuery(query), [query]);

  const localFlightMatches = useMemo(() => {
    const compact = query.trim().toLowerCase().replace(/[\s-]+/g, '');
    if (compact.length < 2) return [];
    const results: Flight[] = [];
    for (const f of flights) {
      const fn = (f.flightNumber ?? '').toLowerCase().replace(/[\s-]+/g, '');
      const cs = f.callsign.toLowerCase().replace(/[\s-]+/g, '');
      const reg = (f.registration ?? '').toLowerCase().replace(/[\s-]+/g, '');
      if (
        (fn && fn.includes(compact)) ||
        cs.includes(compact) ||
        (reg && reg.includes(compact))
      ) {
        results.push(f);
        if (results.length >= 6) break;
      }
    }
    return results;
  }, [flights, query]);

  const flightMatches = useMemo(() => {
    const seen = new Set<string>();
    const merged: Flight[] = [];
    for (const f of [...localFlightMatches, ...remoteFlightResults]) {
      if (seen.has(f.hex)) continue;
      seen.add(f.hex);
      merged.push(f);
      if (merged.length >= 6) break;
    }
    return merged;
  }, [localFlightMatches, remoteFlightResults]);

  const airportMatches: Airport[] =
    query.trim() && !parsedFlight ? searchAirports(query, 6) : [];

  const combinedItems: ResultItem[] = [
    ...flightMatches.map((flight): ResultItem => ({ kind: 'flight', flight })),
    ...airportMatches.map((airport): ResultItem => ({ kind: 'airport', airport })),
    ...cityResults.map((city): ResultItem => ({ kind: 'city', city })),
  ];

  useEffect(() => {
    setActiveIndex(-1);
  }, [query, cityResults.length, remoteFlightResults.length]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!parsedFlight) {
      setRemoteFlightResults([]);
      setIsSearchingFlights(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearchingFlights(true);
      try {
        const res = await searchLiveFlightsByNumber(
          q,
          focusLocation.lat,
          focusLocation.lon,
          controller.signal
        );
        if (!controller.signal.aborted) {
          setRemoteFlightResults(res.flights);
        }
      } catch {
        if (!controller.signal.aborted) {
          setRemoteFlightResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearchingFlights(false);
        }
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, parsedFlight, focusLocation.lat, focusLocation.lon]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2 || parsedFlight) {
      setCityResults([]);
      setIsSearchingCities(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearchingCities(true);
      try {
        const results = await searchCities(q, controller.signal);
        if (!controller.signal.aborted) {
          setCityResults(results);
        }
      } catch {
        if (!controller.signal.aborted) {
          setCityResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearchingCities(false);
        }
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, parsedFlight]);

  useEffect(() => {
    if (!geoError) return;
    const t = window.setTimeout(() => setGeoError(null), 4500);
    return () => window.clearTimeout(t);
  }, [geoError]);

  const handleSelectFlight = (flight: Flight) => {
    onSelectFlight(flight);
    setQuery('');
    setRemoteFlightResults([]);
    setIsOpen(false);
    inputRef.current?.blur();
  };

  const handleSelectAirport = (airport: Airport) => {
    onSelectLocation({
      label: airport.city,
      sublabel: `${airport.iata} · ${airport.name}`,
      lat: airport.lat,
      lon: airport.lon,
      kind: 'airport',
      airport,
    });
    setQuery('');
    setIsOpen(false);
    inputRef.current?.blur();
  };

  const handleSelectCity = (city: GeocodeResult) => {
    onSelectLocation({
      label: city.label,
      sublabel: city.sublabel,
      lat: city.lat,
      lon: city.lon,
      kind: 'city',
    });
    setQuery('');
    setIsOpen(false);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (!isOpen || combinedItems.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % combinedItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? combinedItems.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      const item = combinedItems[activeIndex];
      if (item.kind === 'flight') handleSelectFlight(item.flight);
      else if (item.kind === 'airport') handleSelectAirport(item.airport);
      else handleSelectCity(item.city);
    } else if (e.key === 'Enter' && combinedItems.length > 0) {
      e.preventDefault();
      const item = combinedItems[0];
      if (item.kind === 'flight') handleSelectFlight(item.flight);
      else if (item.kind === 'airport') handleSelectAirport(item.airport);
      else handleSelectCity(item.city);
    }
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported in this browser.');
      return;
    }
    setIsLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        onSelectLocation({
          label: 'My Location',
          sublabel: `${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)}`,
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          kind: 'gps',
        });
      },
      (err) => {
        setIsLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Location permission denied. Search a city or airport code instead.');
        } else {
          setGeoError('Could not determine location. Try searching a city or airport code.');
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  };

  const quickAirports = ['IST', 'LHR', 'JFK', 'DXB', 'HND'];

  return (
    <>
      <div
        aria-hidden="true"
        className="lu-top-scrim fixed top-0 left-0 right-0 h-[84px] z-[580] pointer-events-none"
      />
      <header
        ref={containerRef}
        data-hud="top"
        className="fixed top-0 left-0 right-0 md:right-auto md:w-[460px] z-[600] px-4 pt-[max(14px,env(safe-area-inset-top))] flex flex-col gap-2 pointer-events-none"
      >
      <div className="relative pointer-events-auto">
        <div className="flex items-center gap-2.5">
          {/* Tappable Logo opens Settings */}
          <button
            type="button"
            onClick={onOpenSettings}
            title="Settings"
            aria-label="LookUp settings"
            className="h-[48px] p-0 sm:pr-2.5 rounded-xl flex items-center gap-2.5 shrink-0 transition-all opacity-90 hover:opacity-100 hover:bg-[var(--lu-hover-bg)] cursor-pointer"
            style={{ color: 'var(--lu-text-secondary)' }}
          >
            <LookUpLogoMark />
            <span className="hidden sm:inline text-[20px] font-bold tracking-[-0.025em] leading-none">
              LookUp
            </span>
          </button>

          {/* Capsule Search Field */}
          <div className="lu-search-surface flex-1 min-w-0 h-[48px] rounded-[24px] flex items-center pl-4 pr-1.5 gap-2 transition-colors">
            <Search
              className="w-[19px] h-[19px] shrink-0 pointer-events-none"
              strokeWidth={1.8}
              style={{ color: 'var(--lu-text-secondary)' }}
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onFocus={() => setIsOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setIsOpen(true);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Search flight, city or airport"
              aria-label="Search flight, city or airport"
              aria-expanded={isOpen}
              aria-autocomplete="list"
              className="flex-1 min-w-0 bg-transparent text-[16px] sm:text-[15px] font-normal focus:outline-none placeholder:text-[var(--lu-text-secondary)]"
              style={{ color: 'var(--lu-text-primary)' }}
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setCityResults([]);
                  inputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="h-8 w-8 rounded-full flex items-center justify-center transition-colors hover:bg-[var(--lu-hover-bg)] shrink-0 cursor-pointer"
                style={{ color: 'var(--lu-text-secondary)' }}
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleLocateMe}
              disabled={isLocating}
              title="Use my GPS location"
              aria-label="Use my GPS location"
              className="h-[38px] w-[38px] rounded-full flex items-center justify-center transition-all opacity-85 hover:opacity-100 hover:bg-[var(--lu-hover-bg)] shrink-0 cursor-pointer disabled:opacity-50"
              style={{ color: 'var(--lu-text-primary)' }}
            >
              {isLocating ? (
                <Loader2 className="w-[18px] h-[18px] animate-spin" strokeWidth={1.85} />
              ) : (
                <GpsReticleIcon />
              )}
            </button>
          </div>
        </div>

        {/* Geolocation error toast */}
        {geoError && (
          <div
            className="lu-search-surface mt-2 rounded-2xl px-4 py-2.5 text-[13px] flex items-center justify-between gap-2"
            style={{ color: 'var(--lu-text-primary)' }}
            role="alert"
          >
            <span>{geoError}</span>
            <button
              type="button"
              onClick={() => setGeoError(null)}
              aria-label="Dismiss alert"
              className="shrink-0 opacity-75 hover:opacity-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Autocomplete dropdown */}
        {isOpen && (
          <div
            className="lu-control-surface mt-2 rounded-[20px] overflow-hidden max-h-[55vh] overflow-y-auto custom-scroll"
            role="listbox"
          >
            {!query.trim() ? (
              <div className="p-3.5 space-y-2.5">
                <div
                  className="text-[11px] uppercase tracking-[0.08em] font-medium px-1"
                  style={{ color: 'var(--lu-text-muted)' }}
                >
                  Quick hubs ·{' '}
                  <span style={{ color: 'var(--lu-text-primary)' }}>{focusLocation.label}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {quickAirports.map((code) => {
                    const ap = searchAirports(code, 1)[0];
                    if (!ap) return null;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => handleSelectAirport(ap)}
                        className="px-3 py-1.5 rounded-full text-[13px] flex items-center gap-1.5 transition-colors hover:bg-[var(--lu-hover-bg)] cursor-pointer"
                        style={{
                          background: 'var(--lu-pill-bg)',
                          border: '1px solid var(--lu-border-subtle)',
                          color: 'var(--lu-text-primary)',
                        }}
                      >
                        <Plane className="w-3.5 h-3.5" style={{ color: 'var(--lu-text-muted)' }} />
                        <span className="font-bold tabular-nums">{ap.iata}</span>
                        <span style={{ color: 'var(--lu-text-secondary)' }}>{ap.city}</span>
                      </button>
                    );
                  })}
                </div>
                {canInstall && (
                  <button
                    type="button"
                    onClick={onInstallPwa}
                    className="w-full mt-1 py-2.5 rounded-xl text-[13px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      background: 'var(--lu-selected-soft)',
                      border: '1px solid var(--lu-selected)',
                      color: 'var(--lu-text-primary)',
                    }}
                  >
                    <Download className="w-4 h-4" />
                    Install LookUp as an app
                  </button>
                )}
              </div>
            ) : (
              <div>
                {(flightMatches.length > 0 || isSearchingFlights || parsedFlight !== null) && (
                  <div className="p-1.5">
                    <div
                      className="px-3 py-1.5 text-[10px] uppercase tracking-[0.08em] font-semibold flex items-center gap-1.5"
                      style={{ color: 'var(--lu-text-muted)' }}
                    >
                      <span>Live Flights</span>
                      {isSearchingFlights && (
                        <Loader2
                          className="w-3 h-3 animate-spin"
                          style={{ color: 'var(--lu-selected)' }}
                        />
                      )}
                    </div>
                    {flightMatches.map((flight, idx) => {
                      const active = activeIndex === idx;
                      const displayId = flight.flightNumber ?? flight.callsign;
                      const hasRoute = Boolean(flight.originIata && flight.destinationIata);
                      const metaParts = [
                        flight.airline,
                        flight.aircraftType,
                        flight.registration,
                        hasRoute ? `${flight.originIata} → ${flight.destinationIata}` : undefined,
                      ].filter(Boolean);
                      const statusLine =
                        flight.altitudeFt === 'ground'
                          ? 'On ground'
                          : `${formatAltitude(flight.altitudeFt, 'aviation')} · ${formatSpeed(
                              flight.groundSpeedKt,
                              'aviation'
                            )}`;
                      return (
                        <button
                          key={flight.hex}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => handleSelectFlight(flight)}
                          className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left transition-colors hover:bg-[var(--lu-hover-bg)] cursor-pointer"
                          style={active ? { background: 'var(--lu-selected-soft)' } : undefined}
                        >
                          <div
                            className="min-w-[60px] h-9 px-2 rounded-lg flex items-center justify-center text-[13px] font-bold tabular-nums shrink-0"
                            style={{
                              background: 'var(--lu-selected-soft)',
                              color: 'var(--lu-selected)',
                            }}
                          >
                            {displayId}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div
                              className="text-[14px] font-medium truncate"
                              style={{ color: 'var(--lu-text-primary)' }}
                            >
                              {metaParts.length > 0 ? metaParts.join(' · ') : flight.callsign}
                            </div>
                            <div
                              className="text-[12px] truncate tabular-nums"
                              style={{ color: 'var(--lu-text-secondary)' }}
                            >
                              {flight.flightNumber && flight.flightNumber !== flight.callsign
                                ? `${flight.callsign} · `
                                : ''}
                              {statusLine}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                    {parsedFlight && flightMatches.length === 0 && !isSearchingFlights && (
                      <div
                        className="px-3 py-2.5 text-[12px] leading-relaxed"
                        style={{ color: 'var(--lu-text-secondary)' }}
                      >
                        No live airborne flight found for{' '}
                        <span className="font-semibold" style={{ color: 'var(--lu-text-primary)' }}>
                          {parsedFlight.displayFlightNumber ?? parsedFlight.raw}
                        </span>
                        .
                        {!getSavedAirlabsApiKey() && (
                          <span style={{ color: 'var(--lu-text-muted)' }}>
                            {' '}
                            European flights using alphanumeric ATC callsigns require an optional AirLabs key in Settings.
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {airportMatches.length > 0 && (
                  <div
                    className="p-1.5"
                    style={
                      flightMatches.length > 0 || isSearchingFlights || parsedFlight !== null
                        ? { borderTop: '1px solid var(--lu-divider)' }
                        : undefined
                    }
                  >
                    <div
                      className="px-3 py-1.5 text-[10px] uppercase tracking-[0.08em] font-semibold"
                      style={{ color: 'var(--lu-text-muted)' }}
                    >
                      Airports
                    </div>
                    {airportMatches.map((airport, i) => {
                      const flatIdx = flightMatches.length + i;
                      const active = activeIndex === flatIdx;
                      return (
                        <button
                          key={airport.iata}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => handleSelectAirport(airport)}
                          className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left transition-colors hover:bg-[var(--lu-hover-bg)] cursor-pointer"
                          style={active ? { background: 'var(--lu-selected-soft)' } : undefined}
                        >
                          <div
                            className="w-11 h-9 rounded-lg flex items-center justify-center text-[13px] font-bold tabular-nums shrink-0"
                            style={{
                              background: 'var(--lu-selected-soft)',
                              color: 'var(--lu-selected)',
                            }}
                          >
                            {airport.iata}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div
                              className="text-[14px] font-medium truncate"
                              style={{ color: 'var(--lu-text-primary)' }}
                            >
                              {airport.name}
                            </div>
                            <div
                              className="text-[12px] truncate"
                              style={{ color: 'var(--lu-text-secondary)' }}
                            >
                              {airport.city}, {airport.country} ·{' '}
                              <span className="tabular-nums">{airport.icao}</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {(cityResults.length > 0 || isSearchingCities) && (
                  <div
                    className="p-1.5"
                    style={
                      airportMatches.length > 0
                        ? { borderTop: '1px solid var(--lu-divider)' }
                        : undefined
                    }
                  >
                    <div
                      className="px-3 py-1.5 text-[10px] uppercase tracking-[0.08em] font-semibold flex items-center gap-1.5"
                      style={{ color: 'var(--lu-text-muted)' }}
                    >
                      <span>Cities &amp; Places</span>
                      {isSearchingCities && (
                        <Loader2
                          className="w-3 h-3 animate-spin"
                          style={{ color: 'var(--lu-selected)' }}
                        />
                      )}
                    </div>
                    {cityResults.map((city, idx) => {
                      const flatIdx = flightMatches.length + airportMatches.length + idx;
                      const active = activeIndex === flatIdx;
                      return (
                        <button
                          key={`${city.lat}-${city.lon}-${idx}`}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => handleSelectCity(city)}
                          className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left transition-colors hover:bg-[var(--lu-hover-bg)] cursor-pointer"
                          style={active ? { background: 'var(--lu-selected-soft)' } : undefined}
                        >
                          <div
                            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                            style={{
                              background: 'var(--lu-pill-bg)',
                              color: 'var(--lu-text-secondary)',
                            }}
                          >
                            <MapPin className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div
                              className="text-[14px] font-medium truncate"
                              style={{ color: 'var(--lu-text-primary)' }}
                            >
                              {city.label}
                            </div>
                            <div
                              className="text-[12px] truncate"
                              style={{ color: 'var(--lu-text-secondary)' }}
                            >
                              {city.sublabel}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {flightMatches.length === 0 &&
                  !isSearchingFlights &&
                  !parsedFlight &&
                  airportMatches.length === 0 &&
                  cityResults.length === 0 &&
                  !isSearchingCities && (
                  <div
                    className="p-4 text-center text-[13px]"
                    style={{ color: 'var(--lu-text-secondary)' }}
                  >
                    No flights, airports, or cities found for “{query}”.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </header>
    </>
  );
}
