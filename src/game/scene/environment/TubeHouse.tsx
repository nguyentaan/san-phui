import type * as THREE from 'three'
import { GEO, MAT } from './materials'
import { SignBoard } from './VenueSignage'

type V3 = [number, number, number]

const GROUND_H = 3.25
const FLOOR_H = 2.85
const PARAPET_H = 0.38

/** Reusable framed window used on front and side façades. */
function FacadeWindow({
  position,
  rotationY = 0,
  width,
  height,
  glass,
  frame,
  sill = true,
  mullion = true,
}: {
  position: V3
  rotationY?: number
  width: number
  height: number
  glass: THREE.Material
  frame: THREE.Material
  sill?: boolean
  mullion?: boolean
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* frame backing: the extra 0.14 m reads as a window surround */}
      <mesh geometry={GEO.box} material={frame} position={[0, 0, -0.018]} scale={[width + 0.14, height + 0.14, 0.07]} />
      <mesh geometry={GEO.plane} material={glass} position={[0, 0, 0.024]} scale={[width, height, 1]} />
      {mullion && <mesh geometry={GEO.box} material={frame} position={[0, 0, 0.03]} scale={[0.055, height, 0.035]} />}
      {sill && <mesh geometry={GEO.box} material={MAT.trim} position={[0, -height / 2 - 0.11, 0.045]} scale={[width + 0.3, 0.08, 0.16]} />}
    </group>
  )
}

function windowGlass(seed: number, floor: number, index: number, salt = 0): THREE.Material {
  const m = (seed * 11 + floor * 7 + index * 5 + salt) % 10
  if (m < 4) return MAT.windowLit
  if (m < 6) return MAT.windowWarm
  return MAT.windowDim
}

export interface TubeHouseProps {
  /** Ground-level centre of the house footprint. */
  position: V3
  width: number
  depth?: number
  /** Total storeys including ground floor. */
  floors: number
  wall: THREE.Material
  seed?: number
  variant?: 0 | 1 | 2
  roof?: 'flat' | 'corrugated'
  roofSheet?: THREE.Material
  /** Striped fabric or metal rain awning above the ground floor. */
  awning?: THREE.Material | null
  awningDepth?: number
  signMaterial?: THREE.Material | null
  /** width / height ratio of the sign face. */
  signAspect?: number
  /** Rooftop water tank material; pass null to omit. */
  tank?: THREE.Material | null
  /** Add windows on one gable wall facing along X (-1 = -X, +1 = +X). */
  side?: -1 | 0 | 1
  detail?: 'full' | 'lite'
  balcony?: boolean
  /** Open glowing shopfront (tạp hóa / tiệm) instead of roller shutter. */
  shopfront?: boolean
  groundDoor?: 'shutter' | 'wood'
}

/**
 * Low-rise Vietnamese tube house (nhà ống) with plastered façade, roller shutter
 * or lit shopfront, framed windows, balconies, AC units, rain awning and a rooftop
 * water tank. Reused with different seeds / palettes for the whole neighbourhood.
 */
