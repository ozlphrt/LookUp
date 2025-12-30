import { AircraftState, OpenSkyResponse } from '../types/flight'

export interface Bounds {
  lamin: number // South
  lamax: number // North
  lomin: number // West
  lomax: number // East
}

// Default Seattle-Tacoma area bounds
const DEFAULT_BOUNDS: Bounds = {
  lamin: 47.2,
  lamax: 47.7,
  lomin: -122.5,
  lomax: -122.1,
}

const OPENSKY_API = 'https://opensky-network.org/api'

export async function fetchAircraftStates(bounds?: Bounds): Promise<AircraftState[]> {
  const useBounds = bounds || DEFAULT_BOUNDS
  const url = new URL(`${OPENSKY_API}/states/all`)
  url.searchParams.append('lamin', useBounds.lamin.toString())
  url.searchParams.append('lamax', useBounds.lamax.toString())
  url.searchParams.append('lomin', useBounds.lomin.toString())
  url.searchParams.append('lomax', useBounds.lomax.toString())

  try {
    const response = await fetch(url.toString())
    if (!response.ok) {
      if (response.status === 429) {
        // Rate limited - wait longer and retry once
        const retryDelay = 5000 // 5 seconds
        console.warn(`OpenSky API rate limited. Waiting ${retryDelay}ms before retry...`)
        await new Promise(resolve => setTimeout(resolve, retryDelay))
        const retryResponse = await fetch(url.toString())
        if (!retryResponse.ok) {
          if (retryResponse.status === 429) {
            throw new Error(`OpenSky API rate limited (429). Please wait 30-60 seconds before retrying.`)
          }
          throw new Error(`OpenSky API error: ${retryResponse.status}`)
        }
        const retryData: OpenSkyResponse = await retryResponse.json()
        return parseStates(retryData)
      }
      throw new Error(`OpenSky API error: ${response.status}`)
    }

    const data: OpenSkyResponse = await response.json()
    return parseStates(data)
  } catch (error) {
    console.error('Error fetching aircraft states:', error)
    throw error
  }
}

function parseStates(data: OpenSkyResponse): AircraftState[] {
  if (!data.states) {
    return []
  }

  // Parse state vectors into AircraftState objects
  return data.states.map((state) => ({
      icao24: state[0] as string,
      callsign: (state[1] as string | null)?.trim() || null,
      origin_country: state[2] as string,
      time_position: state[3] as number | null,
      last_contact: state[4] as number,
      longitude: state[5] as number | null,
      latitude: state[6] as number | null,
      baro_altitude: state[7] as number | null,
      on_ground: state[8] as boolean,
      velocity: state[9] as number | null,
      true_track: state[10] as number | null,
      vertical_rate: state[11] as number | null,
      sensors: state[12] as number[] | null,
      geo_altitude: state[13] as number | null,
      squawk: state[14] as string | null,
      spi: state[15] as boolean,
      position_source: state[16] as number,
    })).filter((aircraft) => 
      aircraft.latitude !== null && 
      aircraft.longitude !== null &&
      !aircraft.on_ground
    )
}

