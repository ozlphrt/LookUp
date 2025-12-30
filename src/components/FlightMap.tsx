import { useEffect, useState, useRef } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Circle, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import { AircraftState } from '../types/flight'
import { fetchAircraftStates, Bounds } from '../services/opensky'
import { geocodeLocation, calculateBounds, searchAirports, Location } from '../services/geocoding'
import './FlightMap.css'

// Fix Leaflet default icon paths
import icon from 'leaflet/dist/images/marker-icon.png'
import iconShadow from 'leaflet/dist/images/marker-shadow.png'

const DefaultIcon = L.icon({
  iconUrl: icon,
  shadowUrl: iconShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
})

L.Marker.prototype.options.icon = DefaultIcon

// Custom radar blip icon with realistic aircraft shape (top-down view)
const createRadarBlip = (heading: number | null, altitude: number | null) => {
  const alt = altitude !== null ? Math.round(altitude / 100) : 0
  const headingDeg = heading || 0
  
  return L.divIcon({
    className: 'radar-blip',
    html: `
      <div class="blip-container">
        <div class="aircraft-shape" style="transform: rotate(${headingDeg}deg)">
          <svg width="32" height="32" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
            <!-- Main fuselage (body) -->
            <ellipse cx="16" cy="16" rx="2.5" ry="10" fill="#4a9b4a" opacity="0.95"/>
            <!-- Main wings (horizontal) -->
            <ellipse cx="16" cy="16" rx="12" ry="2.5" fill="#4a9b4a" opacity="0.95"/>
            <!-- Wing engines (under wings) -->
            <circle cx="8" cy="16" r="1.5" fill="#4a9b4a" opacity="0.95"/>
            <circle cx="24" cy="16" r="1.5" fill="#4a9b4a" opacity="0.95"/>
            <!-- Tail section (vertical stabilizer) -->
            <path d="M 16 6 L 14 10 L 16 12 L 18 10 Z" fill="#4a9b4a" opacity="0.95"/>
            <!-- Horizontal stabilizers (tail) -->
            <ellipse cx="16" cy="6" rx="4" ry="1" fill="#4a9b4a" opacity="0.95"/>
            <!-- Nose cone -->
            <ellipse cx="16" cy="26" rx="2" ry="3" fill="#4a9b4a" opacity="0.95"/>
          </svg>
        </div>
        ${alt > 0 ? `<div class="blip-alt">${alt}</div>` : ''}
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  })
}

// Range rings component
function RangeRings({ center, radius }: { center: [number, number], radius: number }) {
  const rings = [1, 2, 3, 4, 5] // 5, 10, 15, 20, 25 NM rings
  
  return (
    <>
      {rings.map((ring) => (
        <Circle
          key={ring}
          center={center}
          radius={ring * radius}
          pathOptions={{
            color: '#4a9b4a',
            fill: false,
            weight: 1,
            opacity: 0.3,
            dashArray: '5,5',
          }}
        />
      ))}
    </>
  )
}

// Compass rose component
function CompassRose() {
  const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
  
  return (
    <div className="compass-rose">
      {directions.map((dir, i) => (
        <div
          key={dir}
          className="compass-direction"
          style={{
            transform: `rotate(${i * 45}deg)`,
          }}
        >
          <span>{dir}</span>
        </div>
      ))}
    </div>
  )
}

// Radar sweep overlay
function RadarSweep() {
  const [angle, setAngle] = useState(0)

  useEffect(() => {
    const interval = setInterval(() => {
      setAngle((prev) => (prev + 2) % 360)
    }, 50) // Smooth sweep animation

    return () => clearInterval(interval)
  }, [])

  return (
    <div
      className="radar-sweep"
      style={{
        transform: `rotate(${angle}deg)`,
      }}
    />
  )
}

// Default center - will be updated when user searches
const DEFAULT_CENTER: [number, number] = [47.4490, -122.3088] // Seattle-Tacoma Airport

// Track position history for each aircraft
type PositionHistory = Map<string, Array<[number, number]>>

const MAX_HISTORY_LENGTH = 20 // Keep last 20 positions per aircraft

// Interpolation state for smooth movement
interface InterpolatedAircraft extends AircraftState {
  interpolatedLatitude: number
  interpolatedLongitude: number
  interpolatedAltitude: number | null
  interpolatedHeading: number | null
}

// Timing orchestration: interpolation should complete just as new data arrives
// Using 20 seconds for good balance - allows larger bounds while staying well under rate limits
// 20 seconds = 3 requests/minute (30% of 10 req/min limit) - plenty of headroom
const POLL_INTERVAL = 20000 // 20 seconds between data pulls
const INTERPOLATION_DURATION = 20000 // Match poll interval - aircraft arrives at target when new data ready

export default function FlightMap() {
  const [aircraft, setAircraft] = useState<AircraftState[]>([])
  const [interpolatedAircraft, setInterpolatedAircraft] = useState<InterpolatedAircraft[]>([])
  const [positionHistory, setPositionHistory] = useState<PositionHistory>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [mapCenter, setMapCenter] = useState<[number, number]>(DEFAULT_CENTER)
  const [searchQuery, setSearchQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [currentLocation, setCurrentLocation] = useState('SEA')
  const [airportResults, setAirportResults] = useState<Location[]>([])
  const [showAirportList, setShowAirportList] = useState(false)
  const [selectedAircraft, setSelectedAircraft] = useState<InterpolatedAircraft | null>(null)
  
  // Store previous state for interpolation
  const previousAircraftRef = useRef<Map<string, AircraftState>>(new Map())
  const lastUpdateTimeRef = useRef<number>(Date.now())
  const interpolatedAircraftRef = useRef<InterpolatedAircraft[]>([])
  const targetAircraftRef = useRef<AircraftState[]>([]) // Target positions to interpolate towards
  const boundsRef = useRef<Bounds | null>(null)
  
  // Initialize default bounds - expanded to 100km radius for more aircraft
  useEffect(() => {
    if (!boundsRef.current) {
      boundsRef.current = calculateBounds(
        { lat: DEFAULT_CENTER[0], lon: DEFAULT_CENTER[1], name: 'Seattle-Tacoma' },
        100 // 100km radius (54NM) - shows many more aircraft
      )
    }
  }, [])
  
  // Map center updater component
  function MapCenterUpdater({ center }: { center: [number, number] }) {
    const map = useMap()
    useEffect(() => {
      map.setView(center, map.getZoom())
    }, [center, map])
    return null
  }
  
  // Select location handler
  const selectLocation = (location: Location) => {
    setMapCenter([location.lat, location.lon])
    const shortName = location.name.length > 12 ? location.name.substring(0, 12) : location.name
    setCurrentLocation(shortName)
    // Use 100km radius (54NM) to show many more aircraft
    boundsRef.current = calculateBounds(location, 100)
    // Clear aircraft and reload for new area
    setAircraft([])
    setInterpolatedAircraft([])
    previousAircraftRef.current.clear()
    targetAircraftRef.current = []
    setPositionHistory(new Map())
    setError(null)
  }

  useEffect(() => {
    const loadAircraft = async () => {
      try {
        setLoading(true)
        const states = await fetchAircraftStates(boundsRef.current || undefined)
        
        // Update position history
        setPositionHistory((prevHistory) => {
          const newHistory = new Map(prevHistory)
          
          states.forEach((ac) => {
            if (ac.latitude !== null && ac.longitude !== null) {
              const key = ac.icao24
              const currentHistory = newHistory.get(key) || []
              const newPosition: [number, number] = [ac.latitude, ac.longitude]
              
              // Only add if position changed significantly (avoid duplicate points)
              const lastPos = currentHistory[currentHistory.length - 1]
              if (!lastPos || 
                  Math.abs(lastPos[0] - newPosition[0]) > 0.0001 || 
                  Math.abs(lastPos[1] - newPosition[1]) > 0.0001) {
                // Add new position, remove oldest if exceeds max length
                const updatedHistory = [...currentHistory, newPosition]
                if (updatedHistory.length > MAX_HISTORY_LENGTH) {
                  updatedHistory.shift()
                }
                
                newHistory.set(key, updatedHistory)
              }
            }
          })
          
          // Remove history for aircraft that are no longer present
          const currentIcao24s = new Set(states.map(ac => ac.icao24))
          for (const [icao24] of newHistory) {
            if (!currentIcao24s.has(icao24)) {
              newHistory.delete(icao24)
            }
          }
          
          return newHistory
        })
        
        // For continuous motion: capture current interpolated position as new "previous"
        // and set new data as target, creating seamless transition
        const currentInterpolated = interpolatedAircraftRef.current.length > 0 
          ? interpolatedAircraftRef.current 
          : aircraft.map(ac => ({
              ...ac,
              interpolatedLatitude: ac.latitude ?? 0,
              interpolatedLongitude: ac.longitude ?? 0,
              interpolatedAltitude: ac.baro_altitude,
              interpolatedHeading: ac.true_track,
            }))
        
        // Update previous state to current interpolated positions (where aircraft are RIGHT NOW)
        const newPreviousMap = new Map<string, AircraftState>()
        currentInterpolated.forEach(ac => {
          newPreviousMap.set(ac.icao24, {
            ...ac,
            latitude: ac.interpolatedLatitude,
            longitude: ac.interpolatedLongitude,
            baro_altitude: ac.interpolatedAltitude,
            true_track: ac.interpolatedHeading,
          })
        })
        previousAircraftRef.current = newPreviousMap
        
        // Update target to new data (where we want to go)
        targetAircraftRef.current = states
        
        // Always reset timer when new data arrives - interpolation will smoothly continue
        // from current position to new target
        lastUpdateTimeRef.current = Date.now()
        
        // Update aircraft state
        setAircraft(states)
        
        setError(null)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load aircraft data')
        console.error(err)
      } finally {
        setLoading(false)
      }
    }

    // Initial load
    loadAircraft()

    // Poll every 20 seconds (well under rate limits, allows larger bounds)
    const interval = setInterval(loadAircraft, POLL_INTERVAL)

    return () => clearInterval(interval)
  }, [])

  // Smooth interpolation between data pulls
  useEffect(() => {
    let animationFrameId: number
    
    const interpolate = () => {
      const now = Date.now()
      const timeSinceUpdate = now - lastUpdateTimeRef.current
      
      // Use target aircraft if available, otherwise use current aircraft
      const targetAircraft = targetAircraftRef.current.length > 0 
        ? targetAircraftRef.current 
        : aircraft
      
      if (targetAircraft.length === 0) {
        animationFrameId = requestAnimationFrame(interpolate)
        return
      }
      
      // Calculate progress - allow slight overshoot (1.0+) for seamless continuation
      // This ensures aircraft keeps moving even if new data is slightly delayed
      const progress = timeSinceUpdate / INTERPOLATION_DURATION
      
      const interpolated: InterpolatedAircraft[] = targetAircraft.map(ac => {
        const previous = previousAircraftRef.current.get(ac.icao24)
        
        // If no previous state, use current state (first load)
        if (!previous) {
          return {
            ...ac,
            interpolatedLatitude: ac.latitude ?? 0,
            interpolatedLongitude: ac.longitude ?? 0,
            interpolatedAltitude: ac.baro_altitude,
            interpolatedHeading: ac.true_track,
          }
        }
        
        // Get previous and target positions
        const prevLat = previous.latitude ?? 0
        const prevLon = previous.longitude ?? 0
        const targetLat = ac.latitude ?? prevLat
        const targetLon = ac.longitude ?? prevLon
        
        // Calculate distance to travel
        const latDiff = targetLat - prevLat
        const lonDiff = targetLon - prevLon
        const distance = Math.sqrt(latDiff * latDiff + lonDiff * lonDiff)
        
        // If distance is very small, use linear interpolation
        // Otherwise use easing for smooth motion
        let easedProgress: number
        if (distance < 0.001) {
          // Very small movement - linear interpolation
          easedProgress = Math.min(progress, 1)
        } else {
          // Use smooth easing function (ease-in-out cubic)
          // Clamp progress to 1.0 for normal interpolation, but allow slight overshoot
          const clampedProgress = Math.min(progress, 1.0)
          easedProgress = clampedProgress < 0.5
            ? 4 * clampedProgress * clampedProgress * clampedProgress
            : 1 - Math.pow(-2 * clampedProgress + 2, 3) / 2
          
          // If progress > 1.0 and new data hasn't arrived, continue moving at constant velocity
          // This prevents stopping when interpolation completes before new data
          if (progress > 1.0 && timeSinceUpdate < INTERPOLATION_DURATION * 1.2) {
            // Extrapolate based on velocity (continue in same direction)
            const velocity = distance / INTERPOLATION_DURATION // degrees per ms
            const extraTime = timeSinceUpdate - INTERPOLATION_DURATION
            const extraDistance = velocity * extraTime
            const totalDistance = distance + extraDistance
            easedProgress = 1 + (extraDistance / distance) * 0.1 // Small extrapolation factor
          }
        }
        
        // Interpolate position
        const interpolatedLat = prevLat + (targetLat - prevLat) * easedProgress
        const interpolatedLon = prevLon + (targetLon - prevLon) * easedProgress
        
        // Interpolate altitude
        const prevAlt = previous.baro_altitude ?? 0
        const targetAlt = ac.baro_altitude ?? prevAlt
        const altEasedProgress = Math.min(progress, 1.0) < 0.5
          ? 4 * Math.min(progress, 1.0) * Math.min(progress, 1.0) * Math.min(progress, 1.0)
          : 1 - Math.pow(-2 * Math.min(progress, 1.0) + 2, 3) / 2
        const interpolatedAlt = prevAlt + (targetAlt - prevAlt) * altEasedProgress
        
        // Interpolate heading (handle 360° wrap-around)
        let prevHeading = previous.true_track ?? 0
        let targetHeading = ac.true_track ?? prevHeading
        let headingDiff = targetHeading - prevHeading
        
        // Handle shortest rotation path
        if (headingDiff > 180) headingDiff -= 360
        if (headingDiff < -180) headingDiff += 360
        
        const headingEasedProgress = Math.min(progress, 1.0) < 0.5
          ? 4 * Math.min(progress, 1.0) * Math.min(progress, 1.0) * Math.min(progress, 1.0)
          : 1 - Math.pow(-2 * Math.min(progress, 1.0) + 2, 3) / 2
        const interpolatedHeading = prevHeading + headingDiff * headingEasedProgress
        
        return {
          ...ac,
          interpolatedLatitude: interpolatedLat,
          interpolatedLongitude: interpolatedLon,
          interpolatedAltitude: interpolatedAlt,
          interpolatedHeading: interpolatedHeading,
        }
      })
      
      setInterpolatedAircraft(interpolated)
      interpolatedAircraftRef.current = interpolated // Keep ref in sync
      
      // Continue animation loop
      animationFrameId = requestAnimationFrame(interpolate)
    }
    
    // Start animation loop
    animationFrameId = requestAnimationFrame(interpolate)
    
    return () => {
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId)
      }
    }
  }, [aircraft])

  return (
    <div className="flight-map-container">
      {loading && aircraft.length === 0 && (
        <div className="loading-overlay">
          <div className="loading-spinner">Loading flights...</div>
        </div>
      )}
      {error && (
        <div className="error-overlay">
          <div className="error-message">Error: {error}</div>
        </div>
      )}
      <div className="atc-status-bar">
        <div className="status-item">
          <span className="status-label">ACFT:</span>
          <span className="status-value">{aircraft.length.toString().padStart(3, '0')}</span>
        </div>
        <div className="status-item">
          <span className="status-label">MODE:</span>
          <span className="status-value">RADAR</span>
        </div>
        <div className="status-item">
          <span className="status-label">RANGE:</span>
          <span className="status-value">25NM</span>
        </div>
        {loading && (
          <div className="status-item">
            <span className="status-update">UPDATING...</span>
          </div>
        )}
        <div className="status-item">
          <span className="status-label">FACILITY:</span>
          <span className="status-value">{currentLocation}</span>
        </div>
      </div>
      <div className="location-search">
        <input
          type="text"
          placeholder="Enter city or airport code (e.g., JFK, LAX, London)"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={async (e) => {
            if (e.key === 'Enter' && searchQuery.trim()) {
              setSearching(true)
              setError(null)
              const location = await geocodeLocation(searchQuery.trim())
              if (location) {
                setMapCenter([location.lat, location.lon])
                setCurrentLocation(location.name.length > 12 ? location.name.substring(0, 12) : location.name)
                // Use 100km radius (54NM) to show many more aircraft
    boundsRef.current = calculateBounds(location, 100)
                // Clear aircraft and reload for new area
                setAircraft([])
                setInterpolatedAircraft([])
                previousAircraftRef.current.clear()
                targetAircraftRef.current = []
                setPositionHistory(new Map())
              } else {
                setError('Location not found. Try a city name or airport code.')
              }
              setSearching(false)
            }
          }}
          disabled={searching}
        />
        {searching && <span className="search-loading">Searching...</span>}
      </div>
      <MapContainer
        center={mapCenter}
        zoom={10}
        style={{ height: '100%', width: '100%' }}
        zoomControl={false}
        attributionControl={false}
        dragging={true}
        touchZoom={true}
        doubleClickZoom={true}
        scrollWheelZoom={true}
        boxZoom={true}
        keyboard={true}
      >
        <MapCenterUpdater center={mapCenter} />
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
        />
        <RangeRings center={mapCenter} radius={1852} /> {/* 1 NM = 1852 meters */}
        {/* Draw tracking lines */}
        {Array.from(positionHistory.entries()).map(([icao24, positions]) => {
          if (positions.length < 2) return null
          
          return (
            <Polyline
              key={`trail-${icao24}`}
              positions={positions}
              pathOptions={{
                color: '#4a9b4a',
                weight: 1.5,
                opacity: 0.4,
                dashArray: '3,3',
              }}
            />
          )
        })}
        {interpolatedAircraft.map((ac) => {
          if (ac.interpolatedLatitude === null || ac.interpolatedLongitude === null) return null
          
          return (
            <Marker
              key={ac.icao24}
              position={[ac.interpolatedLatitude, ac.interpolatedLongitude]}
              icon={createRadarBlip(ac.interpolatedHeading, ac.interpolatedAltitude)}
              eventHandlers={{
                click: (e) => {
                  if (e.originalEvent) {
                    e.originalEvent.stopPropagation()
                    e.originalEvent.preventDefault()
                  }
                  setSelectedAircraft(ac)
                },
                mousedown: (e) => {
                  if (e.originalEvent) {
                    e.originalEvent.stopPropagation()
                  }
                },
                touchstart: (e) => {
                  if (e.originalEvent) {
                    e.originalEvent.stopPropagation()
                  }
                },
                touchend: (e) => {
                  if (e.originalEvent) {
                    e.originalEvent.stopPropagation()
                    e.originalEvent.preventDefault()
                  }
                  setSelectedAircraft(ac)
                },
              }}
            />
          )
        })}
      </MapContainer>
      <RadarSweep />
      
      {/* Aircraft Details Panel */}
      {selectedAircraft && (
        <div className="aircraft-details-panel">
          <div className="details-header">
            <div className="details-title">{selectedAircraft.callsign || selectedAircraft.icao24}</div>
            <button 
              className="details-close"
              onClick={() => setSelectedAircraft(null)}
            >
              ×
            </button>
          </div>
          <div className="details-content">
            <div className="details-section">
              <div className="details-row">
                <span className="details-label">ICAO24:</span>
                <span className="details-value">{selectedAircraft.icao24}</span>
              </div>
              <div className="details-row">
                <span className="details-label">CALLSIGN:</span>
                <span className="details-value">{selectedAircraft.callsign || '---'}</span>
              </div>
              <div className="details-row">
                <span className="details-label">ORIGIN:</span>
                <span className="details-value">{selectedAircraft.origin_country}</span>
              </div>
            </div>
            
            <div className="details-section">
              <div className="details-row">
                <span className="details-label">ALTITUDE:</span>
                <span className="details-value">
                  {selectedAircraft.interpolatedAltitude !== null 
                    ? `${Math.round(selectedAircraft.interpolatedAltitude).toLocaleString()} ft`
                    : '---'}
                </span>
              </div>
              <div className="details-row">
                <span className="details-label">SPEED:</span>
                <span className="details-value">
                  {selectedAircraft.velocity !== null 
                    ? `${Math.round(selectedAircraft.velocity * 1.944).toLocaleString()} kts`
                    : '---'}
                </span>
              </div>
              <div className="details-row">
                <span className="details-label">HEADING:</span>
                <span className="details-value">
                  {selectedAircraft.interpolatedHeading !== null 
                    ? `${Math.round(selectedAircraft.interpolatedHeading).toString().padStart(3, '0')}°`
                    : '---'}
                </span>
              </div>
              <div className="details-row">
                <span className="details-label">VERT RATE:</span>
                <span className="details-value">
                  {selectedAircraft.vertical_rate !== null 
                    ? `${selectedAircraft.vertical_rate > 0 ? '+' : ''}${Math.round(selectedAircraft.vertical_rate * 196.85)} fpm`
                    : '---'}
                </span>
              </div>
            </div>
            
            <div className="details-section">
              <div className="details-row">
                <span className="details-label">POSITION:</span>
                <span className="details-value">
                  {selectedAircraft.interpolatedLatitude.toFixed(4)}°, {selectedAircraft.interpolatedLongitude.toFixed(4)}°
                </span>
              </div>
              <div className="details-row">
                <span className="details-label">SQUAWK:</span>
                <span className="details-value">{selectedAircraft.squawk || '---'}</span>
              </div>
              <div className="details-row">
                <span className="details-label">ON GROUND:</span>
                <span className="details-value">{selectedAircraft.on_ground ? 'YES' : 'NO'}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

