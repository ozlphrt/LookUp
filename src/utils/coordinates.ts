// Coordinate conversion utilities for 3D space
// Right-handed, Y-up coordinate system

const SEA_AIRPORT = {
  lat: 47.4490,
  lon: -122.3088,
  elevation: 132, // meters above sea level
}

// Earth radius in meters
const EARTH_RADIUS = 6371000

/**
 * Convert lat/lon/alt to 3D coordinates relative to airport center
 * X: East (+), Y: Up (+), Z: South (+) (right-handed, Y-up)
 */
export function latLonAltTo3D(
  lat: number,
  lon: number,
  altMeters: number
): [number, number, number] {
  // Convert to radians
  const latRad = (lat - SEA_AIRPORT.lat) * (Math.PI / 180)
  const lonRad = (lon - SEA_AIRPORT.lon) * (Math.PI / 180)
  
  // Approximate conversion for small distances (Seattle area)
  // 1 degree latitude ≈ 111,000 meters
  // 1 degree longitude ≈ 111,000 * cos(latitude) meters
  const latScale = 111000
  const lonScale = 111000 * Math.cos(SEA_AIRPORT.lat * Math.PI / 180)
  
  // X: East (+), Z: South (+) (in Three.js, Z is typically depth, but we use it for South)
  const x = lonRad * lonScale // East-West
  const z = -latRad * latScale // North-South (negative because lat increases north)
  const y = altMeters - SEA_AIRPORT.elevation // Altitude relative to airport
  
  return [x, y, z]
}

/**
 * Convert heading (degrees, 0=North) to rotation in radians
 * Heading 0° (North) = rotation 0 (pointing +Z in our system)
 */
export function headingToRotation(headingDeg: number): number {
  // Convert heading to radians, adjust for coordinate system
  // Heading 0° = North = -Z direction in our system
  return ((headingDeg - 90) * Math.PI) / 180
}



