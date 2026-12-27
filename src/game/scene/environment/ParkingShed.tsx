import { GEO, MAT } from './materials'
import type { EnvAssets } from './assets'
import { Motorbike, TrafficCone, type BikeColor } from './Motorbike'
import { SignBoard } from './VenueSignage'

const PARKED_BIKES: Array<{ x: number; z: number; rot: number; color: BikeColor }> = [
  { x: -2.18, z: 0.2, rot: 0.14, color: 'red' },
  { x: -0.76, z: -0.12, rot: -0.1, color: 'blue' },
  { x: 0.68, z: 0.14, rot: 0.08, color: 'white' },
  { x: 2.12, z: -0.08, rot: -0.14, color: 'teal' },
]

/**
 * Covered motorbike parking bay (nhà giữ xe) with green corrugated roof,
 * red-on-white "GIỮ XE" sign, parked scooters and a hanging bulb.
 */
export function ParkingShed({
  position,
  assets,
}: {
  /** Ground-level centre of the shed footprint. */
  position: [number, number]
  assets: EnvAssets
}) {
  const [x, z] = position
  const width = 6.4
  const depth = 4.2
  const frontZ = depth / 2
  const padTop = 0.12

  // single-pitch corrugated roof, high at the back and lower over the entrance
  const tilt = 0.16
  const roofLen = depth + 0.9
  const roofW = width + 0.72
  const eaveFrontY = 3.12
  const eaveFrontZ = frontZ + 0.34
  const roofCenterY = eaveFrontY + Math.sin(tilt) * (roofLen / 2)
  const roofCenterZ = eaveFrontZ - Math.cos(tilt) * (roofLen / 2)
  const roofYAt = (worldZ: number) => roofCenterY - Math.sin(tilt) * (worldZ - roofCenterZ)

  const postXs = [-width / 2 + 0.16, width / 2 - 0.16]
  const zFrontPost = frontZ - 0.18
  const zBackPost = -frontZ + 0.16
  const frontTop = roofYAt(zFrontPost) - 0.05
  const backTop = roofYAt(zBackPost) - 0.05

  return (
    <group position={[x, 0, z]} name="parking-shed">
      {/* concrete slab */}
      <mesh geometry={GEO.box} material={MAT.concreteLight} position={[0, 0.06, 0.08]} scale={[width + 0.5, 0.12, depth + 0.72]} receiveShadow />
      <mesh geometry={GEO.box} material={MAT.concreteDark} position={[0, 0.075, frontZ + 0.47]} scale={[width + 0.5, 0.11, 0.16]} />

      {/* walls: back backdrop + low side walls */}
      <mesh geometry={GEO.box} material={MAT.concreteLight} position={[0, padTop + 0.62, -frontZ + 0.12]} scale={[width, 1.24, 0.16]} castShadow receiveShadow />
      <mesh geometry={GEO.box} material={MAT.wallCream} position={[0, padTop + 1.14, -frontZ + 0.2]} scale={[width - 0.16, 0.14, 0.07]} />
      {([-1, 1] as const).map((s) => (
        <mesh key={s} geometry={GEO.box} material={MAT.concreteLight} position={[s * (width / 2 - 0.08), padTop + 0.33, 0.05]} scale={[0.16, 0.66, depth - 0.3]} castShadow />
      ))}

      {/* steel posts */}
      {postXs.map((px) => (
        <group key={px}>
          <mesh geometry={GEO.box} material={MAT.steelDark} position={[px, padTop + (frontTop - padTop) / 2, zFrontPost]} scale={[0.11, frontTop - padTop, 0.11]} castShadow />
          <mesh geometry={GEO.box} material={MAT.steelDark} position={[px, padTop + (backTop - padTop) / 2, zBackPost]} scale={[0.11, backTop - padTop, 0.11]} castShadow />
        </group>
      ))}
      {/* front / back beams + rafters */}
      <mesh geometry={GEO.box} material={MAT.steelDark} position={[0, frontTop - 0.06, zFrontPost]} scale={[width, 0.12, 0.12]} />
      <mesh geometry={GEO.box} material={MAT.steelDark} position={[0, backTop - 0.06, zBackPost]} scale={[width, 0.12, 0.12]} />
      {postXs.map((px) => (
        <mesh
          key={`rafter-${px}`}
          geometry={GEO.box}
          material={MAT.steelDark}
          position={[px, roofCenterY - 0.12, roofCenterZ]}
          rotation={[tilt, 0, 0]}
          scale={[0.09, 0.12, roofLen]}
        />
      ))}

      {/* green corrugated roof */}
      <mesh
        geometry={GEO.box}
        material={assets.corrugatedGreen}
        position={[0, roofCenterY, roofCenterZ]}
        rotation={[tilt, 0, 0]}
        scale={[roofW, 0.1, roofLen]}
        castShadow
      />
      <mesh geometry={GEO.box} material={MAT.roofDark} position={[0, eaveFrontY - 0.04, eaveFrontZ + 0.02]} scale={[roofW, 0.14, 0.08]} />

      {/* GIỮ XE sign fixed under the front eave */}
      <SignBoard position={[0, 2.68, frontZ + 0.16]} width={2.12} height={0.8} material={assets.parkingSign} backing={MAT.trim} backingDepth={0.08} />

      {/* hanging bulb + warm pool of light */}
      <mesh geometry={GEO.cylLow} material={MAT.steelDark} position={[0, 2.86, 0.55]} scale={[0.014, 0.5, 0.014]} />
      <mesh geometry={GEO.sphere} material={MAT.warmBulb} position={[0, 2.58, 0.55]} scale={[0.085, 0.1, 0.085]} />
      <pointLight position={[0, 2.42, 0.6]} color="#FFD08A" intensity={11} distance={9} decay={2} />

      {/* parked scooters */}
      {PARKED_BIKES.map((bike, i) => (
        <Motorbike key={i} position={[bike.x, padTop, bike.z]} color={bike.color} rotation={bike.rot} scale={0.96} />
      ))}

      {/* traffic cone and plant by the entrance */}
      <TrafficCone position={[width / 2 + 0.32, 0.02, frontZ + 0.5]} />
    </group>
  )
}
