import { describe, expect, it } from 'vitest';
import {
  angleDiffDeg,
  bearingDeg,
  compassDirection,
  computeAvailableViewportCenter,
  createGeodesicCircleCoords,
  createMotionState,
  easeInOutCubic,
  haversineNm,
  lerpHeadingDeg,
  projectPosition,
  reconcileMotionState,
  shortestAngleDeltaDeg,
  stepMotionState,
} from '../geo';
import { DESIGN_TOKENS, resolveTheme } from '../../theme/tokens';
import { AIRPORT_BY_IATA, findNearestAirports, searchAirports } from '../../data/airports';
import { formatFlightNumberFromCallsign, parseFlightSearchQuery } from '../../data/airlines';
import {
  computeRetryCooldownMs,
  normalizeAdsbResponse,
  normalizeOpenSkyResponse,
} from '../../services/flightApi';
import { buildLiveAirportBoard } from '../../services/airportBoard';
import { formatIataFlightNumber } from '../../services/enrichmentApi';
import {
  extractCurrentLegFromAdsbTrace,
  extractLegFromOpenSkyTrack,
  splitAntimeridianSegments,
} from '../../services/trackApi';

describe('geo utilities', () => {
  it('computes haversine distance accurately between IST and SAW', () => {
    const ist = AIRPORT_BY_IATA.get('IST')!;
    const saw = AIRPORT_BY_IATA.get('SAW')!;
    const d = haversineNm(ist.lat, ist.lon, saw.lat, saw.lon);
    expect(d).toBeGreaterThan(30);
    expect(d).toBeLessThan(40);
  });

  it('computes bearings and compass directions', () => {
    expect(compassDirection(0)).toBe('N');
    expect(compassDirection(45)).toBe('NE');
    expect(compassDirection(90)).toBe('E');
    expect(compassDirection(225)).toBe('SW');
    expect(Math.round(bearingDeg(41, 28, 42, 28))).toBe(0);
    expect(angleDiffDeg(350, 10)).toBeCloseTo(20, 5);
  });

  it('projects aircraft position forward along track', () => {
    const startLat = 41.0;
    const startLon = 29.0;
    const next = projectPosition(startLat, startLon, 0, 360, 10);
    expect(next.lat - startLat).toBeCloseTo(1 / 60, 4);
    expect(next.lon).toBeCloseTo(startLon, 4);
  });

  it('interpolates headings along the shortest arc across 360/0', () => {
    expect(shortestAngleDeltaDeg(350, 10)).toBeCloseTo(20, 5);
    expect(shortestAngleDeltaDeg(10, 350)).toBeCloseTo(-20, 5);
    expect(lerpHeadingDeg(350, 10, 0.5)).toBeCloseTo(0, 5);
    expect(lerpHeadingDeg(10, 350, 0.25)).toBeCloseTo(5, 5);
  });

  it('blends poll offsets smoothly with zero jump and converges over time', () => {
    const t0 = 1_000_000;
    const s0 = createMotionState(
      {
        lat: 41.0,
        lon: 29.0,
        trackDeg: 90,
        groundSpeedKt: 360,
        altitudeFt: 30000,
        updatedAt: t0,
        seenSec: 0,
      },
      t0
    );
    const s1 = stepMotionState(s0, t0 + 2000, 0.1);
    const prevLat = s1.renderLat;
    const prevLon = s1.renderLon;

    const reconciled = reconcileMotionState(
      s1,
      {
        lat: 41.0033,
        lon: 29.004,
        trackDeg: 100,
        groundSpeedKt: 360,
        altitudeFt: 30000,
        updatedAt: t0 + 2000,
        seenSec: 0,
      },
      t0 + 2000
    );
    expect(reconciled.renderLat).toBeCloseTo(prevLat, 7);
    expect(reconciled.renderLon).toBeCloseTo(prevLon, 7);
    expect(Math.abs(reconciled.errLat)).toBeGreaterThan(0.001);

    let cur = reconciled;
    for (let i = 1; i <= 20; i++) {
      cur = stepMotionState(cur, t0 + 2000 + i * 200, 0.2);
    }
    expect(Math.abs(cur.errLat)).toBeLessThan(Math.abs(reconciled.errLat) * 0.05);
    expect(Math.abs(cur.errLon)).toBeLessThan(Math.abs(reconciled.errLon) * 0.05);
    expect(cur.renderTrack).toBeGreaterThan(99);
  });

  it('computes available viewport center excluding HUD overlays', () => {
    const desktopMap = { left: 0, top: 0, right: 1400, bottom: 900, width: 1400, height: 900 };
    const topBar = { left: 12, top: 12, right: 552, bottom: 64, width: 540, height: 52 };
    const leftSheet = { left: 12, top: 80, right: 422, bottom: 884, width: 410, height: 804 };
    const rightDetail = { left: 988, top: 80, right: 1384, bottom: 300, width: 396, height: 220 };

    const deskCenter = computeAvailableViewportCenter(desktopMap, {
      top: topBar,
      sheet: leftSheet,
      detail: rightDetail,
      isDesktop: true,
    });
    expect(deskCenter.x).toBeCloseTo((422 + 12 + (988 - 12)) / 2, 2);
    expect(deskCenter.y).toBeCloseTo((64 + 8 + 900) / 2, 2);

    const minSheet = { left: 12, top: 80, right: 342, bottom: 148, width: 330, height: 68 };
    const deskMinCenter = computeAvailableViewportCenter(desktopMap, {
      top: topBar,
      sheet: minSheet,
      detail: rightDetail,
      isDesktop: true,
    });
    expect(deskMinCenter.x).toBeCloseTo((0 + (988 - 12)) / 2, 2);

    const mobileMap = { left: 0, top: 0, right: 400, bottom: 840, width: 400, height: 840 };
    const mobileTop = { left: 12, top: 12, right: 388, bottom: 64, width: 376, height: 52 };
    const mobileDetail = { left: 12, top: 600, right: 388, bottom: 828, width: 376, height: 228 };
    const mobCenter = computeAvailableViewportCenter(mobileMap, {
      top: mobileTop,
      sheet: null,
      detail: mobileDetail,
      isDesktop: false,
    });
    expect(mobCenter.x).toBeCloseTo(200, 2);
    expect(mobCenter.y).toBeCloseTo((64 + 8 + (600 - 12)) / 2, 2);
  });

  it('computes cubic ease-in-out curve smoothly', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 5);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.1)).toBeLessThan(0.02);
    expect(easeInOutCubic(0.9)).toBeGreaterThan(0.98);
    expect(easeInOutCubic(-0.5)).toBe(0);
    expect(easeInOutCubic(1.5)).toBe(1);
  });

  it('generates accurate closed geodesic range ring coordinates', () => {
    const ist = AIRPORT_BY_IATA.get('IST')!;
    const ring = createGeodesicCircleCoords(ist.lat, ist.lon, 50, 72);
    expect(ring).toHaveLength(73);
    expect(ring[0][0]).toBeCloseTo(ring[72][0], 5);
    expect(ring[0][1]).toBeCloseTo(ring[72][1], 5);
    for (const [lon, lat] of ring) {
      expect(haversineNm(ist.lat, ist.lon, lat, lon)).toBeCloseTo(50, 1);
    }
  });
});

