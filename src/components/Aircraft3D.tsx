import { useRef } from 'react'
import { Mesh } from 'three'
import { useFrame } from '@react-three/fiber'
import { AircraftState } from '../types/flight'
import { latLonAltTo3D, headingToRotation } from '../utils/coordinates'

interface Aircraft3DProps {
  aircraft: AircraftState
}

export function Aircraft3D({ aircraft }: Aircraft3DProps) {
  const meshRef = useRef<Mesh>(null)
  
  if (aircraft.latitude === null || aircraft.longitude === null || aircraft.baro_altitude === null) {
    return null
  }
  
  const [x, y, z] = latLonAltTo3D(
    aircraft.latitude,
    aircraft.longitude,
    aircraft.baro_altitude
  )
  
  const rotationY = aircraft.true_track !== null 
    ? headingToRotation(aircraft.true_track)
    : 0
  
  // Subtle rotation animation
  useFrame((state) => {
    if (meshRef.current) {
      // Optional: slight pitch based on vertical rate
      if (aircraft.vertical_rate !== null) {
        const pitch = Math.atan(aircraft.vertical_rate / (aircraft.velocity || 1)) * 0.1
        meshRef.current.rotation.x = pitch
      }
    }
  })
  
  return (
    <group position={[x, y, z]} rotation={[0, rotationY, 0]}>
      {/* Small marker sphere at aircraft position */}
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[100, 8, 8]} />
        <meshStandardMaterial color="#4a9b4a" emissive="#4a9b4a" emissiveIntensity={0.6} />
      </mesh>
      
      <mesh ref={meshRef}>
        {/* Fuselage */}
        <cylinderGeometry args={[15, 15, 80, 8]} />
        <meshStandardMaterial color="#4a9b4a" emissive="#4a9b4a" emissiveIntensity={0.7} />
      </mesh>
      
      {/* Wings */}
      <mesh position={[0, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <boxGeometry args={[150, 3, 25]} />
        <meshStandardMaterial color="#4a9b4a" emissive="#4a9b4a" emissiveIntensity={0.7} />
      </mesh>
      
      {/* Tail */}
      <mesh position={[0, 25, -35]}>
        <boxGeometry args={[8, 40, 12]} />
        <meshStandardMaterial color="#4a9b4a" emissive="#4a9b4a" emissiveIntensity={0.7} />
      </mesh>
      
      {/* Nose cone */}
      <mesh position={[0, 0, 40]}>
        <coneGeometry args={[15, 25, 8]} />
        <meshStandardMaterial color="#4a9b4a" emissive="#4a9b4a" emissiveIntensity={0.7} />
      </mesh>
    </group>
  )
}

