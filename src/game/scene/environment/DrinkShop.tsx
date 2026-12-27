import type * as THREE from 'three'
import { GEO, MAT } from './materials'
import type { EnvAssets } from './assets'
import { SignBoard } from './VenueSignage'

const BOTTLE_MATS: THREE.Material[] = [MAT.plasticYellow, MAT.binGreen, MAT.plasticRed, MAT.plate, MAT.plasticBlue, MAT.plasticYellow]

/**
 * Small neighbourhood drink shop (cà phê – giải khát):
 * open wooden counter, glowing interior, coffee machine, bottles, striped awning,
 * hanging bulbs and a chalk menu board.
 */
export function DrinkShop({
  position,
  assets,
}: {
  /** Ground-level centre of the shop footprint. */
  position: [number, number]
  assets: EnvAssets
}) {
  const [x, z] = position
  const width = 4.9
  const depth = 2.5
  const frontZ = depth / 2
  const backZ = -depth / 2

  // sloped corrugated roof + striped awning
  const roofTilt = 0.14
  const roofLen = depth + 0.55
  const roofFrontY = 3.42
  const roofCenterY = roofFrontY + Math.sin(roofTilt) * (roofLen / 2)
  const roofCenterZ = frontZ + 0.18 - Math.cos(roofTilt) * (roofLen / 2)

  const awnTilt = 0.24
  const awnDepth = 1.15
  const awnBackY = 2.82
  const awnCenterY = awnBackY - Math.sin(awnTilt) * (awnDepth / 2)
  const awnCenterZ = frontZ + Math.cos(awnTilt) * (awnDepth / 2) - 0.02
  const awnFrontY = awnBackY - Math.sin(awnTilt) * awnDepth
  const awnFrontZ = frontZ + Math.cos(awnTilt) * awnDepth

  const counterFrontZ = frontZ - 0.26

  return (
    <group position={[x, 0, z]} name="drink-shop">
      {/* ── SHELL (hollow, open toward +Z) ──────────────────────────── */}
      <mesh geometry={GEO.box} material={MAT.concreteLight} position={[0, 0.09, frontZ + 0.18]} scale={[width + 0.3, 0.18, 0.7]} receiveShadow />
      <mesh geometry={GEO.box} material={MAT.concreteDark} position={[0, 0.1, 0]} scale={[width + 0.04, 0.2, depth + 0.04]} receiveShadow />
      {/* back + side walls (2.8 m tall, sitting on the 0.2 m floor) */}
      <mesh geometry={GEO.box} material={MAT.wallYellow} position={[0, 1.6, backZ + 0.09]} scale={[width, 2.8, 0.18]} castShadow receiveShadow />
      {([-1, 1] as const).map((s) => (
        <mesh key={s} geometry={GEO.box} material={MAT.wallYellow} position={[s * (width / 2 - 0.09), 1.6, 0]} scale={[0.18, 2.8, depth]} castShadow receiveShadow />
      ))}

      {/* ── OPEN INTERIOR ───────────────────────────────────────────── */}
      {/* dark reveal frame around the opening */}
      <mesh geometry={GEO.box} material={MAT.shopDark} position={[0, 2.86, frontZ - 0.04]} scale={[width - 0.3, 0.14, 0.13]} />
      {([-1, 1] as const).map((s) => (
        <mesh key={s} geometry={GEO.box} material={MAT.shopDark} position={[s * (width / 2 - 0.22), 1.57, frontZ - 0.04]} scale={[0.1, 2.62, 0.13]} />
      ))}
      {/* warm glowing back wall + shelves */}
      <mesh geometry={GEO.box} material={MAT.shopGlow} position={[0, 1.55, backZ + 0.22]} scale={[width - 0.55, 2.3, 0.06]} />
      {([1.72, 2.24] as const).map((sy) => (
        <mesh key={sy} geometry={GEO.box} material={MAT.wood} position={[0, sy, backZ + 0.42]} scale={[width - 0.7, 0.06, 0.3]} />
      ))}
      {[-1.5, -1.05, -0.6, 0.6, 1.05, 1.5].map((jx, i) => (
        <mesh
          key={jx}
          geometry={GEO.cylLow}
          material={BOTTLE_MATS[i % BOTTLE_MATS.length]}
          position={[jx, 1.92 - (i % 2) * 0.52, backZ + 0.44]}
          scale={[0.085, 0.32, 0.085]}
        />
      ))}
      {/* light inner panels on the side walls */}
      {([-1, 1] as const).map((s) => (
        <mesh key={s} geometry={GEO.box} material={MAT.wallCream} position={[s * (width / 2 - 0.185), 1.55, 0.15]} scale={[0.04, 2.24, depth - 0.55]} />
      ))}

      {/* ── COUNTER ─────────────────────────────────────────────────── */}
      <mesh geometry={GEO.box} material={MAT.wood} position={[0, 0.71, counterFrontZ + 0.12]} scale={[width - 0.25, 1.0, 0.62]} castShadow />
      {([0.46, 0.96] as const).map((sy) => (
        <mesh key={sy} geometry={GEO.box} material={MAT.woodLight} position={[0, sy, counterFrontZ + 0.44]} scale={[width - 0.32, 0.055, 0.035]} />
      ))}
      {[-1.62, -0.81, 0, 0.81, 1.62].map((px) => (
        <mesh key={px} geometry={GEO.box} material={MAT.woodLight} position={[px, 0.71, counterFrontZ + 0.44]} scale={[0.05, 0.94, 0.035]} />
      ))}
      <mesh geometry={GEO.box} material={MAT.woodLight} position={[0, 1.25, counterFrontZ + 0.14]} scale={[width + 0.05, 0.09, 0.82]} castShadow />

      {/* coffee machine + bottles + jars on the counter */}
      <group position={[-1.7, 1.3, counterFrontZ + 0.2]}>
        <mesh geometry={GEO.box} material={MAT.steel} position={[0, 0.23, 0]} scale={[0.5, 0.46, 0.4]} castShadow />
        <mesh geometry={GEO.box} material={MAT.steelDark} position={[0, 0.28, 0.21]} scale={[0.34, 0.14, 0.03]} />
        <mesh geometry={GEO.cylLow} material={MAT.chrome} position={[-0.12, 0.12, 0.2]} scale={[0.045, 0.12, 0.045]} />
        <mesh geometry={GEO.cylLow} material={MAT.plate} position={[0.05, 0.09, 0.21]} scale={[0.065, 0.16, 0.065]} />
      </group>
      {([-0.95, -0.55, -0.15, 0.25, 0.7, 1.05] as const).map((bx, i) => (
        <group key={bx} position={[bx, 1.3, counterFrontZ + 0.12 - (i % 2) * 0.14]}>
          <mesh geometry={GEO.cylLow} material={BOTTLE_MATS[i % BOTTLE_MATS.length]} position={[0, 0.17, 0]} scale={[0.068, 0.34, 0.068]} castShadow />
          <mesh geometry={GEO.cylLow} material={MAT.plate} position={[0, 0.37, 0]} scale={[0.036, 0.08, 0.036]} />
        </group>
      ))}
      <mesh geometry={GEO.cyl} material={MAT.plasticRed} position={[1.62, 1.54, counterFrontZ + 0.16]} scale={[0.14, 0.42, 0.14]} castShadow />
      <mesh geometry={GEO.cyl} material={MAT.plate} position={[1.62, 1.77, counterFrontZ + 0.16]} scale={[0.15, 0.05, 0.15]} />
      <mesh geometry={GEO.box} material={MAT.plasticBlue} position={[1.15, 1.42, counterFrontZ + 0.38]} scale={[0.24, 0.14, 0.2]} />

      {/* ── FASCIA, SIGN, ROOF, AWNING ──────────────────────────────── */}
      <mesh geometry={GEO.box} material={MAT.wallCream} position={[0, 3.2, frontZ - 0.04]} scale={[width + 0.08, 0.66, 0.14]} />
      <mesh geometry={GEO.box} material={MAT.roofDark} position={[0, 3.04, 0]} scale={[width + 0.05, 0.12, depth]} />
      <mesh
        geometry={GEO.box}
        material={assets.corrugatedGray}
        position={[0, roofCenterY, roofCenterZ]}
        rotation={[roofTilt, 0, 0]}
        scale={[width + 0.55, 0.09, roofLen]}
        castShadow
      />
      <SignBoard position={[0, 3.2, frontZ + 0.06]} width={4.3} height={0.82} material={assets.cafeSign} backing={MAT.trimDark} backingDepth={0.08} />

      {/* striped awning */}
      <mesh geometry={GEO.box} material={assets.awningOrange} position={[0, awnCenterY, awnCenterZ]} rotation={[awnTilt, 0, 0]} scale={[width + 0.28, 0.06, awnDepth]} castShadow />
      <mesh geometry={GEO.box} material={assets.awningOrange} position={[0, awnFrontY - 0.13, awnFrontZ]} scale={[width + 0.28, 0.24, 0.045]} />
      {/* slender awning support poles */}
      {([-1, 1] as const).map((s) => (
        <mesh key={s} geometry={GEO.box} material={MAT.steelDark} position={[s * (width / 2 + 0.06), (awnFrontY + 0.16) / 2, awnFrontZ - 0.06]} scale={[0.06, awnFrontY + 0.16, 0.06]} />
      ))}

      {/* hanging warm bulbs under the awning */}
      {([-1.55, 0, 1.55] as const).map((bx) => (
        <group key={bx} position={[bx, 0, frontZ + 0.28]}>
          <mesh geometry={GEO.cylLow} material={MAT.steelDark} position={[0, 2.72, 0]} scale={[0.015, 0.42, 0.015]} />
          <mesh geometry={GEO.sphere} material={MAT.warmBulb} position={[0, 2.5, 0]} scale={[0.075, 0.09, 0.075]} />
        </group>
      ))}

      {/* chalk menu board standing to the left of the counter */}
      <group position={[-width / 2 + 0.58, 0, frontZ + 0.88]} rotation={[0, 0.12, 0]} name="menu-board">
        <group position={[0, 1.02, 0.06]} rotation={[-0.16, 0, 0]}>
          <mesh geometry={GEO.box} material={MAT.woodLight} position={[0, 0, -0.025]} scale={[0.54, 0.8, 0.045]} castShadow />
          <mesh geometry={GEO.plane} material={assets.menuBoard} position={[0, 0, 0.002]} scale={[0.46, 0.7, 1]} />
        </group>
        <mesh geometry={GEO.box} material={MAT.wood} position={[0, 0.94, -0.22]} rotation={[0.22, 0, 0]} scale={[0.54, 0.8, 0.04]} />
        <mesh geometry={GEO.box} material={MAT.wood} position={[0, 0.54, -0.07]} scale={[0.46, 0.05, 0.46]} />
      </group>

      {/* warm glow spilling onto the counter and chairs */}
      <pointLight position={[0, 2.15, frontZ + 0.42]} color="#FFC97F" intensity={12} distance={10} decay={2} />
    </group>
  )
}
