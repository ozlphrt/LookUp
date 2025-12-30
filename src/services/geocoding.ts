// Geocoding service for city names and airport codes
// Uses OpenStreetMap Nominatim for city geocoding
// Airport codes are looked up from a static database

export interface Location {
  lat: number
  lon: number
  name: string
  elevation?: number
}

// Common airport codes and their coordinates
const AIRPORT_DB: Record<string, Location> = {
  // US Airports
  'SEA': { lat: 47.4490, lon: -122.3088, name: 'Seattle-Tacoma International', elevation: 132 },
  'JFK': { lat: 40.6413, lon: -73.7781, name: 'John F. Kennedy International', elevation: 4 },
  'LAX': { lat: 33.9425, lon: -118.4081, name: 'Los Angeles International', elevation: 38 },
  'ORD': { lat: 41.9742, lon: -87.9073, name: 'Chicago O\'Hare International', elevation: 203 },
  'DFW': { lat: 32.8998, lon: -97.0403, name: 'Dallas/Fort Worth International', elevation: 185 },
  'ATL': { lat: 33.6407, lon: -84.4277, name: 'Hartsfield-Jackson Atlanta International', elevation: 313 },
  'DEN': { lat: 39.8561, lon: -104.6737, name: 'Denver International', elevation: 1655 },
  'SFO': { lat: 37.6213, lon: -122.3790, name: 'San Francisco International', elevation: 4 },
  'LAS': { lat: 36.0840, lon: -115.1537, name: 'McCarran International', elevation: 665 },
  'MIA': { lat: 25.7959, lon: -80.2870, name: 'Miami International', elevation: 2 },
  'BOS': { lat: 42.3656, lon: -71.0096, name: 'Logan International', elevation: 6 },
  'PHX': { lat: 33.4342, lon: -112.0116, name: 'Phoenix Sky Harbor International', elevation: 346 },
  'IAH': { lat: 29.9844, lon: -95.3414, name: 'George Bush Intercontinental', elevation: 30 },
  'MSP': { lat: 44.8848, lon: -93.2223, name: 'Minneapolis-Saint Paul International', elevation: 256 },
  'DTW': { lat: 42.2162, lon: -83.3554, name: 'Detroit Metropolitan', elevation: 197 },
  'PHL': { lat: 39.8719, lon: -75.2411, name: 'Philadelphia International', elevation: 11 },
  'LGA': { lat: 40.7769, lon: -73.8740, name: 'LaGuardia', elevation: 6 },
  'BWI': { lat: 39.1774, lon: -76.6684, name: 'Baltimore-Washington International', elevation: 45 },
  'SLC': { lat: 40.7899, lon: -111.9791, name: 'Salt Lake City International', elevation: 1288 },
  'DCA': { lat: 38.8512, lon: -77.0402, name: 'Ronald Reagan Washington National', elevation: 5 },
  'IAD': { lat: 38.9531, lon: -77.4565, name: 'Washington Dulles International', elevation: 95 },
  'PDX': { lat: 45.5898, lon: -122.5951, name: 'Portland International', elevation: 9 },
  'SAN': { lat: 32.7338, lon: -117.1933, name: 'San Diego International', elevation: 5 },
  'SEA': { lat: 47.4490, lon: -122.3088, name: 'Seattle-Tacoma International', elevation: 132 },
  
  // International Airports
  'LHR': { lat: 51.4700, lon: -0.4543, name: 'London Heathrow', elevation: 25 },
  'CDG': { lat: 49.0097, lon: 2.5479, name: 'Charles de Gaulle', elevation: 119 },
  'FRA': { lat: 50.0379, lon: 8.5622, name: 'Frankfurt', elevation: 111 },
  'AMS': { lat: 52.3105, lon: 4.7683, name: 'Amsterdam Schiphol', elevation: -3 },
  'DXB': { lat: 25.2532, lon: 55.3657, name: 'Dubai International', elevation: 19 },
  'NRT': { lat: 35.7720, lon: 140.3929, name: 'Narita International', elevation: 41 },
  'HKG': { lat: 22.3080, lon: 113.9185, name: 'Hong Kong International', elevation: 8 },
  'SIN': { lat: 1.3644, lon: 103.9915, name: 'Singapore Changi', elevation: 7 },
  'SYD': { lat: -33.9399, lon: 151.1753, name: 'Sydney Kingsford Smith', elevation: 6 },
  'YYZ': { lat: 43.6772, lon: -79.6306, name: 'Toronto Pearson', elevation: 173 },
  'YVR': { lat: 49.1947, lon: -123.1792, name: 'Vancouver International', elevation: 4 },
}

