import type * as THREE from 'three'
import { GEO, MAT } from './materials'
import type { EnvAssets } from './assets'
import type { PlasticColor } from './materials'
import { PlasticChair } from './PlasticFurniture'
import { PottedPlant } from './TropicalTree'

type V3 = [number, number, number]

/** Reusable sign board: dark backing box + textured front plane. */
export function SignBoard({
  position,
  width,
  height,
  material,
  rotation = 0,
  backing = MAT.steelDark,
  backingDepth = 0.08,
}: {
  position: V3
  width: number
  height: number
  material: THREE.Material
  rotation?: number
  backing?: THREE.Material
  backingDepth?: number
}) {
  return (
    <group position={position} rotation={[0, rotation, 0]} name="sign-board">
      <mesh geometry={GEO.box} material={backing} position={[0, 0, -backingDepth / 2]} scale={[width + 0.1, height + 0.1, backingDepth]} castShadow />
      <mesh geometry={GEO.plane} material={material} position={[0, 0, 0.008]} scale={[width, height, 1]} />
    </group>
  )
}

/** Large blue "SÂN BÓNG MINI SÀI GÒN" banner on its own steel frame. */
export function VenueBanner({
  position,
  assets,
  bannerY = 5.45,
  width = 7.4,
  height = 1.85,
}: {
  /** Ground-level centre point of the frame. */
  position: [number, number]
  assets: EnvAssets
  bannerY?: number
  width?: number
  height?: number
}) {
  const [x, z] = position
  const poleTop = bannerY + height / 2 + 0.25
  const poleHalf = width / 2 + 0.32
  return (
    <group name="venue-banner">
      {/* steel support frame */}
      {([-poleHalf, poleHalf] as const).map((px) => (
        <group key={px}>
          <mesh geometry={GEO.box} material={MAT.steelDark} position={[x + px, poleTop / 2, z - 0.12]} scale={[0.1, poleTop, 0.1]} castShadow />
          {/* angled rear brace */}
          <mesh
            geometry={GEO.box}
            material={MAT.steelDark}
            position={[x + px, bannerY * 0.42, z - 0.72]}
            rotation={[-0.62, 0, 0]}
            scale={[0.07, 1.75, 0.07]}
          />
          <mesh geometry={GEO.box} material={MAT.concrete} position={[x + px, 0.09, z - 0.12]} scale={[0.42, 0.18, 0.42]} />
        </group>
      ))}
      {/* horizontal rails */}
      <mesh geometry={GEO.box} material={MAT.steelDark} position={[x, bannerY + height / 2 + 0.08, z - 0.14]} scale={[poleHalf * 2 + 0.2, 0.08, 0.08]} />
      <mesh geometry={GEO.box} material={MAT.steelDark} position={[x, bannerY - height / 2 - 0.08, z - 0.14]} scale={[poleHalf * 2 + 0.2, 0.08, 0.08]} />

      {/* banner panel, facing the camera (+Z) */}
      <mesh geometry={GEO.box} material={MAT.bannerBack} position={[x, bannerY, z - 0.07]} scale={[width + 0.12, height + 0.12, 0.1]} castShadow />
      <mesh geometry={GEO.plane} material={assets.banner} position={[x, bannerY, z - 0.012]} scale={[width, height, 1]} />
      {/* thin top-mounted banner lamps */}
      {([-width * 0.28, width * 0.28] as const).map((lx) => (
        <mesh key={lx} geometry={GEO.box} material={MAT.lampFrame} position={[x + lx, bannerY + height / 2 + 0.14, z + 0.1]} rotation={[0.5, 0, 0]} scale={[0.7, 0.08, 0.14]} />
      ))}
    </group>
  )
}

const SEAT_COLORS: PlasticColor[] = ['red', 'red', 'blue', 'red', 'blue', 'red', 'red', 'blue']

/**
 * Green-and-white striped spectator stand directly under the main banner:
 * concrete step, sheltered awning, row of red/blue plastic chairs and potted plants.
 */
