# Technical Setup

## Prerequisites
- Node.js 18+ 
- npm or yarn

## Installation

```bash
npm create vite@latest . -- --template react-ts
npm install
```

## Dependencies

### Core
- `react` - UI framework
- `react-dom` - DOM rendering
- `typescript` - Type safety

### Mapping
- `leaflet` - Map library
- `react-leaflet` - React bindings for Leaflet
- `@types/leaflet` - TypeScript types

### Utilities
- `axios` or `fetch` - API requests

## Development

```bash
npm run dev
```

## Build

```bash
npm run build
```

## API Configuration

### OpenSky Network
- Base URL: `https://opensky-network.org/api`
- Endpoint: `/states/all` (all aircraft) or `/states/own` (authenticated)
- Rate Limit: ~10 requests/second (unauthenticated)
- Geographic bounds: Seattle-Tacoma area coordinates

### Seattle-Tacoma Bounds
- Latitude: 47.2 to 47.7
- Longitude: -122.5 to -122.1
- Center: 47.4490, -122.3088 (SEA airport)