export function TubeHouse({
  position,
  width,
  depth = 5.2,
  floors,
  wall,
  seed = 1,
  variant = (seed % 3) as 0 | 1 | 2,
  roof = 'flat',
  roofSheet,
  awning = null,
  awningDepth = 1.3,
  signMaterial = null,
  signAspect = 3.69,
  tank = MAT.tankBlue,
  side = 0,
  detail = 'full',
  balcony = false,
  shopfront = false,
  groundDoor = 'shutter',
}: TubeHouseProps) {
  const totalH = GROUND_H + (floors - 1) * FLOOR_H
  const frontZ = depth / 2
  const lite = detail === 'lite'
  const frameMat = variant === 2 ? MAT.trim : MAT.trimDark

  // Ground-floor door / shopfront opening
  const doorW = Math.min(2.5, width * 0.46)
  const doorH = 2.45
  const doorX = (variant === 1 ? 1 : -1) * width * 0.1
  const shopW = width * 0.72
  const shopH = 2.2

  // Rain awning geometry (sloping gently toward the street)
  const awnTilt = 0.27
  const awnCenterY = 3.35 - Math.sin(awnTilt) * (awningDepth / 2)
  const awnCenterZ = frontZ + Math.cos(awnTilt) * (awningDepth / 2) - 0.02

  // Sign above the awning, below the first-floor windows
  const signH = Math.min(0.68, signAspect > 0 ? (width * 0.84) / signAspect : 0.68)
  const signW = signH * signAspect

  // Corrugated shed roof: front eave sits 0.3 m above the wall top
  const roofTilt = 0.19
  const roofLen = depth + 0.65
  const roofCenterY = totalH + 0.3 + Math.sin(roofTilt) * (roofLen / 2)

  // AC on the top-floor façade
  const acX = width / 2 - 0.38
  const acY = GROUND_H + (floors - 1) * FLOOR_H + 0.78

  // Balcony on an upper floor
  const balconyFloor = floors >= 3 ? 2 : 1
  const balBaseY = GROUND_H + (balconyFloor - 1) * FLOOR_H
  const balSlabY = balBaseY + 0.26
  const balW = width * 0.58
  const balX = -width * 0.1
  const balRailZ = frontZ + 0.58
  const balTopY = balSlabY + 0.95

  // Rooftop tank
  const tankX = width * 0.2
  const tankZ = -depth * 0.1
  const tankBase = totalH + 0.06

  // Inline helpers keep the JSX readable while all geometry stays shared.
  const frontWindow = (key: string, x: number, y: number, w: number, h: number, glass: THREE.Material, options?: { sill?: boolean; mullion?: boolean; frame?: THREE.Material }) => (
    <FacadeWindow
      key={key}
      position={[x, y, frontZ + 0.02]}
      width={w}
      height={h}
      glass={glass}
      frame={options?.frame ?? frameMat}
      sill={options?.sill ?? true}
      mullion={options?.mullion ?? w > 1.0}
    />
  )

  return (
    <group position={position} name="tube-house">
      {/* main plastered volume + dark plinth */}
      <mesh geometry={GEO.box} material={wall} position={[0, totalH / 2, 0]} scale={[width, totalH, depth]} castShadow receiveShadow />
      <mesh geometry={GEO.box} material={MAT.concreteDark} position={[0, 0.17, 0]} scale={[width + 0.05, 0.34, depth + 0.05]} receiveShadow />
      {/* drain pipe on the left edge */}
      <mesh geometry={GEO.cylLow} material={MAT.steelDark} position={[-width / 2 + 0.11, totalH / 2, frontZ + 0.09]} scale={[0.055, totalH, 0.055]} />

      {/* ── GROUND FLOOR ─────────────────────────────────────────────── */}
      {shopfront ? (
        <group name="shopfront">
          {/* dark surround + glowing interior */}
          <mesh geometry={GEO.box} material={MAT.trimDark} position={[0, 1.38, frontZ + 0.015]} scale={[shopW + 0.22, shopH + 0.24, 0.07]} />
          <mesh geometry={GEO.plane} material={MAT.shopGlow} position={[0, 1.36, frontZ + 0.055]} scale={[shopW, shopH, 1]} />
          {/* door jamb / mullions */}
          {([-shopW / 6, shopW / 6] as const).map((x) => (
            <mesh key={x} geometry={GEO.box} material={MAT.steelDark} position={[x, 1.36, frontZ + 0.07]} scale={[0.075, shopH, 0.055]} />
          ))}
          {/* shelves with colourful goods */}
          {([0.95, 1.7] as const).map((sy, row) => (
            <group key={sy}>
              <mesh geometry={GEO.box} material={MAT.wood} position={[0, sy, frontZ + 0.075]} scale={[shopW - 0.04, 0.06, 0.1]} />
              {[-0.34, -0.12, 0.12, 0.34].map((gx, gi) => (
                <mesh
                  key={gx}
                  geometry={GEO.box}
                  material={[MAT.plasticRed, MAT.plasticYellow, MAT.plasticBlue, MAT.plasticGreen][(gi + row) % 4]}
                  position={[gx * shopW, sy + 0.14, frontZ + 0.09]}
                  scale={[0.22, 0.22 + ((gi + row) % 2) * 0.08, 0.08]}
                />
              ))}
            </group>
          ))}
          {/* counter board + threshold step + hanging bulb */}
          <mesh geometry={GEO.box} material={MAT.woodLight} position={[0, 0.86, frontZ + 0.11]} scale={[shopW, 0.24, 0.16]} />
          <mesh geometry={GEO.box} material={MAT.concreteLight} position={[0, 0.08, frontZ + 0.32]} scale={[shopW + 0.3, 0.16, 0.55]} receiveShadow />
          <mesh geometry={GEO.sphere} material={MAT.warmBulb} position={[0, 2.63, frontZ + 0.38]} scale={[0.09, 0.11, 0.09]} />
        </group>
      ) : (
        <group name="ground-floor">
          {/* roller shutter or wooden door with frame */}
          <mesh
            geometry={GEO.box}
            material={groundDoor === 'wood' ? MAT.doorWood : MAT.shutter}
            position={[doorX, 1.23, frontZ + 0.035]}
            scale={[doorW, doorH, 0.07]}
          />
          <mesh geometry={GEO.box} material={MAT.trimDark} position={[doorX, 2.51, frontZ + 0.055]} scale={[doorW + 0.22, 0.12, 0.11]} />
          {([-1, 1] as const).map((s) => (
            <mesh key={s} geometry={GEO.box} material={MAT.trimDark} position={[doorX + s * (doorW / 2 + 0.055), 1.23, frontZ + 0.055]} scale={[0.11, doorH, 0.11]} />
          ))}
          {groundDoor === 'wood' ? (
            <>
              <mesh geometry={GEO.box} material={MAT.trimDark} position={[doorX - doorW * 0.23, 1.65, frontZ + 0.075]} scale={[doorW * 0.36, 0.85, 0.03]} />
              <mesh geometry={GEO.box} material={MAT.trimDark} position={[doorX + doorW * 0.23, 1.65, frontZ + 0.075]} scale={[doorW * 0.36, 0.85, 0.03]} />
              <mesh geometry={GEO.box} material={MAT.trimDark} position={[doorX - doorW * 0.23, 0.68, frontZ + 0.075]} scale={[doorW * 0.36, 0.72, 0.03]} />
              <mesh geometry={GEO.box} material={MAT.trimDark} position={[doorX + doorW * 0.23, 0.68, frontZ + 0.075]} scale={[doorW * 0.36, 0.72, 0.03]} />
            </>
          ) : (
            [0.5, 0.95, 1.4, 1.85].map((y) => (
              <mesh key={y} geometry={GEO.box} material={MAT.steelDark} position={[doorX, y, frontZ + 0.075]} scale={[doorW - 0.08, 0.028, 0.03]} />
            ))
          )}
          {/* small lit ground-floor window on the other side of the door */}
          {[0, 1, 2].includes(variant) &&
            frontWindow(
              'ground-window',
              doorX > 0 ? -width * 0.3 : width * 0.3,
              1.66,
              Math.min(0.98, width * 0.19),
              1.05,
              (seed * 5 + 1) % 4 === 0 ? MAT.windowDim : (seed + 1) % 2 === 0 ? MAT.windowWarm : MAT.windowLit,
              { sill: true, mullion: false },
            )}
        </group>
      )}

      {/* ── UPPER FLOORS: WINDOWS ───────────────────────────────────── */}
      {Array.from({ length: floors - 1 }, (_, fi) => {
        const floor = fi + 1
        const wy = GROUND_H + (floor - 1) * FLOOR_H + 1.84
        if (lite) {
          const ww = Math.min(1.3, width * 0.3)
          return frontWindow(`lite-w-${floor}`, 0, wy, ww, 1.35, windowGlass(seed, floor, 0, 3), { sill: false, mullion: false })
        }
        if (variant === 1) {
          const w1 = Math.min(1.38, width * 0.27)
          const w2 = Math.min(0.86, width * 0.17)
          return (
            <group key={floor}>
              {frontWindow(`w-${floor}-a`, -width * 0.17, wy, w1, 1.45, windowGlass(seed, floor, 0))}
              {frontWindow(`w-${floor}-b`, width * 0.285, wy, w2, 1.4, windowGlass(seed, floor, 1), { mullion: false })}
            </group>
          )
        }
        if (variant === 2) {
          const w1 = Math.min(0.95, width * 0.19)
          const w2 = Math.min(1.35, width * 0.26)
          return (
            <group key={floor}>
              {frontWindow(`w-${floor}-a`, -width * 0.285, wy, w1, 1.4, windowGlass(seed, floor, 0), { mullion: false })}
              {frontWindow(`w-${floor}-b`, width * 0.13, wy, w2, 1.45, windowGlass(seed, floor, 1))}
            </group>
          )
        }
        const ww = Math.min(1.18, width * 0.23)
        return (
          <group key={floor}>
            {frontWindow(`w-${floor}-a`, -width * 0.215, wy, ww, 1.45, windowGlass(seed, floor, 0))}
            {frontWindow(`w-${floor}-b`, width * 0.215, wy, ww, 1.45, windowGlass(seed, floor, 1))}
          </group>
        )
      })}

      {/* side windows on gable walls (for houses at the edge of the row) */}
      {side !== 0 &&
        Array.from({ length: floors - 1 }, (_, fi) => {
          const floor = fi + 1
          const wy = GROUND_H + (floor - 1) * FLOOR_H + 1.84
          return (
            <group key={`side-${floor}`}>
              <FacadeWindow
                position={[side * (width / 2 + 0.02), wy, depth * 0.18]}
                rotationY={side * (Math.PI / 2)}
                width={1.15}
                height={1.35}
                glass={windowGlass(seed, floor, 3, 4)}
                frame={frameMat}
                mullion
              />
              <FacadeWindow
                position={[side * (width / 2 + 0.02), wy, -depth * 0.2]}
                rotationY={side * (Math.PI / 2)}
                width={1.0}
                height={1.35}
                glass={windowGlass(seed, floor, 4, 2)}
                frame={frameMat}
                mullion={false}
              />
            </group>
          )
        })}

      {/* ── RAIN AWNING + SIGN ──────────────────────────────────────── */}
      {awning && (
        <mesh
          geometry={GEO.box}
          material={awning}
          position={[0, awnCenterY, awnCenterZ]}
          rotation={[awnTilt, 0, 0]}
          scale={[width * 0.95, 0.07, awningDepth]}
          castShadow
        />
      )}
      {signMaterial && (
        <SignBoard
          position={[0, 3.8, frontZ + 0.1]}
          width={signW}
          height={signH}
          material={signMaterial}
          backing={MAT.trimDark}
          backingDepth={0.07}
        />
      )}

      {/* ── AIR CONDITIONER ─────────────────────────────────────────── */}
      {!lite && !shopfront && (
        <group position={[acX, acY, frontZ + 0.17]}>
          <mesh geometry={GEO.box} material={MAT.ac} scale={[0.58, 0.38, 0.28]} castShadow />
          {([-0.09, 0, 0.09] as const).map((dy) => (
            <mesh key={dy} geometry={GEO.box} material={MAT.steelDark} position={[0, dy, 0.145]} scale={[0.44, 0.032, 0.02]} />
          ))}
          <mesh geometry={GEO.box} material={MAT.steelDark} position={[0, -0.22, -0.02]} scale={[0.68, 0.045, 0.38]} />
        </group>
      )}

      {/* ── BALCONY ─────────────────────────────────────────────────── */}
      {balcony && (
        <group name="balcony">
          <mesh geometry={GEO.box} material={MAT.concreteLight} position={[balX, balSlabY, frontZ + 0.3]} scale={[balW, 0.12, 0.58]} castShadow />
          {/* rails */}
          <mesh geometry={GEO.box} material={MAT.steelDark} position={[balX, balTopY, balRailZ]} scale={[balW, 0.055, 0.055]} />
          <mesh geometry={GEO.box} material={MAT.steelDark} position={[balX, balSlabY + 0.2, balRailZ]} scale={[balW, 0.045, 0.045]} />
          {([-1, 1] as const).map((s) => (
            <mesh key={s} geometry={GEO.box} material={MAT.steelDark} position={[balX + s * (balW / 2), balTopY, frontZ + 0.3]} scale={[0.055, 0.055, 0.56]} />
          ))}
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <mesh
              key={i}
              geometry={GEO.box}
              material={MAT.steelDark}
              position={[balX - balW / 2 + (i * balW) / 5, (balSlabY + balTopY) / 2, balRailZ]}
              scale={[0.038, balTopY - balSlabY, 0.038]}
            />
          ))}
          {/* balcony plants */}
          {([-0.32, 0.28] as const).map((offset, i) => (
            <group key={offset} position={[balX + offset * balW, balSlabY + 0.06, frontZ + 0.34]}>
              <mesh geometry={GEO.pot} material={i === 0 ? MAT.potTerracotta : MAT.planter} position={[0, 0.13, 0]} scale={[0.16, 0.26, 0.16]} />
              <mesh geometry={GEO.icoSharp} material={i === 0 ? MAT.foliageLight : MAT.foliage} position={[0, 0.4, 0]} scale={[0.23, 0.27, 0.22]} castShadow />
            </group>
          ))}
        </group>
      )}

      {/* ── ROOF ────────────────────────────────────────────────────── */}
      {roof === 'flat' ? (
        <group name="flat-roof">
          <mesh geometry={GEO.box} material={MAT.concreteDark} position={[0, totalH + 0.03, 0]} scale={[width - 0.24, 0.06, depth - 0.24]} />
          {/* front & rear parapets keep the plaster colour; side caps concrete */}
          <mesh geometry={GEO.box} material={wall} position={[0, totalH + PARAPET_H / 2, frontZ - 0.09]} scale={[width, PARAPET_H, 0.18]} castShadow />
          <mesh geometry={GEO.box} material={wall} position={[0, totalH + PARAPET_H / 2, -frontZ + 0.09]} scale={[width, PARAPET_H, 0.18]} />
          <mesh geometry={GEO.box} material={MAT.concreteLight} position={[-width / 2 + 0.09, totalH + PARAPET_H / 2, 0]} scale={[0.18, PARAPET_H, depth - 0.3]} />
          <mesh geometry={GEO.box} material={MAT.concreteLight} position={[width / 2 - 0.09, totalH + PARAPET_H / 2, 0]} scale={[0.18, PARAPET_H, depth - 0.3]} />

          {tank && (
            <group position={[tankX, tankBase, tankZ]} name="water-tank">
              {([-0.25, 0.25] as const).map((lx) =>
                ([-0.25, 0.25] as const).map((lz) => (
                  <mesh key={`${lx}-${lz}`} geometry={GEO.box} material={MAT.steelDark} position={[lx, 0.17, lz]} scale={[0.055, 0.34, 0.055]} />
                )),
              )}
              <mesh geometry={GEO.box} material={MAT.steelDark} position={[0, 0.36, 0]} scale={[0.68, 0.055, 0.68]} />
              <mesh geometry={GEO.cyl} material={tank} position={[0, 0.85, 0]} scale={[0.41, 0.92, 0.41]} castShadow />
              <mesh geometry={GEO.cyl} material={MAT.steel} position={[0, 0.85, 0]} scale={[0.425, 0.07, 0.425]} />
              <mesh geometry={GEO.cyl} material={tank} position={[0, 1.34, 0]} scale={[0.44, 0.07, 0.44]} />
            </group>
          )}
        </group>
      ) : (
        <group name="corrugated-roof">
          {/* low gable filler so the sheet never floats above the walls */}
          <mesh geometry={GEO.box} material={wall} position={[0, totalH + 0.22, -0.12]} scale={[width - 0.2, 0.44, depth - 0.55]} />
          <mesh
            geometry={GEO.box}
            material={roofSheet ?? MAT.roofDark}
            position={[0, roofCenterY, 0.04]}
            rotation={[roofTilt, 0, 0]}
            scale={[width + 0.42, 0.09, roofLen]}
            castShadow
          />
          {/* eave fascia */}
          <mesh geometry={GEO.box} material={MAT.roofDark} position={[0, totalH + 0.12, frontZ + 0.1]} scale={[width + 0.42, 0.18, 0.1]} />
        </group>
      )}
    </group>
  )
}
