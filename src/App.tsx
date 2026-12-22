import { useEffect, useMemo, useRef, useState } from 'react';
import type { Airport, BoardEntry, Flight, UserSettings } from './types/flight';
import {
  applyThemeToDocument,
  getSystemTheme,
  resolveTheme,
  type ResolvedTheme,
} from './theme/tokens';
import { DEFAULT_AIRPORT, findNearestAirports } from './data/airports';
import { buildLiveAirportBoard, fetchAirLabsSchedule } from './services/airportBoard';
import { useFlightRadar } from './hooks/useFlightRadar';
import { usePwaInstall } from './hooks/usePwaInstall';
import { FlightMap } from './components/FlightMap';
import { SearchBar } from './components/SearchBar';
import { FlightSheet } from './components/FlightSheet';
import { FlightDetail } from './components/FlightDetail';
import { SettingsModal } from './components/SettingsModal';

const SETTINGS_STORAGE_KEY = 'lookup_settings_v1';

const DEFAULT_SETTINGS: UserSettings = {
  units: 'aviation',
  theme: 'dark',
  radiusNm: 50,
  airlabsApiKey: '',
};

function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    const theme =
      parsed.theme === 'dark' || parsed.theme === 'light' || parsed.theme === 'system'
        ? parsed.theme
        : parsed.mapStyle === 'light'
          ? 'light'
          : 'dark';
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      theme,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function App() {
  const [settings, setSettings] = useState<UserSettings>(loadSettings);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme);
  const [selectedHex, setSelectedHex] = useState<string | null>(null);
  const [followSelected, setFollowSelected] = useState(false);
  const [activeTab, setActiveTab] = useState<'nearby' | 'board'>('nearby');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chosenAirport, setChosenAirport] = useState<Airport | null>(null);
  const [centerTrigger, setCenterTrigger] = useState(0);
  const [fitTrackTrigger, setFitTrackTrigger] = useState(0);
  const hudViewportRef = useRef<HTMLDivElement | null>(null);
  const [airlabsBoard, setAirlabsBoard] = useState<{
    airportIata: string;
    arrivals: BoardEntry[];
    departures: BoardEntry[];
  } | null>(null);
  const [boardLoading, setBoardLoading] = useState(false);

  const resolvedTheme = resolveTheme(settings.theme, systemTheme);

  useEffect(() => {
    applyThemeToDocument(resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'light' : 'dark');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const {
    focusLocation,
    setFocusLocation,
    flights,
    error,
    lastUpdated,
    dataSource,
    isPaused,
    applySingleEnrichment,
    injectFlight,
  } = useFlightRadar(settings.radiusNm);

  const { canInstall, promptInstall } = usePwaInstall();

  const handleSettingsChange = (next: UserSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const nearbyAirports = useMemo(
    () => findNearestAirports(focusLocation.lat, focusLocation.lon, 6),
    [focusLocation.lat, focusLocation.lon]
  );

  useEffect(() => {
    setChosenAirport(focusLocation.airport ?? null);
  }, [focusLocation]);

  const activeAirport: Airport =
    chosenAirport ?? focusLocation.airport ?? nearbyAirports[0] ?? DEFAULT_AIRPORT;

  useEffect(() => {
    const apiKey = settings.airlabsApiKey.trim();
    if (!apiKey || activeTab !== 'board') {
      setAirlabsBoard(null);
      return;
    }

    let active = true;
    setBoardLoading(true);
    fetchAirLabsSchedule(activeAirport.iata, apiKey)
      .then((res) => {
        if (!active) return;
        if (res) {
          setAirlabsBoard({
            airportIata: activeAirport.iata,
            arrivals: res.arrivals,
            departures: res.departures,
          });
        } else {
          setAirlabsBoard(null);
        }
      })
      .finally(() => {
        if (active) setBoardLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeAirport.iata, settings.airlabsApiKey, activeTab]);

  const liveBoard = useMemo(
    () => buildLiveAirportBoard(activeAirport, flights),
    [activeAirport, flights]
  );

  const usingAirlabs =
    Boolean(settings.airlabsApiKey.trim()) &&
    airlabsBoard !== null &&
    airlabsBoard.airportIata === activeAirport.iata &&
    (airlabsBoard.arrivals.length > 0 || airlabsBoard.departures.length > 0);

  const effectiveBoard = usingAirlabs
    ? { arrivals: airlabsBoard.arrivals, departures: airlabsBoard.departures }
    : liveBoard;

  const selectedFlight = useMemo(
    () => (selectedHex ? flights.find((f) => f.hex === selectedHex) ?? null : null),
    [flights, selectedHex]
  );

  // Keep MapLibre compact attribution positioned neatly above bottom sheet on mobile
  const attribBottom = selectedFlight ? '316px' : '78px';

  const handleSelectAirport = (airport: Airport) => {
    setChosenAirport(airport);
    setActiveTab('board');
    setSelectedHex(null);
    setFollowSelected(false);
    setCenterTrigger((v) => v + 1);
  };

  const handleSelectFlight = (hex: string | null) => {
    setSelectedHex(hex);
    setFollowSelected(Boolean(hex));
  };

  const handleFitTrack = () => {
    setFollowSelected(false);
    setFitTrackTrigger((v) => v + 1);
  };

  // Keep HUD panels pinned inside the active visual viewport & block outer page pinch-zoom
  useEffect(() => {
    const syncHudViewport = () => {
      const el = hudViewportRef.current;
      if (!el) return;
      const vv = window.visualViewport;
      if (!vv) {
        el.style.width = '100%';
        el.style.height = '100dvh';
        el.style.transform = 'translate3d(0, 0, 0)';
        return;
      }
      const scale = vv.scale && vv.scale > 0 ? vv.scale : 1;
      el.style.width = `${Math.round(vv.width * scale)}px`;
      el.style.height = `${Math.round(vv.height * scale)}px`;
      el.style.transform = `translate3d(${vv.offsetLeft}px, ${vv.offsetTop}px, 0) scale(${1 / scale})`;
    };

    const preventGesture = (e: Event) => {
      e.preventDefault();
    };

    const preventNonMapPinch = (e: TouchEvent) => {
      if (e.touches.length <= 1) return;
      const inMap = e.target instanceof Element && Boolean(e.target.closest('.maplibregl-map'));
      if (!inMap) e.preventDefault();
    };

    syncHudViewport();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncHudViewport);
    vv?.addEventListener('scroll', syncHudViewport);
    window.addEventListener('resize', syncHudViewport);
    document.addEventListener('gesturestart', preventGesture, { passive: false });
    document.addEventListener('gesturechange', preventGesture, { passive: false });
    document.addEventListener('touchmove', preventNonMapPinch, { passive: false });

    return () => {
      vv?.removeEventListener('resize', syncHudViewport);
      vv?.removeEventListener('scroll', syncHudViewport);
      window.removeEventListener('resize', syncHudViewport);
      document.removeEventListener('gesturestart', preventGesture);
      document.removeEventListener('gesturechange', preventGesture);
      document.removeEventListener('touchmove', preventNonMapPinch);
    };
  }, []);

  return (
    <div
      className="relative h-dvh w-screen overflow-hidden"
      style={
        {
          background: 'var(--lu-bg)',
          '--lu-attrib-bottom': attribBottom,
        } as React.CSSProperties
      }
    >
      <FlightMap
        focusLocation={focusLocation}
        radiusNm={settings.radiusNm}
        theme={resolvedTheme}
        flights={flights}
        nearbyAirports={nearbyAirports}
        selectedHex={selectedHex}
        selectedAirportIata={activeTab === 'board' ? activeAirport.iata : null}
        activeAirport={activeTab === 'board' ? activeAirport : null}
        centerTrigger={centerTrigger}
        fitTrackTrigger={fitTrackTrigger}
        followSelected={followSelected}
        isPaused={isPaused}
        onSelectFlight={handleSelectFlight}
        onSelectAirport={handleSelectAirport}
        onSelectCity={(city) => {
          setFocusLocation({
            label: city.label,
            sublabel: `${city.lat.toFixed(3)}, ${city.lon.toFixed(3)}`,
            lat: city.lat,
            lon: city.lon,
            kind: 'city',
          });
          setSelectedHex(null);
          setFollowSelected(false);
          setCenterTrigger((v) => v + 1);
        }}
        onUserDrag={() => setFollowSelected(false)}
      />

      <div ref={hudViewportRef} className="lu-hud-viewport">
        <SearchBar
          focusLocation={focusLocation}
          flights={flights}
          canInstall={canInstall}
          onSelectLocation={(loc) => {
            setFocusLocation(loc);
            setSelectedHex(null);
            setFollowSelected(false);
            setCenterTrigger((v) => v + 1);
          }}
          onSelectFlight={(flight: Flight) => {
            injectFlight(flight);
            setFocusLocation({
              label: flight.flightNumber ?? flight.callsign,
              sublabel: flight.airline ?? flight.callsign,
              lat: flight.lat,
              lon: flight.lon,
              kind: 'city',
            });
            setSelectedHex(flight.hex);
            setFollowSelected(true);
            setCenterTrigger((v) => v + 1);
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onInstallPwa={() => {
            void promptInstall();
          }}
        />

        <FlightSheet
          focusLocation={focusLocation}
          flights={flights}
          nearbyAirports={nearbyAirports}
          activeAirport={activeAirport}
          board={effectiveBoard}
          boardMode={usingAirlabs ? 'airlabs' : 'adsb'}
          boardLoading={boardLoading}
          activeTab={activeTab}
          selectedHex={selectedHex}
          dataSource={dataSource}
          lastUpdated={lastUpdated}
          isPaused={isPaused}
          error={error}
          settings={settings}
          hiddenOnMobile={Boolean(selectedFlight)}
          onTabChange={setActiveTab}
          onSelectFlight={handleSelectFlight}
          onSelectAirport={handleSelectAirport}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        {selectedFlight && (
          <FlightDetail
            flight={selectedFlight}
            settings={settings}
            followSelected={followSelected}
            onToggleFollow={() => setFollowSelected((v) => !v)}
            onFitTrack={handleFitTrack}
            onClose={() => handleSelectFlight(null)}
            onEnriched={applySingleEnrichment}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            settings={settings}
            onChange={handleSettingsChange}
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </div>
    </div>
  );
}

export default App;
