import { GEO, MAT } from './materials'

interface FloodlightRigProps {
  /** World position of the pole base. */
  position: [number, number, number]
  /** +1 when the lamps face +Z (far side of pitch), -1 when they face -Z. */
  facing?: 1 | -1
  height?: number
  lit: boolean
}

/** Tall floodlight tower with a 2×2 cluster of LED panels, lit for evening matches. */
export function FloodlightRig({ position, facing = 1, height = 8.6, lit }: FloodlightRigProps) {
  return (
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
              <mesh key={`${x}-${y}`} geometry={GEO.box} material={lit ? MAT.lampLit : MAT.lampWhite} position={[x, y, 0.02]} scale={[0.66, 0.38, 0.07]} />
            )),
          )}
          {/* small top visor */}
          <mesh geometry={GEO.box} material={MAT.lampFrame} position={[0, 0.58, 0.14]} rotation={[0.3, 0, 0]} scale={[1.78, 0.06, 0.42]} />
        </group>
      </group>
    </group>
  )
}
