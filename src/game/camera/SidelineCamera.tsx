import { useRef } from 'react'
import { PerspectiveCamera } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CAMERA_CONFIG } from '../core/GameConfig'
import { gameRuntime } from '../core/GameRuntime'

const desiredTarget = new THREE.Vector3()

/**
 * Fixed horizontal sideline camera.
 * Sits outside the +Z long sideline and looks across the pitch toward -Z.
 * The pitch plane is XZ (length = X, width = Z) so this is parallel to the sideline
 * and gives an arcade side-view without isometric elevation.
 */
export function SidelineCamera() {
  const cameraRef = useRef<THREE.PerspectiveCamera>(null)
  const currentTarget = useRef(new THREE.Vector3(CAMERA_CONFIG.target.x, CAMERA_CONFIG.target.y, CAMERA_CONFIG.target.z))

  useFrame((_, delta) => {
    const camera = cameraRef.current
    if (!camera) return

    // Drift the aim slightly with the player, but keep framing stable and on the pitch.
    desiredTarget.set(
      CAMERA_CONFIG.target.x + gameRuntime.playerPosition.x * CAMERA_CONFIG.followStrengthX,
      CAMERA_CONFIG.target.y,
      CAMERA_CONFIG.target.z + gameRuntime.playerPosition.z * CAMERA_CONFIG.followStrengthZ,
    )
    currentTarget.current.lerp(desiredTarget, Math.min(1, CAMERA_CONFIG.followLerp * delta))

    camera.position.set(
      CAMERA_CONFIG.position.x + (currentTarget.current.x - CAMERA_CONFIG.target.x),
      CAMERA_CONFIG.position.y,
      CAMERA_CONFIG.position.z + (currentTarget.current.z - CAMERA_CONFIG.target.z),
    )
    camera.lookAt(currentTarget.current)
  })

  return (
    <PerspectiveCamera
      ref={cameraRef}
      makeDefault
      position={[CAMERA_CONFIG.position.x, CAMERA_CONFIG.position.y, CAMERA_CONFIG.position.z]}
      fov={CAMERA_CONFIG.fov}
      near={CAMERA_CONFIG.near}
      far={CAMERA_CONFIG.far}
    />
  )
}