export function BannerStand({
  position,
  assets,
}: {
  /** Ground-level centre of the stand. */
  position: [number, number]
  assets: EnvAssets
}) {
  const [x, z] = position
  const platformTop = 0.2
  const awningW = 9.8
  const awningD = 2.5
  const awningY = 3.0
  const tilt = 0.14
  const postX = 4.55

  return (
    <group name="banner-stand">
      {/* raised concrete step */}
      <mesh geometry={GEO.box} material={MAT.concreteLight} position={[x, platformTop / 2, z]} scale={[9.4, platformTop, 2.0]} receiveShadow />
      <mesh geometry={GEO.box} material={MAT.concrete} position={[x, platformTop / 2 - 0.02, z + 1.02]} scale={[9.44, platformTop, 0.08]} />

      {/* awning posts */}
      {([-postX, -1.5, 1.5, postX] as const).map((px) =>
        ([0.95, -1.0] as const).map((pz) => (
          <mesh
            key={`${px}-${pz}`}
            geometry={GEO.box}
            material={MAT.steelDark}
            position={[x + px, (pz > 0 ? 2.72 : 2.98) / 2 + 0.1, z + pz]}
            scale={[0.075, pz > 0 ? 2.72 : 2.98, 0.075]}
          />
        )),
      )}

      {/* striped fabric roof, sloping gently toward the pitch */}
      <mesh geometry={GEO.box} material={assets.awningGreen} position={[x, awningY, z]} rotation={[tilt, 0, 0]} scale={[awningW, 0.07, awningD]} castShadow />
      {/* front valance */}
      <mesh geometry={GEO.box} material={assets.awningGreen} position={[x, awningY - 0.27, z + awningD / 2 + 0.02]} scale={[awningW, 0.24, 0.05]} />
      {/* front and back rails */}
      <mesh geometry={GEO.box} material={MAT.steelDark} position={[x, 2.68, z + 0.95]} scale={[postX * 2 + 0.2, 0.06, 0.06]} />
      <mesh geometry={GEO.box} material={MAT.steelDark} position={[x, 2.94, z - 1.0]} scale={[postX * 2 + 0.2, 0.06, 0.06]} />

      {/* row of plastic chairs under the awning */}
      {SEAT_COLORS.map((color, i) => (
        <PlasticChair key={i} position={[x - 3.35 + i * 0.96, platformTop, z + 0.24]} color={color} rotation={(i % 2 === 0 ? 1 : -1) * 0.04} />
      ))}

      {/* potted plants framing the stand */}
      <PottedPlant position={[x - 4.3, platformTop, z + 0.62]} scale={0.78} rotation={0.4} />
      <PottedPlant position={[x + 4.3, platformTop, z + 0.62]} scale={0.78} pot="concrete" rotation={-0.5} />

      <VenueBanner position={[x, z - 0.62]} assets={assets} bannerY={5.45} />
    </group>
  )
}

/** Vietnamese national flag on a tall steel pole. */
export function FlagPole({
  position,
  flag,
  height = 6.9,
}: {
  position: V3
  flag: THREE.Material
  height?: number
}) {
  return (
    <group position={position} name="flag-pole">
      <mesh geometry={GEO.box} material={MAT.concrete} position={[0, 0.18, 0]} scale={[0.46, 0.36, 0.46]} castShadow />
      <mesh geometry={GEO.taper} material={MAT.steel} position={[0, height / 2, 0]} scale={[0.075, height, 0.075]} castShadow />
      <mesh geometry={GEO.sphere} material={MAT.plasticYellow} position={[0, height + 0.06, 0]} scale={[0.075, 0.075, 0.075]} />
      {/* flag flies to the right of the pole (double-sided material) */}
      <mesh geometry={GEO.plane} material={flag} position={[0.98, height - 0.78, 0]} scale={[1.9, 1.27, 1]} />
    </group>
  )
}
