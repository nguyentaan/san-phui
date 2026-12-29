import { useLayoutEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { toon } from '../toon'

const plain = [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide].map(side => toon({ vertexColors: true, side }))

/** Draws the static meshes below it as a few merged ones. Children must never move or change after mount. */
export function Baked({ children }: { children: ReactNode }) {
  const group = useRef<THREE.Group>(null)
  useLayoutEffect(() => bake(group.current!), [])
  return <group ref={group}>{children}</group>
}

interface Bucket {
  material: THREE.Material
  sample: THREE.Mesh | THREE.LineSegments
  parts: THREE.BufferGeometry[]
}

function bake(root: THREE.Group) {
  root.updateWorldMatrix(true, true)
  const toRoot = root.matrixWorld.clone().invert()
  const buckets = new Map<string, Bucket>()
  const replaced: THREE.Object3D[] = []

  root.traverseVisible(object => {
    const line = object instanceof THREE.LineSegments
    if (!(line || object instanceof THREE.Mesh) || object instanceof THREE.InstancedMesh) return
    const source = object.material as THREE.Material
    if (Array.isArray(source) || object.children.length) return

    const matrix = toRoot.clone().multiply(object.matrixWorld)
    const part = (object.geometry as THREE.BufferGeometry).clone().applyMatrix4(matrix)
    const count = part.attributes.position.count
    // Plain colours move into the vertices, so all of them share one material.
    const flat = source instanceof THREE.MeshToonMaterial && !source.map && !source.transparent && source.emissive.getHex() === 0
    if (flat) {
      const own = source.vertexColors ? part.attributes.color : undefined
      const colors = new Float32Array(count * 3)
      const color = new THREE.Color()
      for (let i = 0; i < count; i++) {
        if (own) color.fromBufferAttribute(own, i).multiply(source.color)
        else color.copy(source.color)
        color.toArray(colors, i * 3)
      }
      part.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    }
    const keep = line ? ['position'] : ['position', 'normal', flat ? 'color' : 'uv']
    for (const name of Object.keys(part.attributes)) if (!keep.includes(name)) part.deleteAttribute(name)
    if (!line) {
      if (!part.index) part.setIndex([...Array(count).keys()])
      // A mirrored mesh would otherwise turn inside out.
      if (matrix.determinant() < 0) part.index!.array.reverse()
    }

    const material = flat ? plain[source.side] : source
    const key = `${material.uuid} ${object.castShadow} ${object.receiveShadow} ${object.renderOrder}`
    let bucket = buckets.get(key)
    if (!bucket) buckets.set(key, bucket = { material, sample: object, parts: [] })
    bucket.parts.push(part)
    replaced.push(object)
  })

  const merged = [...buckets.values()].map(({ material, sample, parts }) => {
    const geometry = mergeGeometries(parts)
    for (const part of parts) part.dispose()
    const mesh = sample instanceof THREE.LineSegments ? new THREE.LineSegments(geometry, material) : new THREE.Mesh(geometry, material)
    mesh.castShadow = sample.castShadow
    mesh.receiveShadow = sample.receiveShadow
    mesh.renderOrder = sample.renderOrder
    root.add(mesh)
    return mesh
  })
  // Hidden, not removed: React still owns them, and a hidden mesh never reaches the GPU.
  for (const object of replaced) object.visible = false

  return () => {
    for (const mesh of merged) {
      root.remove(mesh)
      mesh.geometry.dispose()
    }
    for (const object of replaced) object.visible = true
  }
}
