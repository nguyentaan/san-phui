import type * as THREE from 'three'
import { GEO, MAT } from './materials'

type V3 = [number, number, number]
type LeafMat = 'foliage' | 'foliageDark' | 'foliageLight'

const LEAF_MATS: Record<LeafMat, THREE.Material> = {
  foliage: MAT.foliage,
  foliageDark: MAT.foliageDark,
  foliageLight: MAT.foliageLight,
}

/** Chunky chibi canopy built from faceted icosahedron blobs. */
const CANOPY: Array<[number, number, number, number, number, number, LeafMat]> = [
  [0, 4.5, 0, 1.45, 1.3, 1.35, 'foliage'],
  [-1.35, 4.1, 0.15, 1.15, 0.95, 1.05, 'foliageDark'],
  [1.3, 4.15, 0.1, 1.2, 0.95, 1.1, 'foliage'],
  [-0.65, 5.2, -0.15, 1.05, 0.85, 0.95, 'foliageLight'],
  [0.75, 5.1, 0.1, 1.0, 0.85, 0.95, 'foliage'],
  [0.15, 4.0, 1.15, 1.1, 0.9, 0.95, 'foliageLight'],
  [-0.85, 3.95, 1.05, 0.9, 0.8, 0.8, 'foliage'],
  [0.95, 3.95, -1.05, 0.95, 0.85, 0.9, 'foliageDark'],
  [-1.25, 3.65, -0.75, 0.9, 0.75, 0.85, 'foliageDark'],
  [0.2, 4.8, -1.05, 0.95, 0.8, 0.85, 'foliage'],
  [-1.78, 4.5, -0.35, 0.72, 0.65, 0.75, 'foliageLight'],
  [1.72, 4.55, -0.25, 0.68, 0.62, 0.72, 'foliageLight'],
  [0.45, 3.45, 0.6, 0.7, 0.65, 0.75, 'foliageDark'],
  [-0.55, 4.6, 0.95, 0.8, 0.7, 0.75, 'foliage'],
]

/**
 * Tropical street tree (tropical almond / tamarind style) with a broad leafy crown.
 * The same low-poly component is reused for the hero tree and smaller yard trees.
 */
export function TropicalTree({
  position,
  scale = 1,
  rotation = 0,
  planter = false,
}: {
  position: V3
  scale?: number
  rotation?: number
  planter?: boolean
}) {
  const baseLift = planter ? 0.42 : 0
  return (
    <group position={position} name="tropical-tree">
      {planter && (
        <group name="tree-planter">
          <mesh geometry={GEO.box} material={MAT.planter} position={[0, 0.21, 0]} scale={[2.0, 0.42, 2.0]} castShadow receiveShadow />
          <mesh geometry={GEO.box} material={MAT.soil} position={[0, 0.44, 0]} scale={[1.72, 0.08, 1.72]} />
          {/* low shrubs tucked around the trunk */}
          <mesh geometry={GEO.icoSharp} material={MAT.foliageLight} position={[-0.7, 0.6, 0.62]} scale={[0.32, 0.25, 0.3]} castShadow />
          <mesh geometry={GEO.icoSharp} material={MAT.foliage} position={[0.72, 0.58, 0.58]} scale={[0.3, 0.23, 0.28]} castShadow />
          <mesh geometry={GEO.icoSharp} material={MAT.foliageLight} position={[0.62, 0.6, -0.68]} scale={[0.33, 0.26, 0.3]} castShadow />
          <mesh geometry={GEO.icoSharp} material={MAT.foliageDark} position={[-0.66, 0.58, -0.62]} scale={[0.28, 0.22, 0.28]} castShadow />
        </group>
      )}

      <group position={[0, baseLift, 0]} rotation={[0, rotation, 0]} scale={scale}>
        {/* trunk + flared base */}
        <mesh geometry={GEO.taper} material={MAT.trunk} position={[0, 1.5, 0]} scale={[0.28, 3.0, 0.28]} castShadow />
        <mesh geometry={GEO.coneLow} material={MAT.trunk} position={[-0.2, 0.22, 0.08]} rotation={[0, 0, 0.5]} scale={[0.18, 0.5, 0.18]} />
        <mesh geometry={GEO.coneLow} material={MAT.trunk} position={[0.2, 0.22, -0.06]} rotation={[0, 0, -0.5]} scale={[0.18, 0.5, 0.18]} />
        <mesh geometry={GEO.coneLow} material={MAT.trunk} position={[0.03, 0.2, 0.22]} rotation={[0.5, 0, 0]} scale={[0.16, 0.46, 0.16]} />

        {/* main branches reaching into the crown */}
        <mesh geometry={GEO.taper} material={MAT.trunk} position={[-0.62, 2.95, 0.08]} rotation={[0.08, 0, 0.62]} scale={[0.15, 1.8, 0.15]} castShadow />
        <mesh geometry={GEO.taper} material={MAT.trunk} position={[0.58, 2.9, -0.02]} rotation={[-0.05, 0, -0.58]} scale={[0.14, 1.75, 0.14]} castShadow />
        <mesh geometry={GEO.taper} material={MAT.trunk} position={[0.02, 2.95, -0.42]} rotation={[-0.5, 0, 0]} scale={[0.12, 1.5, 0.12]} castShadow />

        {/* leafy canopy blobs */}
        {CANOPY.map(([x, y, z, sx, sy, sz, mat], i) => (
          <mesh
            key={i}
            geometry={GEO.ico}
            material={LEAF_MATS[mat]}
            position={[x, y, z]}
            scale={[sx, sy, sz]}
            rotation={[0.2 * i, 0.5 * i, 0.1 * i]}
            castShadow
          />
        ))}
      </group>
    </group>
  )
}

/** Potted tropical plant for sidewalks, balconies and shop fronts. */
export function PottedPlant({
  position,
  scale = 1,
  rotation = 0,
  pot = 'terracotta',
}: {
  position: V3
  scale?: number
  rotation?: number
  pot?: 'terracotta' | 'concrete'
}) {
  const potMat = pot === 'terracotta' ? MAT.potTerracotta : MAT.planter
  const leaves: Array<[number, LeafMat]> = [
    [0.0, 'foliage'],
    [1.256, 'foliageLight'],
    [2.513, 'foliage'],
    [3.77, 'foliageLight'],
    [5.026, 'foliageDark'],
  ]
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale} name="potted-plant">
      <mesh geometry={GEO.pot} material={potMat} position={[0, 0.21, 0]} scale={[0.27, 0.42, 0.27]} castShadow />
      <mesh geometry={GEO.cylLow} material={MAT.soil} position={[0, 0.42, 0]} scale={[0.245, 0.03, 0.245]} />
      {/* central stem + fan of broad leaves */}
      <mesh geometry={GEO.cylLow} material={MAT.stem} position={[0, 0.62, 0]} scale={[0.025, 0.42, 0.025]} />
      {leaves.map(([angle, mat], i) => (
        <mesh
          key={i}
          geometry={GEO.ico}
          material={LEAF_MATS[mat]}
          position={[Math.sin(angle) * 0.16, 0.74 + (i % 2) * 0.06, Math.cos(angle) * 0.16]}
          rotation={[0.55, angle, 0]}
          scale={[0.11, 0.3, 0.17]}
          castShadow
        />
      ))}
      <mesh geometry={GEO.ico} material={MAT.foliageLight} position={[0, 0.9, 0]} rotation={[0.15, 0.4, 0.1]} scale={[0.13, 0.34, 0.14]} castShadow />
    </group>
  )
}
