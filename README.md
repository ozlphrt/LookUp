# LookUp — Realtime Flight Radar PWA

Live nearby aircraft radar and airport arrivals/departures board built as an installable Progressive Web App.

**Live Deployment:** https://ozlphrt.github.io/LookUp/

## Features

- **Dual Cartographic Themes:** *Midnight Aviation* (dark moonlit terrain relief, warm golden arterial road network, subdued coastlines) and *Alpine* (soft overcast-slate light theme with crisp high-contrast aircraft).
- **Smooth 60 FPS Tracking:** Dead-reckoning interpolation with smooth error reconciliation, geodesic range rings, live flown tracks since takeoff, and short observation wakes.
- **MapLibre GL + Elevation Relief:** OpenFreeMap vector tiles paired with AWS Terrarium DEM multidirectional hillshade and GPU color relief.
- **Location & Airport Search:** GPS locate, airport IATA/ICAO/city autocomplete, tappable city labels on the map, and live airport arrival/departure boards.
- **Installable PWA:** Responsive mobile-first bottom sheet UI, offline-ready service worker, and custom Midnight Aviation branding.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:5175/`. Local dev and preview servers proxy live ADS-B, track traces, geocoding, and route enrichment requests through `/api/*`.

## Tests & Build

```bash
npm test
npm run typecheck
npm run build
```

To build with the GitHub Pages base path (`/LookUp/`):

```bash
GITHUB_PAGES=true npm run build
```

## Optional AirLabs API Key

Live radar works free without an API key using open ADS-B feeds (`adsb.lol`, `adsb.fi`, OpenSky Network). On static hosting (GitHub Pages), LookUp attempts direct CORS endpoints and public CORS relay fallbacks automatically.

To unlock commercial boarding-pass flight numbers for alphanumeric European ATC callsigns (e.g., Eurocontrol `THY6RH`), scheduled times, gates, terminals, and an additional direct CORS live-flight fallback, tap the top-left **LookUp logo** to open **Settings** and paste a free API key from [airlabs.co](https://airlabs.co/).
