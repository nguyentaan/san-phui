import { useMemo } from 'react'
import * as T from 'three'
import { toon } from '../toon'
import { Card } from './Card'
import { Bench, Glass, PlasticStool, PlasticTable } from './PlasticFurniture'

const paintMaterial = toon({ vertexColors: true })
/** Raised beds with a tree each: distance from the fence, z. */
const PLANTERS = [[2.25, -8.6], [5.45, -1.5], [3.25, 5.6]]
const BENCHES = [-5.3, 2.15]
const TEA = { x: 4.72, z: (side: number) => side < 0 ? -4.75 : -5.85 }

// Bake static props into one indexed mesh. No extra lights, textures or shadow passes.
function buildCourts(edge: number, halfWidth: number) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const cube = new T.BoxGeometry()
  const round = new T.CylinderGeometry(1, 1, 1, 10)
  const canopy = new T.CylinderGeometry(0.09, 1, 1, 8, 1, false, 0, Math.PI / 4)
  const vector = new T.Vector3()
  const color = new T.Color()
  // The promenade spans the fence width plus the original 0.65 m corner margin.
  const halfZ = halfWidth + 0.65
  const spread = halfZ / 10.45
  const tileRows = Math.floor(halfZ / 1.6)
  for (const side of [-1, 1]) {
    function part(shape: T.BufferGeometry, paint: string, x: number, y: number, z: number,
      w: number, h: number, d: number, rotation = 0) {
      const offset = positions.length / 3
      const p = shape.attributes.position
      color.set(paint)
      const c = Math.cos(rotation), s = Math.sin(rotation)
      for (let i = 0; i < p.count; i++) {
        vector.fromBufferAttribute(p, i)
        const a = vector.x * w, b = vector.z * d
        positions.push(side * (edge + x) + a*c + b*s, y + vector.y*h, z + b*c - a*s)
        colors.push(color.r, color.g, color.b)
      }
      const order = shape.index ? Array.from(shape.index.array) : Array.from({ length: p.count }, (_, i) => i)
      // The left court is a mirror image, so its triangles turn the other way.
      if (side < 0) order.reverse()
      for (const index of order) indices.push(offset + index)
    }
    const metal = '#303f4c', ivory = '#fff2ca'
    const accent = side < 0 ? '#d98a74' : '#6fa9b4'
    const shade = (x: number, z: number, w: number, d: number) =>
      part(round, '#455060', x, 0.058, z, w, 0.008, d)
    // Paved promenade with a narrow drainage channel along the fence.
    part(cube, '#a9a499', 3.64, 0.014, 0, 5.64, 0.08, halfZ * 2)
    part(cube, metal, 1.04, 0.057, 0, 0.11, 0.005, halfZ * 2)
    for (let i = -tileRows; i <= tileRows; i++) {
      part(cube, '#827f79', 3.8, 0.056, i * 1.6, 5.3, 0.003, 0.026)
      part(cube, i % 2 ? ivory : accent, 6.4, 0.088, i * 1.6, 0.22, 0.19, 1.59)
    }
    for (const [x, planterZ] of PLANTERS) {
      const z = planterZ * spread
      shade(x, z, 1.18, 1.38)
      part(cube, '#dfd5bb', x, 0.27, z, 1.36, 0.42, 2.75)
      part(cube, '#493f36', x, 0.49, z, 1.2, 0.05, 2.6)
      part(round, '#764f38', x, 1.55, z, 0.14, 2.2, 0.14)
    }
    // The shade of the benches.
    for (const benchZ of BENCHES) shade(2, benchZ * spread, 0.58, 1.54)
    // Tea tables with two-tone parasols, squat stools and drinks.
    const x = TEA.x, z = TEA.z(side) * spread
    shade(x, z, 1.52, 1.64)
    part(round, metal, x, 1.26, z, 0.046, 2.4, 0.046)
    part(canopy, accent, x, 2.48, z, 1.58, 0.62, 1.58)
    part(canopy, ivory, x, 2.58, z, 1.16, 0.46, 1.16)
    part(canopy, accent, x, 2.69, z, 0.65, 0.28, 0.65)
  }
  for (const geo of [cube, round, canopy]) geo.dispose()
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function SideCourts({ edge, halfWidth }: { edge: number; halfWidth: number }) {
  const geometry = useMemo(() => buildCourts(edge, halfWidth), [edge, halfWidth])
  const spread = (halfWidth + 0.65) / 10.45
  return (
    <group name="side-courts">
      <mesh geometry={geometry} material={paintMaterial} />
      {/* Benches facing each goal, and a tea table with stools under each parasol. */}
      {[-1, 1].map(side => (
        <group key={side}>
          {BENCHES.map(z => <Bench key={z} position={[side * (edge + 2), 0, z * spread]} rotation={side < 0 ? Math.PI : 0} />)}
          <group position={[side * (edge + TEA.x), 0.05, TEA.z(side) * spread]}>
            <PlasticTable position={[0, 0, 0]} color="yellow" radius={0.55} height={0.68} />
            {[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([i, j]) => <PlasticStool key={`${i} ${j}`} position={[i * 0.68, 0, j * 0.79]} color={side < 0 ? 'red' : 'blue'} scale={1.3} />)}
            {[-1, 1].map(i => <Glass key={i} position={[0.24, 0.71, i * 0.24]} />)}
          </group>
        </group>
      ))}
      {[-1, 1].map(side => PLANTERS.map(([x, planterZ]) => (
        <group key={`${side} ${planterZ}`} position={[side * (edge + x), 0, planterZ * spread]}>
          {[-0.75, 0.1, 0.85].map((dz, i) => <Card key={dz} cell="bush" position={[(i % 2) * 0.2 - 0.1, 0.78, dz]} width={1.2} height={0.82} flip={i === 1} />)}
          <Card cell="crownDark" position={[-0.55, 2.75, -0.45]} width={2.3} height={2.2} />
          <Card cell="crown" position={[0, 3.45, 0]} width={2.6} height={2.4} flip={side < 0} />
          <Card cell="crownLight" position={[0.55, 2.8, 0.45]} width={2.1} height={1.9} />
        </group>
      )))}
    </group>
  )
}