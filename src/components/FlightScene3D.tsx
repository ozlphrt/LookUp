import { useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls, Grid } from '@react-three/drei'
import { AircraftState } from '../types/flight'
import { fetchAircraftStates } from '../services/opensky'
import { Aircraft3D } from './Aircraft3D'
import './FlightScene3D.css'

// SEA Airport coordinates (origin in 3D space)
const SEA_CENTER = {
  lat: 47.4490,
  lon: -122.3088,
  elevation: 132, // meters
}


export default function FlightScene3D() {
  const [aircraft, setAircraft] = useState<AircraftState[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const loadAircraft = async () => {
      try {
        setLoading(true)
        const states = await fetchAircraftStates()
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

    // Poll every 8 seconds
    const interval = setInterval(loadAircraft, 8000)

    return () => clearInterval(interval)
  }, [])

  return (
    <div className="flight-scene-3d-container">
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
          <span className="status-value">3D</span>
        </div>
        <div className="status-item">
          <span className="status-label">FACILITY:</span>
          <span className="status-value">SEA</span>
        </div>
        {loading && (
          <div className="status-item">
            <span className="status-update">UPDATING...</span>
          </div>
        )}
      </div>
      <Canvas
        camera={{ position: [0, 10000, 0], fov: 60, near: 1, far: 100000 }}
        shadows
        gl={{ antialias: true }}
        dpr={[1, 2]}
      >
        {/* Camera controls - can orbit, zoom, and pan */}
        <OrbitControls
          target={[0, 0, 0]} // Orbit around airport center
          minDistance={1000}
          maxDistance={50000}
          minPolarAngle={0} // Can look straight down
          maxPolarAngle={Math.PI / 2} // Can look horizontally
          enablePan={true}
          enableZoom={true}
          enableRotate={true}
          autoRotate={false}
        />

        {/* Lighting */}
        <ambientLight intensity={0.3} />
        <directionalLight
          position={[10000, 20000, 10000]}
          intensity={0.8}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-far={50000}
          shadow-camera-left={-20000}
          shadow-camera-right={20000}
          shadow-camera-top={20000}
          shadow-camera-bottom={-20000}
        />
        <pointLight position={[0, 1000, 0]} intensity={0.5} />

        {/* Ground grid and reference */}
        <Grid
          args={[50000, 50]}
          cellColor="#4a9b4a"
          cellThickness={1}
          cellSize={1000}
          sectionColor="#3a7a3a"
          sectionThickness={2}
          sectionSize={5000}
          fadeDistance={40000}
          fadeStrength={0.5}
          followCamera={false}
          infiniteGrid={true}
          position={[0, 0, 0]}
        />

        {/* Airport marker at origin - larger and more visible */}
        <mesh position={[0, 0, 0]}>
          <cylinderGeometry args={[200, 200, 20, 32]} />
          <meshStandardMaterial color="#ffaa00" emissive="#ffaa00" emissiveIntensity={0.5} />
        </mesh>
        
        {/* Helper axes for debugging */}
        <axesHelper args={[5000]} />

        {/* Render all aircraft */}
        {aircraft.map((ac) => (
          <Aircraft3D key={ac.icao24} aircraft={ac} />
        ))}

        {/* Fog for depth */}
        <fog attach="fog" args={['#001a00', 5000, 50000]} />
      </Canvas>
    </div>
  )
}

