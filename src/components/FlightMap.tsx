import { useEffect, useState } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Circle, Polyline } from 'react-leaflet'
import L from 'leaflet'
import { AircraftState } from '../types/flight'
import { fetchAircraftStates } from '../services/opensky'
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

// Custom radar blip icon with aircraft shape
const createRadarBlip = (heading: number | null, altitude: number | null) => {
  const alt = altitude !== null ? Math.round(altitude / 100) : 0
  const headingDeg = heading || 0
  
  return L.divIcon({
    className: 'radar-blip',
    html: `
      <div class="blip-container">
        <div class="aircraft-shape" style="transform: rotate(${headingDeg}deg)">
          <svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <!-- Aircraft body (fuselage) -->
            <ellipse cx="12" cy="12" rx="3" ry="8" fill="#4a9b4a" opacity="0.9"/>
            <!-- Wings -->
            <path d="M 2 12 L 8 10 L 8 14 Z" fill="#4a9b4a" opacity="0.9"/>
            <path d="M 16 10 L 22 12 L 16 14 Z" fill="#4a9b4a" opacity="0.9"/>
            <!-- Tail -->
            <path d="M 12 4 L 10 8 L 12 10 L 14 8 Z" fill="#4a9b4a" opacity="0.9"/>
          </svg>
        </div>
        ${alt > 0 ? `<div class="blip-alt">${alt}</div>` : ''}
      </div>
    `,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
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

const SEA_CENTER: [number, number] = [47.4490, -122.3088] // Seattle-Tacoma Airport

// Track position history for each aircraft
type PositionHistory = Map<string, Array<[number, number]>>

const MAX_HISTORY_LENGTH = 20 // Keep last 20 positions per aircraft

export default function FlightMap() {
  const [aircraft, setAircraft] = useState<AircraftState[]>([])
  const [positionHistory, setPositionHistory] = useState<PositionHistory>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const loadAircraft = async () => {
      try {
        setLoading(true)
        const states = await fetchAircraftStates()
        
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

    // Poll every 8 seconds (respecting rate limits)
    const interval = setInterval(loadAircraft, 8000)

    return () => clearInterval(interval)
  }, [])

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
          <span className="status-value">SEA</span>
        </div>
      </div>
      <MapContainer
        center={SEA_CENTER}
        zoom={10}
        style={{ height: '100%', width: '100%' }}
        zoomControl={false}
        attributionControl={false}
      >
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
        />
        <RangeRings center={SEA_CENTER} radius={1852} /> {/* 1 NM = 1852 meters */}
        <CompassRose />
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
        {aircraft.map((ac) => {
          if (ac.latitude === null || ac.longitude === null) return null
          
          return (
            <Marker
              key={ac.icao24}
              position={[ac.latitude, ac.longitude]}
              icon={createRadarBlip(ac.true_track, ac.baro_altitude)}
            >
              <Popup className="atc-popup">
                <div className="aircraft-popup">
                  <div className="popup-header">{ac.callsign || ac.icao24}</div>
                  <div className="popup-row">
                    <span className="popup-label">ICAO:</span>
                    <span className="popup-value">{ac.icao24}</span>
                  </div>
                  <div className="popup-row">
                    <span className="popup-label">ALT:</span>
                    <span className="popup-value">
                      {ac.baro_altitude !== null ? `${Math.round(ac.baro_altitude / 100).toString().padStart(3, '0')}00` : '---'}
                    </span>
                  </div>
                  <div className="popup-row">
                    <span className="popup-label">SPD:</span>
                    <span className="popup-value">
                      {ac.velocity !== null ? Math.round(ac.velocity * 1.944).toString().padStart(3, '0') : '---'}
                    </span>
                  </div>
                  <div className="popup-row">
                    <span className="popup-label">HDG:</span>
                    <span className="popup-value">
                      {ac.true_track !== null ? Math.round(ac.true_track).toString().padStart(3, '0') : '---'}
                    </span>
                  </div>
                  <div className="popup-row">
                    <span className="popup-label">CTRY:</span>
                    <span className="popup-value">{ac.origin_country}</span>
                  </div>
                </div>
              </Popup>
            </Marker>
          )
        })}
      </MapContainer>
      <RadarSweep />
    </div>
  )
}