/**
 * Search for airports by city name or airport code
 * Returns a list of airports if city name, or single airport if code
 */
export async function searchAirports(query: string): Promise<Location[]> {
  const upperQuery = query.trim().toUpperCase()
  
  // First check airport codes - return single result
  if (AIRPORT_DB[upperQuery]) {
    return [AIRPORT_DB[upperQuery]]
  }
  
  // Search for airports in the city using OpenStreetMap Nominatim
  try {
    // Search for airports in the city
    const airportUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query + ' airport')}&limit=10&addressdetails=1`
    const response = await fetch(airportUrl, {
      headers: {
        'User-Agent': 'FlightRadar/1.0'
      }
    })
    
    if (!response.ok) {
      throw new Error(`Geocoding failed: ${response.status}`)
    }
    
    const data = await response.json()
    
    if (data.length === 0) {
      // Fallback: try general city search
      const cityUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`
      const cityResponse = await fetch(cityUrl, {
        headers: {
          'User-Agent': 'FlightRadar/1.0'
        }
      })
      
      if (cityResponse.ok) {
        const cityData = await cityResponse.json()
        if (cityData.length > 0) {
          const result = cityData[0]
          return [{
            lat: parseFloat(result.lat),
            lon: parseFloat(result.lon),
            name: result.display_name,
            elevation: undefined,
          }]
        }
      }
      return []
    }
    
    // Filter and format airport results
    const airports: Location[] = data
      .filter((item: any) => {
        // Prefer items that are actually airports
        const type = item.type?.toLowerCase() || ''
        const name = item.display_name?.toLowerCase() || ''
        return type.includes('airport') || 
               type.includes('aerodrome') || 
               name.includes('airport') ||
               name.includes('international')
      })
      .map((item: any) => {
        // Try to extract airport code from name or address
        let airportCode = ''
        const name = item.display_name || ''
        const address = item.address || {}
        
        // Look for IATA code in name (e.g., "JFK Airport")
        const codeMatch = name.match(/\b([A-Z]{3})\b/)
        if (codeMatch) {
          airportCode = codeMatch[1]
        }
        
        // Format name
        let displayName = name
        if (address.airport) {
          displayName = address.airport
          if (airportCode) {
            displayName = `${displayName} (${airportCode})`
          }
        } else if (airportCode) {
          displayName = `${name} (${airportCode})`
        }
        
        return {
          lat: parseFloat(item.lat),
          lon: parseFloat(item.lon),
          name: displayName,
          elevation: undefined,
        }
      })
    
    // Remove duplicates and return
    const unique = airports.filter((airport, index, self) =>
      index === self.findIndex(a => 
        Math.abs(a.lat - airport.lat) < 0.01 && 
        Math.abs(a.lon - airport.lon) < 0.01
      )
    )
    
    return unique.length > 0 ? unique : [{
      lat: parseFloat(data[0].lat),
      lon: parseFloat(data[0].lon),
      name: data[0].display_name,
      elevation: undefined,
    }]
  } catch (error) {
    console.error('Airport search error:', error)
    return []
  }
}

/**
 * Geocode a city name or airport code to coordinates (legacy function for backward compatibility)
 */
export async function geocodeLocation(query: string): Promise<Location | null> {
  const results = await searchAirports(query)
  return results.length > 0 ? results[0] : null
}

/**
 * Calculate bounds around a center point
 */
export function calculateBounds(center: Location, radiusKm: number = 100): {
  lamin: number
  lamax: number
  lomin: number
  lomax: number
} {
  // Approximate: 1 degree latitude ≈ 111 km
  // 1 degree longitude ≈ 111 * cos(latitude) km
  // Default radius increased to 100km (54NM) to show many more aircraft
  const latDelta = radiusKm / 111
  const lonDelta = radiusKm / (111 * Math.cos(center.lat * Math.PI / 180))
  
  return {
    lamin: center.lat - latDelta,
    lamax: center.lat + latDelta,
    lomin: center.lon - lonDelta,
    lomax: center.lon + lonDelta,
  }
}

