import type * as THREE from 'three'
import { GEO, MAT, PLASTIC_MATS, type PlasticColor } from './materials'

type V3 = [number, number, number]

/** Low-poly Vietnamese plastic chair (red / blue / yellow / green). */
export function PlasticChair({
  position,
  color = 'red',
  rotation = 0,
  scale = 1,
}: {
  position: V3
  color?: PlasticColor
  rotation?: number
  scale?: number
}) {
  const mat = PLASTIC_MATS[color]
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale} name="plastic-chair">
      {/* seat */}
      <mesh geometry={GEO.box} material={mat} position={[0, 0.43, 0.01]} scale={[0.46, 0.055, 0.44]} castShadow />
      {/* back rest, leaning slightly backwards */}
      <mesh geometry={GEO.box} material={mat} position={[0, 0.68, -0.2]} rotation={[-0.12, 0, 0]} scale={[0.46, 0.46, 0.055]} castShadow />
      {/* legs */}
      {([
        [-0.185, 0.17],
        [0.185, 0.17],
        [-0.185, -0.16],
        [0.185, -0.16],
      ] as const).map(([x, z], i) => (
        <mesh key={i} geometry={GEO.box} material={mat} position={[x, 0.215, z]} scale={[0.05, 0.43, 0.05]} />
      ))}
      {/* arm rests */}
      <mesh geometry={GEO.box} material={mat} position={[-0.235, 0.62, -0.02]} scale={[0.045, 0.045, 0.42]} />
      <mesh geometry={GEO.box} material={mat} position={[0.235, 0.62, -0.02]} scale={[0.045, 0.045, 0.42]} />
      <mesh geometry={GEO.box} material={mat} position={[-0.235, 0.53, 0.17]} scale={[0.04, 0.19, 0.04]} />
      <mesh geometry={GEO.box} material={mat} position={[0.235, 0.53, 0.17]} scale={[0.04, 0.19, 0.04]} />
    </group>
  )
}

/** Low plastic table found at every Vietnamese iced-tea / street-food stall. */
export function PlasticTable({
  position,
  color = 'red',
  rotation = 0,
  scale = 1,
  width = 1.0,
  depth = 0.66,
  height = 0.56,
}: {
  position: V3
  color?: PlasticColor
  rotation?: number
  scale?: number
  width?: number
  depth?: number
  height?: number
}) {
  const mat = PLASTIC_MATS[color]
  const legX = width / 2 - 0.08
  const legZ = depth / 2 - 0.08
  const legH = height - 0.05
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale} name="plastic-table">
      <mesh geometry={GEO.box} material={mat} position={[0, height, 0]} scale={[width, 0.06, depth]} castShadow />
      <mesh geometry={GEO.box} material={mat} position={[0, height - 0.1, 0]} scale={[width - 0.16, 0.05, depth - 0.14]} />
      {([
        [-legX, -legZ],
        [legX, -legZ],
        [-legX, legZ],
        [legX, legZ],
      ] as const).map(([x, z], i) => (
        <mesh key={i} geometry={GEO.box} material={mat} position={[x, legH / 2, z]} scale={[0.055, legH, 0.055]} />
      ))}
    </group>
  )
}

/** Tiny square plastic stool. */
export function PlasticStool({
  position,
  color = 'blue',
  rotation = 0,
  scale = 1,
}: {
  position: V3
  color?: PlasticColor
  rotation?: number
  scale?: number
}) {
  const mat = PLASTIC_MATS[color]
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale}>
      <mesh geometry={GEO.box} material={mat} position={[0, 0.3, 0]} scale={[0.34, 0.055, 0.34]} castShadow />
      {([
        [-0.13, -0.13],
        [0.13, -0.13],
        [-0.13, 0.13],
        [0.13, 0.13],
      ] as const).map(([x, z], i) => (
        <mesh key={i} geometry={GEO.box} material={mat} position={[x, 0.14, z]} scale={[0.05, 0.28, 0.05]} />
      ))}
    </group>
  )
}

/** Public green wheelie bin (thùng rác) found on every Saigon sidewalk. */
export function TrashBin({ position, rotation = 0 }: { position: V3; rotation?: number }) {
  return (
    <group position={position} rotation={[0, rotation, 0]} name="trash-bin">
      <mesh geometry={GEO.box} material={MAT.binGreen} position={[0, 0.4, 0]} scale={[0.52, 0.76, 0.5]} castShadow />
      <mesh geometry={GEO.box} material={MAT.binDark} position={[0, 0.82, -0.02]} rotation={[0.1, 0, 0]} scale={[0.58, 0.09, 0.56]} />
      <mesh geometry={GEO.box} material={MAT.binDark} position={[0, 0.93, -0.22]} scale={[0.34, 0.055, 0.06]} />
      {([-0.2, 0.2] as const).map((x) => (
        <mesh key={x} geometry={GEO.box} material={MAT.binDark} position={[x, 0.17, 0.17]} scale={[0.08, 0.3, 0.2]} />
      ))}
    </group>
  )
}

/** Blue-and-white striped street parasol (dù xếp). */
export function Parasol({
  position,
  canopy,
  rotation = 0,
  scale = 1,
}: {
  position: V3
  canopy: THREE.Material
  rotation?: number
  scale?: number
}) {
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale} name="parasol">
      {/* weighted base */}
      <mesh geometry={GEO.box} material={MAT.concreteDark} position={[0, 0.07, 0]} scale={[0.52, 0.14, 0.52]} castShadow />
      {/* pole */}
      <mesh geometry={GEO.cylLow} material={MAT.steel} position={[0, 1.52, 0]} scale={[0.035, 2.9, 0.035]} />
      {/* striped canopy */}
      <mesh geometry={GEO.cone} material={canopy} position={[0, 2.62, 0]} scale={[1.55, 0.66, 1.55]} castShadow />
      <mesh geometry={GEO.sphere} material={MAT.steel} position={[0, 2.98, 0]} scale={[0.055, 0.055, 0.055]} />
    </group>
  )
}
