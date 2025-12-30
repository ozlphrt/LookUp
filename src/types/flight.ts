// OpenSky Network state vector format
export interface AircraftState {
  icao24: string // Unique ICAO 24-bit address
  callsign: string | null // Callsign
  origin_country: string
  time_position: number | null // Unix timestamp
  last_contact: number // Unix timestamp
  longitude: number | null
  latitude: number | null
  baro_altitude: number | null // Barometric altitude in meters
  on_ground: boolean
  velocity: number | null // Velocity in m/s
  true_track: number | null // True track in degrees
  vertical_rate: number | null // Vertical rate in m/s
  sensors: number[] | null
  geo_altitude: number | null // Geometric altitude in meters
  squawk: string | null
  spi: boolean
  position_source: number
}

export interface OpenSkyResponse {
  time: number
  states: (string | number | boolean | null)[][] | null
}



