import { useCallback, useEffect, useRef, useState } from 'react';
import type { Flight, FlightSource, FocusLocation, RadarRadiusNm } from '../types/flight';
import { DEFAULT_AIRPORT } from '../data/airports';
import { fetchLiveFlights } from '../services/flightApi';
import { applyEnrichmentToFlight, enrichFlightsBatch } from '../services/enrichmentApi';

const FOCUS_STORAGE_KEY = 'lookup_focus_location_v1';
const ADSB_POLL_INTERVAL_MS = 15_000;
const OPENSKY_POLL_INTERVAL_MS = 20_000;
const VISIBILITY_MIN_GAP_MS = 10_000;

function loadSavedFocus(): FocusLocation {
  try {
    const raw = localStorage.getItem(FOCUS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FocusLocation;
      if (typeof parsed.lat === 'number' && typeof parsed.lon === 'number' && parsed.label) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    label: DEFAULT_AIRPORT.city,
    sublabel: `${DEFAULT_AIRPORT.iata} · ${DEFAULT_AIRPORT.name}`,
    lat: DEFAULT_AIRPORT.lat,
    lon: DEFAULT_AIRPORT.lon,
    kind: 'airport',
    airport: DEFAULT_AIRPORT,
  };
}

export function useFlightRadar(radiusNm: RadarRadiusNm) {
  const [focusLocation, setFocusLocationState] = useState<FocusLocation>(loadSavedFocus);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [dataSource, setDataSource] = useState<FlightSource | null>(null);
  const [isPaused, setIsPaused] = useState<boolean>(false);

  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);
  const isPausedRef = useRef<boolean>(isPaused);
  const consecutiveErrorsRef = useRef<number>(0);
  const lastFetchStartRef = useRef<number>(0);
  const lastSourceRef = useRef<FlightSource | null>(null);
  const focusRef = useRef<FocusLocation>(focusLocation);
  const radiusRef = useRef<RadarRadiusNm>(radiusNm);
  focusRef.current = focusLocation;
  radiusRef.current = radiusNm;
  isPausedRef.current = isPaused;

  const clearScheduledPoll = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const setFocusLocation = useCallback((loc: FocusLocation) => {
    setFocusLocationState(loc);
    try {
      localStorage.setItem(FOCUS_STORAGE_KEY, JSON.stringify(loc));
    } catch {
      // ignore
    }
  }, []);

  const fetchNow = useCallback(async () => {
    clearScheduledPoll();
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const currentFocus = focusRef.current;
    const currentRadius = radiusRef.current;
    lastFetchStartRef.current = Date.now();

    let nextDelayMs = ADSB_POLL_INTERVAL_MS;
    setIsLoading(true);
    try {
      const result = await fetchLiveFlights(
        currentFocus.lat,
        currentFocus.lon,
        currentRadius,
        controller.signal
      );
      if (controller.signal.aborted) return;

      consecutiveErrorsRef.current = 0;
      lastSourceRef.current = result.source;
      nextDelayMs =
        result.source === 'opensky' ? OPENSKY_POLL_INTERVAL_MS : ADSB_POLL_INTERVAL_MS;

      const enriched = result.flights.map(applyEnrichmentToFlight);
      setFlights(enriched);
      setDataSource(result.source);
      setLastUpdated(result.fetchedAt);
      setError(null);

      // Background enrichment for closest 14 aircraft (routes + missing models)
      enrichFlightsBatch(enriched, 14)
        .then((patch) => {
          if (
            Object.keys(patch.routes).length > 0 ||
            Object.keys(patch.aircraft).length > 0
          ) {
            setFlights((prev) => prev.map(applyEnrichmentToFlight));
          }
        })
        .catch(() => {
          // non-fatal
        });
    } catch (err) {
      if (controller.signal.aborted) return;
      consecutiveErrorsRef.current += 1;
      const errIdx = Math.max(0, consecutiveErrorsRef.current - 1);
      nextDelayMs = Math.min(120_000, 30_000 * Math.pow(2, errIdx));
      const msg = err instanceof Error ? err.message : 'Unable to reach live flight feeds';
      setError(msg);
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
        if (!isPausedRef.current) {
          timerRef.current = window.setTimeout(() => {
            if (document.visibilityState === 'visible' && !isPausedRef.current) {
              void fetchNow();
            }
          }, nextDelayMs);
        }
      }
    }
  }, [clearScheduledPoll]);

  // Re-fetch immediately when focus location or radius changes
  useEffect(() => {
    void fetchNow();
    return () => {
      clearScheduledPoll();
      abortRef.current?.abort();
    };
  }, [focusLocation.lat, focusLocation.lon, radiusNm, fetchNow, clearScheduledPoll]);

  // Manage pause/resume and calm visibility re-fetching
  useEffect(() => {
    if (isPaused) {
      clearScheduledPoll();
      return;
    }

    const onVisibility = () => {
      if (document.visibilityState !== 'visible' || isPausedRef.current) return;
      const elapsed = Date.now() - lastFetchStartRef.current;
      if (elapsed >= VISIBILITY_MIN_GAP_MS) {
        void fetchNow();
      } else if (timerRef.current === null) {
        const waitMs =
          (lastSourceRef.current === 'opensky'
            ? OPENSKY_POLL_INTERVAL_MS
            : ADSB_POLL_INTERVAL_MS) - elapsed;
        timerRef.current = window.setTimeout(() => {
          if (document.visibilityState === 'visible' && !isPausedRef.current) {
            void fetchNow();
          }
        }, Math.max(1_000, waitMs));
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isPaused, fetchNow, clearScheduledPoll]);

  const applySingleEnrichment = useCallback(() => {
    setFlights((prev) => prev.map(applyEnrichmentToFlight));
  }, []);

  const injectFlight = useCallback((flight: Flight) => {
    setFlights((prev) => {
      const enriched = applyEnrichmentToFlight(flight);
      const exists = prev.some((f) => f.hex === enriched.hex);
      return exists
        ? prev.map((f) => (f.hex === enriched.hex ? { ...f, ...enriched } : f))
        : [enriched, ...prev];
    });
  }, []);

  const togglePause = useCallback(() => {
    setIsPaused((prev) => {
      const next = !prev;
      isPausedRef.current = next;
      if (next) {
        clearScheduledPoll();
      } else {
        void fetchNow();
      }
      return next;
    });
  }, [clearScheduledPoll, fetchNow]);

  return {
    focusLocation,
    setFocusLocation,
    flights,
    isLoading,
    error,
    lastUpdated,
    dataSource,
    isPaused,
    togglePause,
    refreshNow: fetchNow,
    applySingleEnrichment,
    injectFlight,
  };
}
