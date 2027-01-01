import { useMemo } from 'react'
import * as THREE from 'three'
import { Card } from './Card'
import { backRect, FRONT, frontRect, GROUND_H, FLOOR_H, houseHeight, paintedBox, sideRect, SWATCH, type House } from './facades'
import { GEO, MAT } from './materials'
import { FACADE } from './paint'
import type { SignName } from './signs'
import { SignBoard } from './VenueSignage'

/** Bits shared by every house. */
let shared: Record<keyof typeof SWATCH, THREE.BufferGeometry> | undefined
const swatchBox = (name: keyof typeof SWATCH) =>
  (shared ??= Object.fromEntries(Object.entries(SWATCH).map(([key, rect]) => [key, paintedBox(rect, rect, rect)])) as never)![name]

/**
 * A Vietnamese tube house: one box with its façade painted on, and real geometry only where the outline or a shadow
 * needs it (roof, balcony, awning, sign, tank).
 */
export function TubeHouse({ house, z, signOverride }: { house: House; z: number; signOverride?: SignName }) {
  const front = FRONT.includes(house)
  const sign = signOverride ?? house.sign
  const { width, depth = 5.2, roof = 'flat', color } = house
  const height = houseHeight(house)
  const side = sideRect(color)
  const geometry = useMemo(() => paintedBox(front ? frontRect(house) : backRect(house), side), [house, front, side])
  const crest = useMemo(() => house.crest ? paintedBox(side) : null, [house, side])
  const face = depth / 2
  const balconyY = GROUND_H + (house.floors >= 3 ? FLOOR_H : 0) + 0.2
  const balconyW = width * 0.46, balconyX = -width * 0.23

  return (
    <group position={[house.x, 0, z]} name="tube-house">
      <mesh geometry={geometry} material={FACADE} position={[0, height / 2, 0]} scale={[width, height, depth]} castShadow={front} receiveShadow />

      {crest && (
        <>
          <mesh geometry={crest} material={FACADE} position={[0, height + 0.3, face - 0.1]} scale={[width * 0.42, 0.6, 0.18]} />
          <mesh geometry={swatchBox('slab')} material={FACADE} position={[0, height + 0.62, face - 0.1]} scale={[width * 0.46, 0.09, 0.26]} />
        </>
      )}

      {roof !== 'flat' && (
        <>
          {/* An old roof sloping to the street, high enough at the back to be seen. */}
          <mesh geometry={swatchBox(roof)} material={FACADE} position={[0, height + 0.95, 0]} rotation={[0.36, 0, 0]} scale={[width + 0.36, 0.12, depth + 0.55]} castShadow />
          <mesh geometry={GEO.box} material={MAT.roofDark} position={[0, height + 0.02, face + 0.18]} scale={[width + 0.36, 0.11, 0.1]} />
        </>
      )}

      {house.tank && (
        <group position={[width * 0.22, height, -0.3]}>
          <mesh geometry={GEO.box} material={MAT.steelDark} position={[0, 0.2, 0]} scale={[0.6, 0.4, 0.5]} />
          <mesh geometry={GEO.cylLow} material={house.tank === 'blue' ? MAT.tankBlue : MAT.tankSteel} position={[0, 0.9, 0]} scale={[0.46, 1.05, 0.46]} castShadow={front} />
        </group>
      )}

      {house.balcony && (
        <group name="balcony">
          <mesh geometry={swatchBox('slab')} material={FACADE} position={[balconyX, balconyY - 0.07, face + 0.3]} scale={[balconyW, 0.14, 0.6]} castShadow />
          <Card cell="railing" position={[balconyX, balconyY + 0.47, face + 0.6]} width={balconyW} height={0.9} shadow />
          {[-1, 1].map(s => <Card key={s} cell="railingBars" position={[balconyX + s * balconyW / 2, balconyY + 0.47, face + 0.3]} rotation={[0, Math.PI / 2, 0]} width={0.6} height={0.9} />)}
          <Card cell="bush" position={[balconyX - balconyW * 0.34, balconyY + 0.55, face + 0.52]} width={0.75} height={0.66} />
          <Card cell="bush" position={[balconyX + balconyW * 0.36, balconyY + 0.42, face + 0.5]} width={0.55} height={0.48} flip />
          {house.flowers && <Card cell="bougainvillea" position={[balconyX + balconyW * 0.42, balconyY + 0.5, face + 0.66]} width={1.45} height={1.3} shadow />}
        </group>
      )}
      {/* Washing on a line, under a window or from the balcony rail. */}
      {house.seed % 3 === 0 && <Card cell="laundry" position={[width * 0.2, GROUND_H + FLOOR_H + 0.55, face + 0.25]} width={width * 0.46} height={width * 0.115} />}

      {house.awning && (
        <>
          <Card cell={house.awning} position={[0, 3.05, face + 0.5]} rotation={[-1.22, 0, 0]} width={width * 0.93} height={1.1} shadow />
          <Card cell={house.awning} position={[0, 2.77, face + 1.04]} width={width * 0.93} height={0.26} />
        </>
      )}
      {sign && <SignBoard position={[house.signX ?? 0, house.signY ?? 3.8, face + 0.12]} width={3.8} height={1.07} sign={sign} backing={MAT.trimDark} />}

      {front && house.seed % 2 === 0 && (
        <mesh geometry={swatchBox('ac')} material={FACADE} position={[width / 2 - 0.45, height - 1.1, face + 0.14]} scale={[0.66, 0.42, 0.28]} castShadow />
      )}
    </group>
  )
}
