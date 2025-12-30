# Technical Decisions

## API Selection
**Decision:** OpenSky Network API  
**Rationale:** Free, open-source, research-oriented. Provides real-time state vectors.  
**Alternative Considered:** Aviation-Edge (commercial, paid)  
**Date:** 2024-12-19

## Map Library
**Decision:** Leaflet (pending confirmation)  
**Rationale:** Lightweight, well-documented, good React integration  
**Alternative Considered:** Mapbox GL JS (more features, requires API key)  
**Date:** 2024-12-19

## Update Frequency
**Decision:** 5-10 second polling interval  
**Rationale:** Balance between real-time feel and API rate limits  
**Note:** OpenSky unauthenticated limit ~10 req/sec  
**Date:** 2024-12-19

## Geographic Scope
**Decision:** Start with Seattle-Tacoma area, hardcoded bounds  
**Rationale:** Focused MVP, can expand later  
**Future:** User-selectable regions or airports  
**Date:** 2024-12-19



