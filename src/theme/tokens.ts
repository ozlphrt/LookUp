export type ThemePreference = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';

export interface ThemePalette {
  name: string;
  background: string;
  surface: string;
  surfaceElevated: string;
  searchBackground: string;
  mapWater: string;
  mapLand: string;
  mapCoast: string;
  mapCoastGlow: string;
  mapContour: string;
  mapMinorRoad: string;
  mapMajorRoad: string;
  mapMajorRoadGlow: string;
  mapCityLight: string;
  mapAirport: string;
  mapLabel: string;
  mapLabelHalo: string;
  rangeRing: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  divider: string;
  selected: string;
  selectedAircraft: string;
  unselectedAircraft: string;
  selectedTrack: string;
  selectedGlow: string;
  selectedLabelBackground: string;
  selectedLabelText: string;
  surfaceShadow: string;
  descent: string;
  ascent: string;
  live: string;
  stale: string;
  focus: string;
}

export const DESIGN_TOKENS = {
  name: 'LookUp',
  version: '1.0',
  layout: {
    referenceViewport: { width: 390, height: 844 },
    headerInset: 16,
    headerHeight: 36,
    headerIconSize: 21,
    searchHeight: 48,
    searchRadius: 24,
    searchGap: 10,
    searchIcon: 19,
    zoomWidth: 36,
    zoomButtonHeight: 36,
    zoomRadius: 14,
    minTouchTarget: 44,
    sheetTopFractionExpanded: 0.634,
    sheetRadiusTop: 32,
    sheetPaddingX: 20,
    sheetHandleWidth: 40,
    sheetHandleHeight: 4,
    sheetHandleTopGap: 8,
    sheetMaxWidthDesktop: 720,
    airlineLogoSize: 34,
    sheetRouteTopGap: 20,
    metricColumns: 4,
    sectionDividerGap: 16,
    spacing: [4, 8, 12, 16, 20, 24, 32] as const,
  },
  aircraft: {
    normalSize: 20,
    selectedSize: 26,
    selectedRingDiameter: 44,
    selectedRingWidth: 1.5,
    callsignRadius: 7,
    callsignPaddingX: 7,
    callsignPaddingY: 4,
    callsignOffsetY: 5,
    trackWidth: 1.7,
    estimatedRouteDashPx: [6, 6] as [number, number],
    rangeRingWidth: 1,
    rangeRingDashPx: [5, 6] as [number, number],
    rangeRingOpacity: 0.4,
  },
  map: {
    coastCoreWidth: 0.85,
    coastGlowWidth: 3,
    coastGlowOpacity: 0.16,
    contourWidth: 0.55,
    minorRoadWidth: 0.5,
    majorRoadCoreWidth: 0.85,
    majorRoadGlowWidth: 4,
    majorRoadGlowBlur: 2,
    majorRoadGlowOpacity: 0.18,
    majorRoadCoreOpacity: 0.75,
    hillshadeOpacity: 0.13,
    rangeRingDashPx: [5, 6] as [number, number],
  },
  motion: {
    uiDurationMs: 180,
    sheetDurationMs: 240,
    respectReducedMotion: true,
  },
  themes: {
    dark: {
      name: 'Midnight Aviation',
      background: '#071425',
      surface: '#0B1525',
      surfaceElevated: '#142033',
      searchBackground: 'rgba(20,32,51,0.9)',
      mapWater: '#071425',
      mapLand: '#101E31',
      mapCoast: '#52779D',
      mapCoastGlow: '#658DB5',
      mapContour: '#263E58',
      mapMinorRoad: '#34485D',
      mapMajorRoad: '#B88B59',
      mapMajorRoadGlow: '#D3A471',
      mapCityLight: '#E9BA7B',
      mapAirport: '#F4EBD8',
      mapLabel: '#E7E2D7',
      mapLabelHalo: '#081425',
      rangeRing: '#647D99',
      textPrimary: '#F4EBD8',
      textSecondary: '#B9C2CF',
      textMuted: '#8B97AA',
      border: '#42516B',
      divider: '#303F53',
      selected: '#2F7FFF',
      selectedAircraft: '#C5DFFF',
      unselectedAircraft: '#F4EBD8',
      selectedTrack: '#2F7FFF',
      selectedGlow: '0 0 16px rgba(47,127,255,0.35)',
      selectedLabelBackground: '#0B1525',
      selectedLabelText: '#F4EBD8',
      surfaceShadow: '0 -8px 28px rgba(0,0,0,0.18)',
      descent: '#F5A623',
      ascent: '#3AC58A',
      live: '#26C46F',
      stale: '#9AA4B3',
      focus: '#76AAFF',
    },
    light: {
      name: 'Alpine',
      background: '#C2CEDB',
      surface: '#DFE7F0',
      surfaceElevated: '#E7EDF4',
      searchBackground: 'rgba(222,230,240,0.90)',
      mapWater: '#7492B2',
      mapLand: '#C2CEDB',
      mapCoast: '#D4DFEC',
      mapCoastGlow: '#CAD7E6',
      mapContour: '#AABBD0',
      mapMinorRoad: '#B0C0D2',
      mapMajorRoad: '#DCE4EE',
      mapMajorRoadGlow: '#CDD8E6',
      mapCityLight: '#DCE4EE',
      mapAirport: '#132446',
      mapLabel: '#1E3250',
      mapLabelHalo: '#C6D2DF',
      rangeRing: '#DBE4F0',
      textPrimary: '#11223D',
      textSecondary: '#3B506E',
      textMuted: '#586D8A',
      border: '#B2C2D4',
      divider: '#C2D0DF',
      selected: '#164EEC',
      selectedAircraft: '#FFFFFF',
      unselectedAircraft: '#0B162C',
      selectedTrack: '#164EEC',
      selectedGlow: '0 2px 8px rgba(22,78,236,0.22)',
      selectedLabelBackground: '#164EEC',
      selectedLabelText: '#FFFFFF',
      surfaceShadow: '0 -6px 24px rgba(44,70,100,0.13)',
      descent: '#A75B00',
      ascent: '#087947',
      live: '#087947',
      stale: '#62758F',
      focus: '#164EEC',
    },
  } satisfies Record<ResolvedTheme, ThemePalette>,
} as const;

export function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'dark';
  }
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function resolveTheme(
  preference: ThemePreference | undefined,
  systemTheme: ResolvedTheme = getSystemTheme()
): ResolvedTheme {
  if (preference === 'dark' || preference === 'light') return preference;
  return systemTheme;
}

export function applyThemeToDocument(theme: ResolvedTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  const palette = DESIGN_TOKENS.themes[theme];
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', palette.mapWater);
  }
  const appleBar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (appleBar) {
    appleBar.setAttribute('content', theme === 'dark' ? 'black-translucent' : 'default');
  }
}
