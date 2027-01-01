import type * as THREE from 'three'
import { GEO, MAT } from './materials'
import type { PlasticColor } from './materials'
import { Card } from './Card'
import { SIGN } from './paint'
import { PlasticStool } from './PlasticFurniture'
import { signPlane, type SignName } from './signs'
import { PottedPlant } from './TropicalTree'
import { tetTheme } from '../../../shared/utils/tetTheme'

type V3 = [number, number, number]

/** Reusable sign board: dark backing box + textured front plane. */
export function SignBoard({
  position,
  width,
  height,
  sign,
  rotation = 0,
  backing = MAT.steelDark,
  backingDepth = 0.08,
}: {
  position: V3
  width: number
  height: number
  sign: SignName
  rotation?: number
  backing?: THREE.Material
  backingDepth?: number
}) {
  return (
    <group position={position} rotation={[0, rotation, 0]} name="sign-board">
      <mesh geometry={GEO.box} material={backing} position={[0, 0, -backingDepth / 2]} scale={[width + 0.1, height + 0.1, backingDepth]} castShadow />
      <mesh geometry={signPlane(sign)} material={SIGN} position={[0, 0, 0.008]} scale={[width, height, 1]} />
    </group>
  )
}

/** Large blue venue-name banner on its own steel frame. */
export function VenueBanner({
  position,
  bannerY = 5.45,
  width = 7.4,
  height = 1.85,
  street = false,
}: {
  /** Ground-level centre point of the frame. */
  position: [number, number]
  bannerY?: number
  width?: number
  height?: number
  street?: boolean
}) {
  const [x, z] = position
  const poleTop = bannerY + height / 2 + 0.25
  // Behind the panel, so no post crosses the shop boards beyond it.
  const poleHalf = width / 2 - 0.3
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
      <mesh geometry={signPlane(tetTheme ? 'tetBanner' : street ? 'streetBanner' : 'banner')} material={SIGN} position={[x, bannerY, z - 0.012]} scale={[width, height, 1]} />
      {/* thin top-mounted banner lamps */}
      {([-width * 0.28, width * 0.28] as const).map((lx) => (
        <mesh key={lx} geometry={GEO.box} material={MAT.lampFrame} position={[x + lx, bannerY + height / 2 + 0.14, z + 0.1]} rotation={[0.5, 0, 0]} scale={[0.7, 0.08, 0.14]} />
      ))}
    </group>
  )
}

const SEAT_COLORS: PlasticColor[] = ['blue', 'yellow', 'green', 'blue']

/**
 * Green-and-white striped spectator stand directly under the main banner:
 * concrete step, sheltered awning, a few plastic stools and potted plants.
 */
export function BannerStand({
  position,
}: {
  /** Ground-level centre of the stand. */
  position: [number, number]
}) {
  const [x, z] = position
  const platformTop = 0.2
  const awningW = 9.8
  const awningY = 3.0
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

      {/* striped cloth roof sloping to the pitch, in two widths so the stripes stay narrow, and its scalloped edge */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Card cell="awnGreen" position={[x + s * awningW / 4, awningY, z]} rotation={[-1.43, 0, 0]} width={awningW / 2} height={2.5} shadow />
          <Card cell="awnGreen" position={[x + s * awningW / 4, awningY - 0.36, z + 1.27]} width={awningW / 2} height={0.34} />
        </group>
      ))}
      {/* front and back rails */}
      <mesh geometry={GEO.box} material={MAT.steelDark} position={[x, 2.68, z + 0.95]} scale={[postX * 2 + 0.2, 0.06, 0.06]} />
      <mesh geometry={GEO.box} material={MAT.steelDark} position={[x, 2.94, z - 1.0]} scale={[postX * 2 + 0.2, 0.06, 0.06]} />

      {/* plastic stools under the awning */}
      {SEAT_COLORS.map((color, i) => (
        <PlasticStool key={i} position={[x - 2.6 + i * 1.7, platformTop, z + 0.3]} color={color} scale={1.3} />
      ))}

      {/* potted plants framing the stand */}
      <PottedPlant position={[x - 4.3, platformTop, z + 0.62]} scale={0.78} rotation={0.4} />
      <PottedPlant position={[x + 4.3, platformTop, z + 0.62]} scale={0.78} pot="concrete" rotation={-0.5} />

      <VenueBanner position={[x, z - 0.62]} bannerY={5.35} />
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