describe('theme tokens', () => {
  it('resolves explicit and system theme preferences', () => {
    expect(resolveTheme('dark', 'light')).toBe('dark');
    expect(resolveTheme('light', 'dark')).toBe('light');
    expect(resolveTheme('system', 'light')).toBe('light');
    expect(resolveTheme('system', 'dark')).toBe('dark');
    expect(DESIGN_TOKENS.themes.dark.mapWater).toBe('#071425');
    expect(DESIGN_TOKENS.themes.light.mapWater).toBe('#7492B2');
  });
});

describe('airports directory', () => {
  it('prioritizes exact IATA and ICAO matches', () => {
    expect(searchAirports('IST')[0]?.iata).toBe('IST');
    expect(searchAirports('LTFM')[0]?.iata).toBe('IST');
    expect(searchAirports('istanbul').map((a) => a.iata)).toContain('SAW');
    expect(searchAirports('Tokyo').length).toBeGreaterThanOrEqual(2);
  });

  it('finds nearest airports sorted by distance', () => {
    const nearest = findNearestAirports(41.27, 28.75, 3);
    expect(nearest[0].iata).toBe('IST');
    expect(nearest[0].distanceNm).toBeLessThan(1);
    expect(nearest[1].distanceNm).toBeGreaterThan(nearest[0].distanceNm);
  });
});

