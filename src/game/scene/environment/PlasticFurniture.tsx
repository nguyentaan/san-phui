import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { ink } from '../outline'
import { GEO, MAT, PLASTIC_MATS, type PlasticColor } from './materials'

type V3 = [number, number, number]

/** A mesh with the players' ink line round it. The geometry needs smooth normals. */
function Inked({ geometry, material, position, shadow = false }: { geometry: THREE.BufferGeometry; material: THREE.Material; position: V3; shadow?: boolean }) {
  return (
    <>
      <mesh geometry={geometry} material={material} position={position} castShadow={shadow} />
      <mesh geometry={geometry} material={ink} position={position} />
    </>
  )
}

const lathe = (profile: number[][]) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 8)
/** A rounded seat and table top of radius 1, a thick rim and a soft edge. */
const disc = lathe([[0, -0.03], [1, -0.02], [1, 0.012], [0.88, 0.032], [0, 0.032]])
const leg = new THREE.CylinderGeometry(0.022, 0.034, 1, 5, 1, true)

/** A round top on four splayed legs: every stool and table of a pavement café. */
function Splayed({ radius, height, material }: { radius: number; height: number; material: THREE.Material }) {
  return (
    <>
      <group position={[0, height, 0]} scale={[radius, 1, radius]}>
        <Inked geometry={disc} material={material} position={[0, 0, 0]} shadow />
      </group>
      {[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => (
        <group key={`${x} ${z}`} position={[x * radius * 0.6, height / 2, z * radius * 0.6]} rotation={[-z * 0.13, 0, x * 0.13]} scale={[1, height, 1]}>
          <Inked geometry={leg} material={material} position={[0, 0, 0]} />
        </group>
      ))}
    </>
  )
}

interface Furniture {
  position: V3
  color?: PlasticColor
  rotation?: number
  scale?: number
}

export function PlasticStool({ position, color = 'blue', rotation = 0, scale = 1 }: Furniture) {
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale} name="plastic-stool">
      <Splayed radius={0.19} height={0.3} material={PLASTIC_MATS[color]} />
    </group>
  )
}

export interface PlasticTableProps extends Furniture {
  radius?: number
  height?: number
}

export function PlasticTable({ position, color = 'red', rotation = 0, scale = 1, radius = 0.34, height = 0.46 }: PlasticTableProps) {
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale} name="plastic-table">
      <Splayed radius={radius} height={height} material={PLASTIC_MATS[color]} />
    </group>
  )
}

/** A glass of coffee: a phin dripping on top, or ice and a straw. */
export function Glass({ position, phin = false }: { position: V3; phin?: boolean }) {
  return (
    <group position={position}>
      <mesh geometry={GEO.cylLow} material={MAT.coffee} position={[0, 0.08, 0]} scale={[0.06, 0.15, 0.06]} />
      {phin ? (
        <mesh geometry={GEO.cylLow} material={MAT.chrome} position={[0, 0.2, 0]} scale={[0.08, 0.08, 0.08]} />
      ) : (
        <>
          <mesh geometry={GEO.cylLow} material={MAT.plate} position={[0, 0.17, 0]} scale={[0.062, 0.03, 0.062]} />
          <mesh geometry={GEO.cylLow} material={MAT.plasticGreen} position={[0.03, 0.23, 0]} rotation={[0, 0, -0.3]} scale={[0.008, 0.14, 0.008]} />
        </>
      )}
    </group>
  )
}

const slat = new RoundedBoxGeometry(0.26, 0.09, 2.74, 1, 0.035)
const backSlat = new RoundedBoxGeometry(0.08, 0.36, 2.74, 1, 0.035)
const post = new RoundedBoxGeometry(0.09, 1, 0.11, 1, 0.035)

/** A slatted park bench along z, its back towards +x. */
export function Bench({ position, rotation = 0 }: { position: V3; rotation?: number }) {
  return (
    <group position={position} rotation={[0, rotation, 0]} name="bench">
      {[-0.14, 0.14].map(x => <Inked key={x} geometry={slat} material={MAT.woodLight} position={[x, 0.59, 0]} />)}
      <Inked geometry={backSlat} material={MAT.woodLight} position={[0.27, 0.95, 0]} />
      {[-1.04, 1.04].map(z => (
        <group key={z}>
          <group position={[-0.17, 0.28, z]} scale={[1, 0.56, 1]}><Inked geometry={post} material={MAT.steelDark} position={[0, 0, 0]} /></group>
          <group position={[0.32, 0.57, z]} scale={[1, 1.14, 1]}><Inked geometry={post} material={MAT.steelDark} position={[0, 0, 0]} /></group>
        </group>
      ))}
    </group>
  )
}
