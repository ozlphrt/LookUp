import * as maplibregl from 'maplibre-gl';
import type { LayerSpecification, SourceSpecification, StyleSpecification } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { DESIGN_TOKENS, type ResolvedTheme } from '../theme/tokens';

let workerConfigured = false;
export function ensureMapLibreWorker(): void {
  if (workerConfigured || typeof window === 'undefined') return;
  workerConfigured = true;
  maplibregl.setWorkerUrl(maplibreWorkerUrl);
}

export const OPENFREEMAP_TILEJSON = 'https://tiles.openfreemap.org/planet';
export const OPENFREEMAP_GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export const TERRARIUM_DEM_URL =
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

export const MAP_ATTRIBUTION =
  '© <a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> · ' +
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OSM</a> · ' +
  'AWS Terrarium';

const DARK_LAND_COLOR = '#0D1B2E';
const DARK_WATER_COLOR = '#061224';

export function buildLookUpMapStyle(theme: ResolvedTheme): StyleSpecification {
  ensureMapLibreWorker();
  const isDark = theme === 'dark';
  const p = DESIGN_TOKENS.themes[theme];

  const landColor = isDark ? DARK_LAND_COLOR : p.mapLand;
  const waterColor = isDark ? DARK_WATER_COLOR : p.mapWater;

  const sources: Record<string, SourceSpecification> = {
    openmaptiles: {
      type: 'vector',
      url: OPENFREEMAP_TILEJSON,
      attribution: MAP_ATTRIBUTION,
    },
    'terrain-dem': {
      type: 'raster-dem',
      tiles: [TERRARIUM_DEM_URL],
      encoding: 'terrarium',
      tileSize: 256,
      maxzoom: 12,
    },
  };

  const layers: LayerSpecification[] = [
    // 1. Land base background (water polygons render above to razor-clip coastlines)
    {
      id: 'bg-land',
      type: 'background',
      paint: {
        'background-color': landColor,
      },
    },

    // 2. Subtle native GPU elevation color-relief (moody dimmed midnight-blue highlands in dark mode)
    {
      id: 'terrain-color-relief',
      type: 'color-relief',
      source: 'terrain-dem',
      paint: {
        'color-relief-opacity': isDark ? 0.62 : 0.38,
        'color-relief-color': isDark
          ? [
              'interpolate',
              ['linear'],
              ['elevation'],
              0,
              '#0A1526',
              150,
              '#0E1D33',
              450,
              '#132742',
              950,
              '#1A3354',
              1800,
              '#234168',
              3200,
              '#2F527D',
            ]
          : [
              'interpolate',
              ['linear'],
              ['elevation'],
              0,
              '#BCC9D7',
              150,
              '#C2CEDC',
              450,
              '#C9D4E1',
              1000,
              '#D0DAE6',
              2000,
              '#D7E0EB',
            ],
      },
    },

    // 3. Subtle organic landcover (woods, parks, wetlands — restrained so relief stays smooth)
    {
      id: 'landcover-muted',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landcover',
      filter: ['in', ['get', 'class'], ['literal', ['wood', 'grass', 'wetland', 'farmland']]],
      paint: {
        'fill-color': isDark ? '#0B1829' : '#B4C3D2',
        'fill-opacity': isDark ? 0.22 : 0.36,
      },
    },
    {
      id: 'park-muted',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'park',
      paint: {
        'fill-color': isDark ? '#0B192B' : '#AEBFCE',
        'fill-opacity': isDark ? 0.18 : 0.32,
      },
    },

    // 4. Soft urban landuse base
    {
      id: 'landuse-urban',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landuse',
      minzoom: 5,
      filter: [
        'in',
        ['get', 'class'],
        [
          'literal',
          [
            'residential',
            'commercial',
            'industrial',
            'retail',
            'suburb',
            'neighbourhood',
            'hospital',
            'university',
          ],
        ],
      ],
      paint: {
        'fill-color': isDark ? '#221E24' : '#CCD7E3',
        'fill-opacity': [
          'interpolate',
          ['linear'],
          ['zoom'],
          5,
          isDark ? 0.14 : 0.15,
          8,
          isDark ? 0.18 : 0.3,
          12,
          isDark ? 0.22 : 0.38,
        ],
      },
    },

    // 4b. Floodlit industrial, commercial, port & rail yards (dark mode)
    ...(isDark
      ? [
          {
            id: 'landuse-ports-industrial',
            type: 'fill' as const,
            source: 'openmaptiles',
            'source-layer': 'landuse',
            minzoom: 7,
            filter: [
              'in',
              ['get', 'class'],
              ['literal', ['industrial', 'commercial', 'retail', 'railway']],
            ] as ['in', ['get', string], ['literal', string[]]],
            paint: {
              'fill-color': '#4A3828',
              'fill-opacity': [
                'interpolate',
                ['linear'],
                ['zoom'],
                7,
                0.0,
                8.5,
                0.26,
                11,
                0.36,
              ] as [
                'interpolate',
                ['linear'],
                ['zoom'],
                number,
                number,
                number,
                number,
                number,
                number,
              ],
            },
          },
        ]
      : []),

    // 5. Real DEM multidirectional moonlight hillshade (dimmed & sculpted)
    {
      id: 'terrain-hillshade',
      type: 'hillshade',
      source: 'terrain-dem',
      paint: isDark
        ? {
            'hillshade-method': 'multidirectional',
            'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 3, 0.56, 7, 0.48, 10, 0.42],
            'hillshade-illumination-anchor': 'map',
            'hillshade-illumination-direction': [295, 335, 25],
            'hillshade-illumination-altitude': [24, 30, 24],
            'hillshade-highlight-color': ['#466D96', '#5680AB', '#3A5D82'],
            'hillshade-shadow-color': ['#040A14', '#050C18', '#060F1D'],
          }
        : {
            'hillshade-method': 'multidirectional',
            'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 3, 0.36, 7, 0.32, 10, 0.28],
            'hillshade-illumination-anchor': 'map',
            'hillshade-illumination-direction': [295, 335, 25],
            'hillshade-illumination-altitude': [24, 32, 24],
            'hillshade-highlight-color': ['#D5DFEB', '#DCE5F0', '#CFD9E6'],
            'hillshade-shadow-color': ['#8298B2', '#768CA8', '#8EA3BC'],
          },
    },

    // 6. Aeroway aprons/runways (warm floodlit detail near airports in dark mode)
    {
      id: 'aeroway-area',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'aeroway',
      minzoom: 9,
      filter: ['in', ['get', 'class'], ['literal', ['aerodrome', 'apron']]],
      paint: {
        'fill-color': isDark ? '#2C2524' : '#B8C7D8',
        'fill-opacity': 0.55,
      },
    },
    {
      id: 'aeroway-runway',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'aeroway',
      minzoom: 9,
      filter: ['==', ['get', 'class'], 'runway'],
      paint: {
        'line-color': isDark ? '#D6AB74' : '#DDE5EF',
        'line-width': isDark
          ? ['interpolate', ['linear'], ['zoom'], 9, 0.9, 13, 2.6]
          : ['interpolate', ['linear'], ['zoom'], 9, 1.2, 13, 3.8],
        'line-opacity': isDark ? 0.62 : 0.78,
      },
    },
  ];

  // 7. Crisp warm amber building footprints (dark mode z13+)
  if (isDark) {
    layers.push({
      id: 'urban-buildings-glow',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'building',
      minzoom: 13,
      paint: {
        'fill-color': '#E3AF70',
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.28, 15, 0.42],
      },
    });
  }

  // 8. Road network — decluttered razor-thin single strokes (dark) / crisp white (light)
  if (isDark) {
    layers.push(
      {
        id: 'roads-secondary-core',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 10,
        filter: [
          'all',
          ['==', ['geometry-type'], 'LineString'],
          ['==', ['get', 'class'], 'secondary'],
          ['!=', ['get', 'brunnel'], 'tunnel'],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#8C6842',
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.24, 14, 0.38],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.0, 11.2, 0.28],
        },
      },
      {
        id: 'roads-primary-core',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 7,
        filter: [
          'all',
          ['==', ['geometry-type'], 'LineString'],
          ['==', ['get', 'class'], 'primary'],
          ['!=', ['get', 'brunnel'], 'tunnel'],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#9E764A',
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.18, 9, 0.28, 12, 0.4],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0.0, 8.2, 0.28, 10, 0.44],
        },
      },
      {
        id: 'roads-major-core',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 4,
        filter: [
          'all',
          ['==', ['geometry-type'], 'LineString'],
          ['in', ['get', 'class'], ['literal', ['motorway', 'trunk']]],
          ['!=', ['get', 'brunnel'], 'tunnel'],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['match', ['get', 'class'], 'motorway', '#D8A96B', '#B08452'],
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            4,
            0.22,
            6,
            0.3,
            8,
            0.42,
            10,
            0.5,
            13,
            0.65,
          ],
          'line-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            4,
            0.0,
            5,
            0.38,
            7,
            0.54,
            9,
            0.64,
            11,
            0.68,
          ],
        },
      },
      {
        id: 'roads-ramps-spark',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 10,
        filter: [
          'all',
          ['==', ['geometry-type'], 'LineString'],
          ['==', ['get', 'ramp'], 1],
          ['!=', ['get', 'brunnel'], 'tunnel'],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#FFE2AB',
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.32, 11.5, 0.48, 14, 0.58],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.0, 11.2, 0.62, 13, 0.8],
        },
      },
      // Floodlit major airports glow above roads (clipped beneath water-fill)
      {
        id: 'airport-hub-glow',
        type: 'circle',
        source: 'openmaptiles',
        'source-layer': 'aerodrome_label',
        minzoom: 6,
        filter: ['has', 'iata'],
        paint: {
          'circle-color': '#F0B96F',
          'circle-blur': 1.0,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 7, 9, 14, 12, 22],
          'circle-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            6,
            0.0,
            7.5,
            0.22,
            9.5,
            0.26,
            13,
            0.14,
          ],
        },
      },
      // Bigger cities glow ABOVE roads so highways entering major metros brighten naturally (clipped below water)
      {
        id: 'city-hub-glow',
        type: 'circle',
        source: 'openmaptiles',
        'source-layer': 'place',
        minzoom: 3,
        filter: [
          'all',
          ['==', ['get', 'class'], 'city'],
          ['<=', ['coalesce', ['get', 'rank'], 10], 5],
        ],
        paint: {
          'circle-color': '#F5C27A',
          'circle-blur': 1.0,
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            3,
            ['case', ['<=', ['coalesce', ['get', 'rank'], 10], 2], 10, 5],
            6,
            ['case', ['<=', ['coalesce', ['get', 'rank'], 10], 2], 18, 10],
            9,
            ['case', ['<=', ['coalesce', ['get', 'rank'], 10], 2], 32, 16],
            12,
            ['case', ['<=', ['coalesce', ['get', 'rank'], 10], 2], 40, 22],
          ],
          'circle-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            3,
            0.0,
            4.5,
            0.18,
            8.5,
            0.28,
            13,
            0.14,
          ],
        },
      },
      {
        id: 'city-hub-spark',
        type: 'circle',
        source: 'openmaptiles',
        'source-layer': 'place',
        minzoom: 4,
        filter: [
          'all',
          ['==', ['get', 'class'], 'city'],
          ['<=', ['coalesce', ['get', 'rank'], 10], 5],
        ],
        paint: {
          'circle-color': '#FFE6B8',
          'circle-blur': 0.9,
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            4,
            ['case', ['<=', ['coalesce', ['get', 'rank'], 10], 2], 3.5, 2],
            6,
            ['case', ['<=', ['coalesce', ['get', 'rank'], 10], 2], 6, 3.5],
            10,
            ['case', ['<=', ['coalesce', ['get', 'rank'], 10], 2], 12, 6],
          ],
          'circle-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            4,
            0.0,
            5.5,
            0.22,
            9.5,
            0.32,
            13,
            0.12,
          ],
        },
      }
    );
  } else {
    layers.push(
      {
        id: 'roads-minor',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 9,
        filter: [
          'all',
          ['==', ['geometry-type'], 'LineString'],
          ['in', ['get', 'class'], ['literal', ['minor', 'service', 'track']]],
          ['!=', ['get', 'brunnel'], 'tunnel'],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': p.mapMinorRoad,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.25, 12, 0.55, 14, 0.85],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0.0, 10.5, 0.32, 12, 0.45],
        },
      },
      {
        id: 'roads-secondary-glow',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 7,
        filter: [
          'all',
          ['==', ['geometry-type'], 'LineString'],
          ['in', ['get', 'class'], ['literal', ['secondary', 'tertiary']]],
          ['!=', ['get', 'brunnel'], 'tunnel'],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': p.mapMajorRoadGlow,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.1, 11, 2.2, 14, 3.2],
          'line-blur': 1.0,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0.0, 8.5, 0.14, 12, 0.18],
        },
      },
      {
        id: 'roads-secondary-core',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 7,
        filter: [
          'all',
          ['==', ['geometry-type'], 'LineString'],
          ['in', ['get', 'class'], ['literal', ['secondary', 'tertiary']]],
          ['!=', ['get', 'brunnel'], 'tunnel'],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': p.mapMajorRoad,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.32, 10, 0.58, 14, 0.9],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0.0, 8.5, 0.45, 12, 0.58],
        },
      },
      {
        id: 'roads-major-glow',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 5,
        filter: [
          'all',
          ['==', ['geometry-type'], 'LineString'],
          ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary']]],
          ['!=', ['get', 'brunnel'], 'tunnel'],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': p.mapMajorRoadGlow,
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.8, 8, 3.0, 12, 4.6],
          'line-blur': 1.2,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.0, 6.5, 0.18, 10, 0.24],
        },
      },
      {
        id: 'roads-major-core',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 5,
        filter: [
          'all',
          ['==', ['geometry-type'], 'LineString'],
          ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary']]],
          ['!=', ['get', 'brunnel'], 'tunnel'],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': p.mapMajorRoad,
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.42, 8, 0.75, 12, 1.2],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.0, 6, 0.58, 9, 0.78],
        },
      },
      {
        id: 'roads-rail',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 10,
        filter: ['==', ['get', 'class'], 'rail'],
        paint: {
          'line-color': '#9DB1C7',
          'line-width': 0.55,
          'line-dasharray': [2, 2],
          'line-opacity': 0.5,
        },
      }
    );
  }

  // 9. Waterways (rivers & canals)
  layers.push({
    id: 'waterway-line',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'waterway',
    minzoom: 7,
    filter: ['!=', ['get', 'brunnel'], 'tunnel'],
    paint: {
      'line-color': waterColor,
      'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.5, 11, 1.4],
      'line-opacity': 0.88,
    },
  });

  // 10. Water polygons + subdued waterline (dark) / luminous white coastline (light)
  layers.push(
    {
      id: 'water-coast-glow',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'water',
      filter: ['all', ['!=', ['get', 'brunnel'], 'tunnel'], ['!=', ['get', 'intermittent'], 1]],
      paint: {
        'line-color': isDark ? '#3C5D80' : p.mapCoastGlow,
        'line-width': isDark
          ? ['interpolate', ['linear'], ['zoom'], 2, 1.2, 4, 1.8, 8, 2.4, 12, 3.2]
          : ['interpolate', ['linear'], ['zoom'], 4, 1.6, 8, 2.4, 12, 3.4],
        'line-blur': isDark ? 1.6 : 1.4,
        'line-opacity': isDark ? 0.1 : 0.2,
      },
    },
    {
      id: 'water-fill',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'water',
      filter: ['!=', ['get', 'brunnel'], 'tunnel'],
      paint: {
        'fill-color': waterColor,
      },
    },
    {
      id: 'water-coast-core',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'water',
      filter: ['all', ['!=', ['get', 'brunnel'], 'tunnel'], ['!=', ['get', 'intermittent'], 1]],
      paint: {
        'line-color': isDark ? '#355373' : p.mapCoast,
        'line-width': isDark
          ? ['interpolate', ['linear'], ['zoom'], 2, 0.4, 4, 0.55, 8, 0.7, 12, 0.85]
          : ['interpolate', ['linear'], ['zoom'], 4, 0.55, 8, 0.8, 12, 1.0],
        'line-opacity': isDark ? 0.48 : 0.62,
      },
    }
  );

  // Major bridges crossing water (e.g., Bosphorus bridges)
  if (isDark) {
    layers.push({
      id: 'roads-bridges-core',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: 6,
      filter: [
        'all',
        ['==', ['geometry-type'], 'LineString'],
        ['==', ['get', 'brunnel'], 'bridge'],
        ['in', ['get', 'class'], ['literal', ['motorway', 'trunk']]],
      ],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#E0B274',
        'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.32, 10, 0.44, 14, 0.56],
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.0, 7, 0.58, 10, 0.72],
      },
    });
  } else {
    layers.push(
      {
        id: 'roads-bridges-glow',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 6,
        filter: [
          'all',
          ['==', ['geometry-type'], 'LineString'],
          ['==', ['get', 'brunnel'], 'bridge'],
          ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary']]],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': p.mapMajorRoadGlow,
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.4, 10, 3.0, 14, 4.4],
          'line-blur': 1.0,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.0, 7.5, 0.22],
        },
      },
      {
        id: 'roads-bridges-core',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 6,
        filter: [
          'all',
          ['==', ['geometry-type'], 'LineString'],
          ['==', ['get', 'brunnel'], 'bridge'],
          ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary']]],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': p.mapMajorRoad,
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.45, 10, 0.85, 14, 1.25],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.0, 7, 0.65, 10, 0.82],
        },
      }
    );
  }

  // 11. Subtle national borders
  layers.push({
    id: 'boundary-country',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'boundary',
    filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
    paint: {
      'line-color': isDark ? '#3F5A78' : '#8EA4BC',
      'line-width': 0.9,
      'line-dasharray': [4, 4],
      'line-opacity': isDark ? 0.6 : 0.62,
    },
  });

  // 12. Sparse uppercase tracked city labels with crisp halos
  layers.push(
    {
      id: 'place-town',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'place',
      minzoom: 11,
      filter: ['in', ['get', 'class'], ['literal', ['town']]],
      layout: {
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-transform': 'uppercase',
        'text-letter-spacing': 0.12,
        'text-size': ['interpolate', ['linear'], ['zoom'], 11, 9.5, 13, 10.5],
        'text-padding': 14,
      },
      paint: {
        'text-color': p.mapLabel,
        'text-opacity': isDark ? 0.55 : 0.72,
        'text-halo-color': p.mapLabelHalo,
        'text-halo-width': 1.3,
      },
    },
    {
      id: 'place-city',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'place',
      minzoom: 3,
      filter: [
        'all',
        ['==', ['get', 'class'], 'city'],
        [
          'any',
          ['>=', ['zoom'], 10],
          ['all', ['>=', ['zoom'], 5], ['<=', ['coalesce', ['get', 'rank'], 10], 5]],
          ['<=', ['coalesce', ['get', 'rank'], 10], 2],
        ],
      ],
      layout: {
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-transform': 'uppercase',
        'text-letter-spacing': 0.24,
        'text-size': ['interpolate', ['linear'], ['zoom'], 3, 9, 5, 10, 8, 12.5, 11, 14.5],
        'text-padding': 28,
      },
      paint: {
        'text-color': p.mapLabel,
        'text-opacity': isDark ? 0.9 : 0.94,
        'text-halo-color': p.mapLabelHalo,
        'text-halo-width': 1.3,
      },
    }
  );

  return {
    version: 8,
    name: `LookUp ${p.name}`,
    glyphs: OPENFREEMAP_GLYPHS,
    sources,
    layers,
  };
}
