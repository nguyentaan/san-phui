import { useMemo } from 'react'
import * as T from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { toon } from '../toon'

const paintMaterial = toon({ vertexColors: true })

// Bake static props into one indexed mesh. No extra lights, textures or shadow passes.
function buildCourts(edge: number) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const cube = new T.BoxGeometry()
  // Welded corners give smooth normals, so bushes and crowns read as round clumps.
  const welded = (detail: number) => {
    const ball = new T.IcosahedronGeometry(1, detail)
    ball.deleteAttribute('normal')
    ball.deleteAttribute('uv')
    const geometry = mergeVertices(ball)
    ball.dispose()
    return geometry
  }
  const foliage = welded(1), crown = welded(3)
  const round = new T.CylinderGeometry(1, 1, 1, 10)
  const canopy = new T.CylinderGeometry(0.09, 1, 1, 8, 1, false, 0, Math.PI / 4)
  const vector = new T.Vector3()
  const color = new T.Color()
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
    const metal = '#303f4c', ivory = '#fff2ca', wood = '#c58653'
    const accent = side < 0 ? '#ec5540' : '#2099bf'
    const shade = (x: number, z: number, w: number, d: number) =>
      part(round, '#455060', x, 0.058, z, w, 0.008, d)
    // Paved promenade with a narrow drainage channel along the fence.
    part(cube, '#a9a499', 3.64, 0.014, 0, 5.64, 0.08, 20.9)
    part(cube, metal, 1.04, 0.057, 0, 0.11, 0.005, 20.9)
    for (let i = -6; i <= 6; i++) {
      part(cube, '#827f79', 3.8, 0.056, i * 1.6, 5.3, 0.003, 0.026)
      part(cube, i % 2 ? ivory : accent, 6.4, 0.088, i * 1.6, 0.22, 0.19, 1.59)
    }
    for (const z of [-8.6, -1.5, 5.6]) {
      const x = z === -8.6 ? 2.25 : z < 0 ? 5.45 : 3.25
      shade(x, z, 1.18, 1.38)
      part(cube, '#dfd5bb', x, 0.27, z, 1.36, 0.42, 2.75)
      part(cube, '#493f36', x, 0.49, z, 1.2, 0.05, 2.6)
      for (let i = -2; i <= 2; i++) {
        part(foliage, i % 2 ? '#388150' : '#629744', x, 0.65, z+i*0.49, 0.61, 0.39, 0.47, i)
      }
      part(round, '#764f38', x, 1.55, z, 0.14, 2.2, 0.14)
      for (const i of [-1, 0, 1]) {
        part(crown, ['#267149','#469444','#35863e'][i+1], x+i*0.52, 2.72+Number(!i)*0.65, z+i*0.48, 1, 1.07, 0.94, i)
      }
    }
    // Slatted benches facing each goal.
    for (const z of [-5.3, 2.15]) {
      shade(2, z, 0.58, 1.54)
      for (const i of [-1,1]) part(cube, metal, 2, 0.31, z+i*1.04, 0.54, 0.5, 0.11)
      for (const i of [-1,0,1]) part(cube, wood, 2+i*0.21, 0.59, z, 0.19, 0.1, 2.74)
      for (const i of [-1,1]) part(cube, metal, 2.29, 0.83, z+i*1.04, 0.08, 0.6, 0.09)
      for (const y of [0.82,1.05]) part(cube, wood, 2.26, y, z, 0.085, 0.19, 2.74)
    }
    // Tea tables with two-tone parasols, squat stools and drinks.
    const z = side < 0 ? -4.75 : -5.85
    const x = 4.72
    shade(x, z, 1.52, 1.64)
    part(round, metal, x, 1.26, z, 0.046, 2.4, 0.046)
    part(round, ivory, x, 0.77, z, 0.65, 0.095, 0.65)
    part(round, metal, x, 0.38, z, 0.13, 0.7, 0.13)
    part(canopy, accent, x, 2.48, z, 1.58, 0.62, 1.58)
    part(canopy, ivory, x, 2.58, z, 1.16, 0.46, 1.16)
    part(canopy, accent, x, 2.69, z, 0.65, 0.28, 0.65)
    for (const i of [-1,1]) {
      part(round, '#ffb63d', x+0.24, 0.94, z+i*0.29, 0.08, 0.25, 0.08)
      part(round, ivory, x+0.24, 1.07, z+i*0.29, 0.085, 0.02, 0.085)
      for (const j of [-1,1]) {
        const sx = x+i*0.68, sz = z+j*0.79
        part(cube, accent, sx, 0.47, sz, 0.43, 0.09, 0.43)
        for (const k of [-1,1]) part(cube, accent, sx+k*0.16, 0.24, sz, 0.062, 0.37, 0.36)
      }
    }
  }
  for (const geo of [cube, foliage, crown, round, canopy]) geo.dispose()
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function SideCourts({ edge }: { edge: number }) {
  const geometry = useMemo(() => buildCourts(edge), [edge])
  return <mesh name="side-courts" geometry={geometry} material={paintMaterial} />
}