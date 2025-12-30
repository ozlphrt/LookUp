# Flight Radar Application

**Version:** 0.2.0  
**Status:** Initial Development  
**Focus Area:** Seattle-Tacoma International Airport (SEA)

## Purpose
Real-time flight tracking visualization application showing live aircraft positions and flight information around Seattle-Tacoma International Airport.

## Core Features
- Live flight position tracking on interactive map
- Aircraft information display (flight number, altitude, speed, heading)
- Geographic focus: Seattle-Tacoma area (expandable)
- Real-time data updates

## Technology Stack
- **Frontend:** React + TypeScript
- **Mapping:** Leaflet or Mapbox GL JS
- **Flight Data API:** OpenSky Network (free, research-oriented)
- **Build Tool:** Vite
- **Styling:** CSS Modules or Tailwind CSS

## Data Source
- **Primary:** OpenSky Network REST API
  - Endpoint: `https://opensky-network.org/api/states/all`
  - Provides real-time aircraft state vectors
  - Free tier available
  - Rate limits apply

## Architecture
- Map-based visualization with aircraft markers
- Real-time polling of flight data (configurable interval)
- Filtering by geographic bounds (Seattle-Tacoma area)
- Aircraft trail visualization (optional)

## Future Enhancements
- Historical flight playback
- Flight search by number/route
- Airport information overlay
- Multiple airport support
- Performance metrics dashboard

## Release Links

### v0.2.0
- **Tree:** https://github.com/ozlphrt/LookUp/tree/v0.2.0
- **Release:** https://github.com/ozlphrt/LookUp/releases/tag/v0.2.0
- **Repository:** https://github.com/ozlphrt/LookUp

### v0.1.0
- **Tree:** https://github.com/ozlphrt/LookUp/tree/v0.1.0
- **Release:** https://github.com/ozlphrt/LookUp/releases/tag/v0.1.0



