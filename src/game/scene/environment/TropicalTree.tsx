import { Card } from './Card'
import type { CutName } from './cutouts'
import { GEO, MAT } from './materials'

type V3 = [number, number, number]

/** Rounded canopy of overlapping painted leaf clumps: x, y, z, width, height, paint. */
const CANOPY: Array<[number, number, number, number, number, CutName]> = [
  [0.3, 4.2, -0.9, 3.2, 2.7, 'crownDark'],
  [-1.4, 4.1, -0.2, 2.9, 2.5, 'crownDark'],
  [1.4, 4.2, 0, 2.9, 2.5, 'crown'],
  [0, 4.7, 0.2, 3.7, 3.2, 'crown'],
  [-0.6, 5.3, 0.5, 2.7, 2.3, 'crownLight'],
  [0.9, 5.1, 0.6, 2.3, 2.0, 'crown'],
  [0.1, 3.95, 0.9, 2.6, 2.1, 'crownLight'],
]

/**
 * Tropical street tree (tropical almond / tamarind style) with a broad leafy crown.
 * The same component is reused for the hero tree and smaller yard trees.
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
          <Card cell="bush" position={[-0.6, 0.72, 0.7]} width={0.95} height={0.72} />
          <Card cell="bush" position={[0.65, 0.68, 0.64]} width={0.82} height={0.62} flip />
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

        {CANOPY.map(([x, y, z, width, height, cell], i) => (
          <Card key={i} cell={cell} position={[x, y, z]} width={width} height={height} flip={i % 2 === 1} shadow />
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
  return (
    <group position={position} scale={scale} name="potted-plant">
      <mesh geometry={GEO.pot} material={potMat} position={[0, 0.21, 0]} scale={[0.27, 0.42, 0.27]} castShadow />
      <Card cell="bush" position={[0, 0.66, 0.02]} rotation={[0, rotation * 0.4, 0]} width={0.86} height={0.72} flip={rotation < 0} shadow />
      <Card cell="banana" position={[0.02, 0.9, -0.05]} rotation={[0, 0, rotation * 0.3]} width={0.34} height={0.7} />
    </group>
  )
}

/** A banana clump: a few broad blades fanned from the ground. */
export function BananaPlant({ position, scale = 1 }: { position: V3; scale?: number }) {
  return (
    <group position={position} scale={scale} name="banana-plant">
      {[-0.75, -0.32, 0.05, 0.42, 0.82].map((lean, i) => (
        <Card key={i} cell="banana" position={[-Math.sin(lean) * 1.1, Math.cos(lean) * 1.25 + (i % 2) * 0.35, (i % 3) * 0.14]} rotation={[0, 0, lean]} width={1.05} height={2.3 + (i % 2) * 0.5} flip={lean > 0} shadow />
      ))}
    </group>
  )
}

/** An areca palm: a slim ringed trunk and a head of fronds. */
export function ArecaPalm({ position, height = 6 }: { position: V3; height?: number }) {
  return (
    <group position={position} name="areca-palm">
      <mesh geometry={GEO.taper} material={MAT.poleBrown} position={[0, height / 2, 0]} scale={[0.17, height, 0.17]} castShadow />
      {[0.2, 0.34, 0.48, 0.62, 0.76].map((t) => (
        <mesh key={t} geometry={GEO.cylLow} material={MAT.trunk} position={[0, height * t, 0]} scale={[0.175 - t * 0.045, 0.05, 0.175 - t * 0.045]} />
      ))}
      <mesh geometry={GEO.cylLow} material={MAT.stem} position={[0, height, 0]} scale={[0.15, 0.7, 0.15]} />
      {[0.15, 0.85, 1.55, 2.25, 3.0].map((angle, i) => (
        <Card
          key={angle}
          cell="frond"
          position={[Math.cos(angle) * 1.05, height + 0.35 + Math.sin(angle) * 0.85 - 0.1, (i % 2) * 0.2 - 0.1]}
          rotation={[0, 0, angle > Math.PI / 2 ? angle - Math.PI : angle]}
          width={2.4}
          height={1.2}
          flip={angle > Math.PI / 2}
          shadow
        />
      ))}
    </group>
  )
}
