# Coordinate Conventions

## Geographic Coordinate System
- **Standard:** WGS84 (World Geodetic System 1984)
- **Format:** Latitude, Longitude (decimal degrees)
- **Precision:** 6 decimal places (~10cm accuracy)

## Seattle-Tacoma Area Bounds
- **North:** 47.7° N
- **South:** 47.2° N
- **East:** -122.1° W
- **West:** -122.5° W
- **Center (SEA Airport):** 47.4490° N, -122.3088° W
- **Airport Elevation:** 132 meters above sea level

## 3D Coordinate System (Three.js)
- **System:** Right-handed, Y-up
- **Origin:** Seattle-Tacoma Airport center (0, 0, 0)
- **X-axis:** East (+) / West (-)
- **Y-axis:** Up (+) / Down (-) - Altitude relative to airport elevation
- **Z-axis:** South (+) / North (-)
- **Units:** Meters
- **Conversion:** Lat/Lon converted to local coordinates relative to airport
  - 1° latitude ≈ 111,000 meters
  - 1° longitude ≈ 111,000 * cos(latitude) meters

## Aircraft Data Coordinates
- **Source:** OpenSky Network provides WGS84 coordinates
- **Altitude:** Meters above sea level (MSL)
- **Heading:** Degrees (0-360, 0 = North)
- **3D Position:** Converted from lat/lon/alt to local 3D space relative to airport

## Coordinate Transformations
- **WGS84 → 3D:** `latLonAltTo3D()` converts geographic coordinates to local 3D space
- **Heading → Rotation:** `headingToRotation()` converts heading (degrees) to Y-axis rotation (radians)
- **Camera:** Targets airport center, positioned slightly above ground (500m) at angle