describe('flight normalization', () => {
  it('normalizes adsb.lol payloads', () => {
    const flights = normalizeAdsbResponse(
      {
        ac: [
          {
            hex: '4ba901',
            flight: 'THY1  ',
            r: 'TC-JJA',
            t: 'B77W',
            alt_baro: 32000,
            gs: 480,
            track: 295,
            baro_rate: 1200,
            lat: 41.3,
            lon: 28.6,
            seen_pos: 0.4,
          },
          { hex: 'no-pos' },
        ],
      },
      41.2753,
      28.7519,
      1000
    );
    expect(flights).toHaveLength(1);
    expect(flights[0].callsign).toBe('THY1');
    expect(flights[0].flightNumber).toBe('TK 1');
    expect(flights[0].airline).toBe('Turkish Airlines');
    expect(flights[0].aircraftModel).toBe('Boeing 777-300ER');
    expect(flights[0].phase).toBe('climbing');
  });

  it('normalizes OpenSky state vectors', () => {
    const flights = normalizeOpenSkyResponse(
      {
        time: 2000,
        states: [
          ['4bc896', 'PGT44UM ', 'Turkey', 1995, 1998, 28.67, 41.31, 3048, false, 100, 90, -5, null, 3100, '5664'],
        ],
      },
      41.2753,
      28.7519,
      2000000
    );
    expect(flights).toHaveLength(1);
    expect(flights[0].airline).toBe('Pegasus Airlines');
    expect(flights[0].altitudeFt).toBeCloseTo(10000, -1);
    expect(flights[0].groundSpeedKt).toBeCloseTo(194.4, 0);
    expect(flights[0].phase).toBe('descending');
  });

  it('converts numeric ICAO callsigns to IATA boarding-pass flight numbers', () => {
    expect(formatFlightNumberFromCallsign('UAE213')).toBe('EK 213');
    expect(formatFlightNumberFromCallsign('UAL187')).toBe('UA 187');
    expect(formatFlightNumberFromCallsign('THY001')).toBe('TK 1');
    expect(formatFlightNumberFromCallsign('PGT44UM')).toBeUndefined();
    expect(formatFlightNumberFromCallsign('N24979')).toBeUndefined();
  });

  it('parses boarding-pass flight numbers and ATC callsigns for global search', () => {
    const ke = parseFlightSearchQuery('KE 82');
    expect(ke?.displayFlightNumber).toBe('KE 82');
    expect(ke?.flightIataCompact).toBe('KE82');
    expect(ke?.callsignCandidates).toContain('KAL82');
    expect(ke?.callsignCandidates).toContain('KAL082');

    const tk = parseFlightSearchQuery('tk1');
    expect(tk?.displayFlightNumber).toBe('TK 1');
    expect(tk?.callsignCandidates).toContain('THY1');
    expect(tk?.callsignCandidates).toContain('THY001');

    const lh = parseFlightSearchQuery('LH 400');
    expect(lh?.airlineName).toBe('Lufthansa');
    expect(lh?.callsignCandidates[0]).toBe('DLH400');
    expect(lh?.callsignCandidates).toContain('GEC400');

    const u2 = parseFlightSearchQuery('U2 834');
    expect(u2?.displayFlightNumber).toBe('U2 834');
    expect(u2?.callsignCandidates).toContain('EZY834');

    const atc = parseFlightSearchQuery('THY41V');
    expect(atc?.displayFlightNumber).toBeUndefined();
    expect(atc?.callsignCandidates).toEqual(['THY41V']);

    expect(parseFlightSearchQuery('Istanbul')).toBeNull();
    expect(parseFlightSearchQuery('JFK')).toBeNull();
  });

  it('formats AirLabs IATA flight numbers cleanly', () => {
    expect(formatIataFlightNumber('TK1665')).toBe('TK 1665');
    expect(formatIataFlightNumber('U2812')).toBe('U2 812');
    expect(formatIataFlightNumber('tk0001')).toBe('TK 1');
    expect(formatIataFlightNumber('')).toBeUndefined();
    expect(formatIataFlightNumber('INVALID')).toBeUndefined();
  });

  it('computes 429 cooldown with exponential backoff, cap, and Retry-After support', () => {
    expect(computeRetryCooldownMs(null, 1, 90_000, 300_000)).toBe(90_000);
    expect(computeRetryCooldownMs(null, 2, 90_000, 300_000)).toBe(180_000);
    expect(computeRetryCooldownMs(null, 3, 90_000, 300_000)).toBe(300_000);
    expect(computeRetryCooldownMs('45', 1, 90_000, 300_000)).toBe(45_000);
    expect(computeRetryCooldownMs('5', 1, 90_000, 300_000)).toBe(15_000);
    expect(computeRetryCooldownMs('999', 1, 90_000, 300_000)).toBe(300_000);
  });
});

