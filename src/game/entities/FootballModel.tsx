import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BALL_CONFIG } from '../core/AssetConfig'
import * as THREE from 'three'
import { ballScale } from '../camera/BroadcastMotion'
import { toon } from '../scene/toon'
import { ink } from '../scene/outline'

const white = toon({ color: '#FFFBEF' })
const black = toon({ color: '#191C22' })
const seam = new THREE.LineBasicMaterial({ color: '#777870', transparent: true, opacity: 0.55 })
const sphere = new THREE.SphereGeometry(1, 32, 24)

/** Truncated-icosahedron panel layout projected onto a smooth sphere (12 pentagons, 20 hexagons). */
function createPanels() {
  const ico = new THREE.IcosahedronGeometry(1, 0)
  const p = ico.getAttribute('position')
  const vertices: THREE.Vector3[] = []
  const faces: number[][] = []
  for (let i = 0; i < p.count; i += 3) {
    faces.push([0, 1, 2].map(j => {
      const v = new THREE.Vector3().fromBufferAttribute(p, i + j)
      let index = vertices.findIndex(other => other.distanceToSquared(v) < 0.00001)
      if (index < 0) { index = vertices.length; vertices.push(v) }
      return index
    }))
  }
  const edge = (a: number, b: number) => vertices[a].clone().multiplyScalar(2).add(vertices[b]).normalize()
  const polygons: { points: THREE.Vector3[]; dark: boolean }[] = faces.map(([a, b, c]) => ({
    points: [edge(a, b), edge(b, a), edge(b, c), edge(c, b), edge(c, a), edge(a, c)], dark: false,
  }))
  for (let a = 0; a < vertices.length; a++) {
    const neighbours = [...new Set(faces.filter(f => f.includes(a)).flat().filter(b => b !== a))]
    const normal = vertices[a].clone().normalize()
    const u = edge(a, neighbours[0]).addScaledVector(normal, -edge(a, neighbours[0]).dot(normal)).normalize()
    const v = new THREE.Vector3().crossVectors(normal, u)
    const points = neighbours.map(b => edge(a, b))
    points.sort((a, b) => Math.atan2(a.dot(v), a.dot(u)) - Math.atan2(b.dot(v), b.dot(u)))
    polygons.push({ points, dark: true })
  }
  const dark: number[] = [], lines: number[] = []
  for (const { points, dark: isDark } of polygons) {
    const center = points.reduce((sum, v) => sum.add(v), new THREE.Vector3()).normalize()
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length]
      for (let k = 0; k < 8; k++) {
        const va = a.clone().lerp(b, k / 8).normalize()
        const vb = a.clone().lerp(b, (k + 1) / 8).normalize()
        lines.push(...va.clone().multiplyScalar(1.004).toArray(), ...vb.clone().multiplyScalar(1.004).toArray())
        if (isDark) {
          // Radial subdivisions keep pentagons on the sphere rather than flat caps.
          for (let r = 0; r < 5; r++) {
            const q = (v: THREE.Vector3, t: number) => center.clone().lerp(v, t).normalize().multiplyScalar(1.002)
            const a0 = q(va, r / 5), b0 = q(vb, r / 5), a1 = q(va, (r + 1) / 5), b1 = q(vb, (r + 1) / 5)
            const tri = [a0, a1, b1, a0, b1, b0]
            if (new THREE.Vector3().subVectors(a1, a0).cross(new THREE.Vector3().subVectors(b1, a0)).dot(center) < 0) tri.reverse()
            dark.push(...tri.flatMap(v => v.toArray()))
          }
        }
      }
    }
  }
  ico.dispose()
  const panels = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(dark, 3))
  panels.setAttribute('normal', panels.attributes.position.clone())
  const seams = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3))
  return { panels, seams }
}
const geometry = createPanels()

const at = new THREE.Vector3()
const turn = new THREE.Quaternion()

/** Centered at origin; radius is shared with the physics collider by its wrapper, which may be drawn larger. */
export function FootballModel({ radius = BALL_CONFIG.radius }: { radius?: number }) {
  const model = useRef<THREE.Group>(null)

  useFrame(({ camera, size }) => {
    const group = model.current
    if (!group?.parent) return
    const scale = ballScale(camera.position.distanceTo(group.parent.getWorldPosition(at)), camera.zoom, size.height)
    group.scale.setScalar(radius * scale)
    // Lifted to rest on the grass: up in the world, not in the rolling body that holds it.
    group.position.set(0, radius * (scale - 1), 0).applyQuaternion(group.parent.getWorldQuaternion(turn).invert())
  })

  return <group ref={model} scale={radius} name="football-model">
    <mesh geometry={sphere} material={white} castShadow />
    <mesh geometry={sphere} material={ink} />
    <mesh geometry={geometry.panels} material={black} />
    {/* Draw only the portion occluded by the player or scenery. */}
    <mesh geometry={sphere} scale={1.012} renderOrder={4}>
      <meshBasicMaterial color="#fff5cc" transparent opacity={0.58} depthWrite={false} depthFunc={THREE.GreaterDepth} />
    </mesh>
    <lineSegments geometry={geometry.seams} material={seam} />
  </group>
}
