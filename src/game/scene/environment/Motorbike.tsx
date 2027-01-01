import type * as THREE from 'three'
import { GEO, MAT } from './materials'

type V3 = [number, number, number]

export type BikeColor = 'red' | 'blue' | 'white' | 'teal' | 'black'

const BIKE_MATS: Record<BikeColor, THREE.Material> = {
  red: MAT.bikeRed,
  blue: MAT.bikeBlue,
  white: MAT.bikeWhite,
  teal: MAT.bikeTeal,
  black: MAT.bikeBlack,
}

/**
 * Low-poly Vietnamese step-through scooter (Honda Wave / Vision style).
 * Reused in the motorbike parking shed and along the neighbourhood street.
 */
export function Motorbike({
  position,
  color = 'red',
  rotation = 0,
  lean = 0.06,
  scale = 1,
  moving = false,
}: {
  position: V3
  color?: BikeColor
  rotation?: number
  lean?: number
  scale?: number
  moving?: boolean
}) {
  const body = BIKE_MATS[color]
  const wheel = (z: number, key: string) => (
    <group key={key} position={[0, 0.27, z]}>
      <mesh geometry={GEO.cyl} material={MAT.tire} rotation={[0, 0, Math.PI / 2]} scale={[0.27, 0.11, 0.27]} castShadow={!moving} />
      <mesh geometry={GEO.cyl} material={MAT.chrome} rotation={[0, 0, Math.PI / 2]} scale={[0.11, 0.125, 0.11]} />
    </group>
  )

  return (
    <group position={position} rotation={[0, rotation, lean]} scale={scale} name="motorbike">
      {wheel(0.57, 'front-wheel')}
      {wheel(-0.56, 'rear-wheel')}

      {/* rear body + seat */}
      <mesh geometry={GEO.box} material={body} position={[0, 0.55, -0.3]} scale={[0.34, 0.34, 0.62]} castShadow={!moving} />
      <mesh geometry={GEO.box} material={body} position={[0, 0.57, -0.62]} rotation={[-0.28, 0, 0]} scale={[0.3, 0.18, 0.28]} />
      <mesh geometry={GEO.box} material={MAT.seat} position={[0, 0.77, -0.27]} scale={[0.33, 0.1, 0.64]} castShadow={!moving} />

      {/* footboard + front leg shield + front mudguard */}
      <mesh geometry={GEO.box} material={MAT.steelDark} position={[0, 0.37, 0.08]} scale={[0.38, 0.06, 0.5]} />
      <mesh geometry={GEO.box} material={body} position={[0, 0.66, 0.39]} rotation={[-0.18, 0, 0]} scale={[0.4, 0.64, 0.12]} castShadow={!moving} />
      <mesh geometry={GEO.box} material={body} position={[0, 0.57, 0.57]} rotation={[-0.08, 0, 0]} scale={[0.19, 0.11, 0.42]} />

      {/* headlight + handlebar + mirrors */}
      <mesh geometry={GEO.box} material={MAT.steelDark} position={[0, 0.97, 0.45]} scale={[0.3, 0.18, 0.16]} />
      <mesh geometry={GEO.ico} material={MAT.headlight} position={[0, 0.97, 0.53]} scale={[0.11, 0.09, 0.05]} />
      <mesh geometry={GEO.box} material={MAT.steelDark} position={[0, 1.04, 0.32]} scale={[0.64, 0.05, 0.05]} />
      {([-0.27, 0.27] as const).map((x) => (
        <group key={x} position={[x, 1.14, 0.33]}>
          <mesh geometry={GEO.cylLow} material={MAT.steelDark} scale={[0.017, 0.2, 0.017]} rotation={[0, 0, x > 0 ? -0.25 : 0.25]} />
          <mesh geometry={GEO.ico} material={MAT.steelDark} position={[x > 0 ? 0.03 : -0.03, 0.1, 0]} scale={[0.075, 0.055, 0.03]} />
        </group>
      ))}

      {/* exhaust, tail light, plate, kickstand */}
      <mesh geometry={GEO.cylLow} material={MAT.chrome} position={[0.19, 0.29, -0.33]} rotation={[Math.PI / 2, 0, 0]} scale={[0.055, 0.56, 0.055]} />
      <mesh geometry={GEO.box} material={MAT.plasticRed} position={[0, 0.64, -0.63]} scale={[0.2, 0.08, 0.04]} />
      <mesh geometry={GEO.box} material={MAT.plate} position={[0, 0.48, -0.67]} rotation={[-0.16, 0, 0]} scale={[0.22, 0.12, 0.025]} />
      {!moving && <mesh geometry={GEO.box} material={MAT.steelDark} position={[-0.21, 0.16, -0.06]} rotation={[0, 0, 0.38]} scale={[0.03, 0.36, 0.03]} />}
    </group>
  )
}

/** Orange traffic cone used around the parking bay. */
export function TrafficCone({ position, scale = 1 }: { position: V3; scale?: number }) {
  return (
    <group position={position} scale={scale} name="traffic-cone">
      <mesh geometry={GEO.box} material={MAT.coneOrange} position={[0, 0.025, 0]} scale={[0.36, 0.05, 0.36]} />
      <mesh geometry={GEO.coneLow} material={MAT.coneOrange} position={[0, 0.34, 0]} scale={[0.16, 0.58, 0.16]} castShadow />
      <mesh geometry={GEO.coneLow} material={MAT.coneWhite} position={[0, 0.44, 0]} scale={[0.134, 0.18, 0.134]} />
    </group>
  )
}
