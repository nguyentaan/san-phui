import { useMemo } from 'react'
import * as THREE from 'three'
import { GEO, MAT } from './materials'

interface FloodlightRigProps {
  /** World position of the pole base. */
  position: [number, number, number]
  /** World position the lamp cluster aims at. */
  aim: [number, number, number]
  color: string
  intensity: number
  /** +1 when the lamps face +Z (far side of pitch), -1 when they face -Z. */
  facing?: 1 | -1
  castShadow?: boolean
  height?: number
}

/**
 * Tall floodlight tower with a 2×2 cluster of warm-white LED panels.
 * Four of these ring the pitch; only the far pair face the camera.
 */
export function FloodlightRig({
  position,
  aim,
  color,
  intensity,
  facing = 1,
  castShadow = false,
  height = 8.6,
}: FloodlightRigProps) {
  const target = useMemo(() => new THREE.Object3D(), [])

  return (
    <>
      {/* Target lives at environment root so its position is a world coordinate. */}
      <primitive object={target} position={aim} />
      <group position={position} name="floodlight-rig">
        {/* concrete footing */}
        <mesh geometry={GEO.box} material={MAT.concrete} position={[0, 0.18, 0]} scale={[0.72, 0.36, 0.72]} castShadow receiveShadow />
        <mesh geometry={GEO.box} material={MAT.steelDark} position={[0, 0.42, 0]} scale={[0.44, 0.14, 0.44]} />

        {/* tapered steel mast */}
        <mesh geometry={GEO.taper} material={MAT.steelDark} position={[0, height / 2, 0]} scale={[0.17, height, 0.17]} castShadow />
        <mesh geometry={GEO.cylLow} material={MAT.steel} position={[0, height - 1.2, 0]} scale={[0.19, 0.12, 0.19]} />

        {/* rotating lamp head */}
        <group position={[0, height + 0.04, 0.06]} rotation={[0, facing === 1 ? 0 : Math.PI, 0]}>
          <mesh geometry={GEO.box} material={MAT.lampFrame} position={[0, 0.06, 0]} scale={[0.14, 0.62, 0.16]} />
          <group position={[0, 0.7, 0.28]} rotation={[0.48, 0, 0]}>
            {/* backing frame */}
            <mesh geometry={GEO.box} material={MAT.lampFrame} position={[0, 0, -0.08]} scale={[1.62, 1.08, 0.16]} castShadow />
            {/* 2 × 2 LED panels */}
            {([-0.38, 0.38] as const).map((x) =>
              ([-0.25, 0.25] as const).map((y) => (
                <mesh key={`${x}-${y}`} geometry={GEO.box} material={MAT.lampWhite} position={[x, y, 0.02]} scale={[0.66, 0.38, 0.07]} />
              )),
            )}
            {/* small top visor */}
            <mesh geometry={GEO.box} material={MAT.lampFrame} position={[0, 0.58, 0.14]} rotation={[0.3, 0, 0]} scale={[1.78, 0.06, 0.42]} />
          </group>
        </group>

        {intensity > 0 && (
          <spotLight
            position={[0, height + 0.5, facing === 1 ? 0.3 : -0.3]}
            target={target}
            color={color}
            intensity={intensity}
            angle={0.8}
            penumbra={0.65}
            distance={64}
            decay={1.15}
            castShadow={castShadow}
            shadow-mapSize={[1024, 1024]}
            shadow-bias={-0.0004}
          />
        )}
      </group>
    </>
  )
}