describe('airport board builder', () => {
  it('separates route-matched and trajectory-inferred arrivals & departures', () => {
    const ist = AIRPORT_BY_IATA.get('IST')!;
    const board = buildLiveAirportBoard(ist, [
      {
        hex: 'aaa111',
        callsign: 'THY10',
        lat: 41.2,
        lon: 28.5,
        altitudeFt: 4500,
        groundSpeedKt: 200,
        trackDeg: 60,
        verticalRateFpm: -900,
        seenSec: 0,
        distanceNm: 12,
        bearingFromFocusDeg: 240,
        phase: 'descending',
        originIata: 'LHR',
        destinationIata: 'IST',
        source: 'adsb.lol',
        updatedAt: Date.now(),
      },
      {
        hex: 'bbb222',
        callsign: 'THY20',
        lat: 41.32,
        lon: 28.78,
        altitudeFt: 3000,
        groundSpeedKt: 210,
        trackDeg: 350,
        verticalRateFpm: 1800,
        seenSec: 0,
        distanceNm: 3,
        bearingFromFocusDeg: 30,
        phase: 'climbing',
        source: 'adsb.lol',
        updatedAt: Date.now(),
      },
      {
        hex: 'ccc333',
        callsign: 'DAH3024',
        lat: 41.1,
        lon: 28.75,
        altitudeFt: 2500,
        groundSpeedKt: 160,
        trackDeg: 0,
        verticalRateFpm: -700,
        seenSec: 0,
        distanceNm: 10,
        bearingFromFocusDeg: 180,
        phase: 'descending',
        source: 'adsb.lol',
        updatedAt: Date.now(),
      },
    ]);

    expect(board.arrivals.map((e) => e.flight.callsign)).toContain('THY10');
    expect(board.arrivals.map((e) => e.flight.callsign)).toContain('DAH3024');
    expect(board.departures.map((e) => e.flight.callsign)).toContain('THY20');
    const thy10 = board.arrivals.find((e) => e.flight.callsign === 'THY10')!;
    expect(thy10.matchReason).toBe('route');
    expect(thy10.peerAirportIata).toBe('LHR');
    expect(thy10.etaMinutes).toBeGreaterThan(0);
  });
});

describe('aircraft track extraction', () => {
  it('trims previous leg by callsign change and ground takeoff boundary', () => {
    const leg = extractCurrentLegFromAdsbTrace(
      {
        timestamp: 1000,
        trace: [
          [0, 40.0, 28.0, 5000, 250, 90, 0, 0, { flight: 'OLD100 ' }],
          [60, 40.1, 28.1, 'ground', 10, 90, 0, 0, { flight: 'OLD100 ' }],
          [120, 40.2, 28.2, 'ground', 20, 90, 2, 0, { flight: 'THY1 ' }],
          [180, 40.3, 28.3, 2500, 180, 90, 0, 1500, { flight: 'THY1 ' }],
          [240, 40.4, 28.4, 8000, 260, 90, 0, 1200, { flight: 'THY1 ' }],
        ],
      },
      'THY1'
    );
    expect(leg).toHaveLength(3);
    expect(leg[0].lat).toBeCloseTo(40.2, 5);
    expect(leg[2].lat).toBeCloseTo(40.4, 5);
  });

  it('extracts current OpenSky leg stopping at >20min gap or ground', () => {
    const leg = extractLegFromOpenSkyTrack({
      path: [
        [1000, 50.0, 10.0, 9000, 90, false],
        [4000, 41.2, 28.7, 0, 10, true],
        [4030, 41.25, 28.75, 800, 150, false],
        [4090, 41.35, 28.85, 2500, 210, false],
      ],
    });
    expect(leg).toHaveLength(3);
    expect(leg[0].altFt).toBe('ground');
    expect(leg[2].lat).toBeCloseTo(41.35, 5);
  });

  it('splits segments across the antimeridian', () => {
    const segments = splitAntimeridianSegments([
      [35, 179.0],
      [35, 179.8],
      [35, -179.5],
      [35, -178.0],
    ]);
    expect(segments).toHaveLength(2);
    expect(segments[0]).toHaveLength(2);
    expect(segments[1]).toHaveLength(2);
  });
});
