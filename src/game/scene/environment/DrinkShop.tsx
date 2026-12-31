import { Card } from './Card'
import type { EnvAssets } from './assets'
import { SIZE, SWATCH } from './facades'
import { GEO, MAT } from './materials'
import { cellPlane, FACADE, SIGN } from './paint'
import { Glass, PlasticStool, PlasticTable, type PlasticTableProps } from './PlasticFurniture'
import { signPlane } from './signs'
import { SignBoard } from './VenueSignage'

/** Café tables on the pavement, each with a phin dripping into a glass and an iced coffee. */
const TABLES: Array<Omit<PlasticTableProps, 'position'> & { x: number; dz: number }> = [
  { x: 8.95, dz: 0, color: 'blue', rotation: 0.04 },
  { x: 10.55, dz: -0.05, color: 'red', rotation: -0.06 },
  { x: 12.1, dz: 0.05, color: 'blue', rotation: 0.08 },
]

/**
 * Quán cà phê vỉa hè: a painted counter front, striped awning, hanging plants, a painted menu and low stools
 * around small tables on the pavement.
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

      {/* painted shelves and jars at the back */}
      <mesh geometry={cellPlane(SWATCH.cafe, SIZE)} material={FACADE} position={[0, 1.58, backZ + 0.2]} scale={[width - 0.36, 2.55, 1]} />

      {/* ── COUNTER ─────────────────────────────────────────────────── */}
      <mesh geometry={GEO.box} material={MAT.wood} position={[0, 0.71, counterFrontZ + 0.12]} scale={[width - 0.25, 1.0, 0.62]} castShadow />
      {[-1.62, -0.81, 0, 0.81, 1.62].map((px) => (
        <mesh key={px} geometry={GEO.box} material={MAT.woodLight} position={[px, 0.71, counterFrontZ + 0.44]} scale={[0.05, 0.94, 0.035]} />
      ))}
      <mesh geometry={GEO.box} material={MAT.woodLight} position={[0, 1.25, counterFrontZ + 0.14]} scale={[width + 0.05, 0.09, 0.82]} castShadow />
      {[-1.6, -0.5, 0.35, 1.5].map((px, i) => <Glass key={px} position={[px, 1.3, counterFrontZ + 0.3]} phin={i % 2 === 0} />)}

      {/* ── SIGN, ROOF, AWNING ──────────────────────────────────────── */}
      <mesh geometry={GEO.box} material={MAT.roofDark} position={[0, 3.04, 0]} scale={[width + 0.05, 0.12, depth]} />
      <mesh geometry={GEO.box} material={assets.corrugatedGray} position={[0, roofCenterY, roofCenterZ]} rotation={[roofTilt, 0, 0]} scale={[width + 0.55, 0.09, roofLen]} castShadow />
      <SignBoard position={[0, 3.42, frontZ + 0.3]} width={4.1} height={1.15} sign="cafe" backing={MAT.trimDark} />
      {[-1, 1].map(s => (
        <group key={s}>
          <Card cell="awnOrange" position={[s * width * 0.26, 2.64, frontZ + 0.52]} rotation={[-1.3, 0, 0]} width={width * 0.53} height={1.2} shadow />
          <Card cell="awnOrange" position={[s * width * 0.26, 2.37, frontZ + 1.13]} width={width * 0.53} height={0.28} />
          <mesh geometry={GEO.box} material={MAT.steelDark} position={[s * (width / 2 + 0.06), 1.27, frontZ + 1.06]} scale={[0.06, 2.54, 0.06]} />
        </group>
      ))}

      {/* plants in baskets under the awning */}
      {[-1.9, 0.1, 1.85].map((px, i) => <Card key={px} cell="hanging" position={[px, 2.05 - (i % 2) * 0.1, frontZ + 1.1]} width={0.5} height={0.82} flip={i === 1} />)}

      {/* painted menu on an easel beside the counter */}
      <group position={[-width / 2 + 0.3, 0, frontZ + 0.98]} rotation={[0, 0.14, 0]} name="menu-board">
        <mesh geometry={signPlane('menu')} material={SIGN} position={[0, 0.85, 0.02]} rotation={[-0.12, 0, 0]} scale={[0.78, 1.04, 1]} />
        {[-0.3, 0.3].map(px => <mesh key={px} geometry={GEO.box} material={MAT.wood} position={[px, 0.68, -0.02]} rotation={[-0.12, 0, 0]} scale={[0.06, 1.42, 0.05]} />)}
      </group>
    </group>
  )
}

/** The pavement part of the café, in world space. The row sits just outside the far fence. */
export function CafeTables({ z }: { z: number }) {
  return (
    <group name="cafe-tables">
      {TABLES.map(({ x, dz, ...table }, i) => {
        const tz = z + dz
        return (
          <group key={x}>
            <PlasticTable {...table} position={[x, 0, tz]} radius={0.32} height={0.44} />
            <Glass position={[x - 0.12, 0.47, tz]} phin={i !== 1} />
            <Glass position={[x + 0.14, 0.47, tz + 0.06]} />
          </group>
        )
      })}
      <PlasticStool position={[9.55, 0, z + 0.4]} color="red" rotation={0.3} />
      <PlasticStool position={[12.75, 0, z - 0.1]} color="yellow" rotation={-0.3} />
    </group>
  )
}
