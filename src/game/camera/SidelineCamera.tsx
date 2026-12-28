import { useRef } from 'react'
import { PerspectiveCamera } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CAMERA_CONFIG } from '../core/GameConfig'
import { gameRuntime } from '../core/GameRuntime'

import { match } from '../systems/Match'
import { BroadcastMotion } from './BroadcastMotion'

export function SidelineCamera() {
  const cameraRef = useRef<THREE.PerspectiveCamera>(null)
  const motion = useRef(new BroadcastMotion())

  useFrame((_, delta) => {
    const camera = cameraRef.current
    if (!camera || match.getState().paused) return

    motion.current.update(gameRuntime, delta, !!match.getState().challenge)
    const { target, zoom } = motion.current
    if (Math.abs(camera.zoom - zoom) > 0.0001) {
      camera.zoom = zoom
      camera.updateProjectionMatrix()
    }
    // Move vertically with the filtered target to keep pitch and horizon steady.
    camera.position.set(target.x, CAMERA_CONFIG.position.y + target.y - CAMERA_CONFIG.target.y, CAMERA_CONFIG.position.z + target.z)
    camera.lookAt(target)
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
