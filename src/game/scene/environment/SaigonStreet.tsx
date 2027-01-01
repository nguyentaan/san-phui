import { useEffect, useMemo } from 'react'
import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { toon } from '../toon'

import { STREET_BUILDINGS } from '../../maps/configurations/saigonStreet'

const urls = STREET_BUILDINGS.map(b => `/maps/saigon-street/${b.file}`)

export function SaigonStreet() {
  const models = useLoader(GLTFLoader, urls)
  const geometry = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    models.forEach(({ scene }, i) => {
      scene.updateWorldMatrix(true, true)
      const { x, z, scale } = STREET_BUILDINGS[i]
      const world = new THREE.Matrix4().makeScale(scale, scale, scale).setPosition(x, 0, z)
      scene.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return
        const part = object.geometry.clone() as THREE.BufferGeometry
        part.applyMatrix4(world.clone().multiply(object.matrixWorld))
        // Keep compatible vertex formats even if the Blender exporter changes its colour packing.
        const color = part.getAttribute('color')
        const rgb = new Float32Array(color.count * 3)
        for (let v = 0; v < color.count; v++) {
          rgb[v * 3] = color.getX(v)
          rgb[v * 3 + 1] = color.getY(v)
          rgb[v * 3 + 2] = color.getZ(v)
        }
        part.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
        for (const name of Object.keys(part.attributes)) if (!['position', 'normal', 'color'].includes(name)) part.deleteAttribute(name)
        if (!part.index) part.setIndex(Array.from({ length: part.attributes.position.count }, (_, j) => j))
        parts.push(part)
      })
    })
    const merged = mergeGeometries(parts)
    parts.forEach(part => part.dispose())
    if (!merged) throw new Error('Unable to batch the Saigon street buildings')
    merged.computeBoundingSphere()
    return merged
  }, [models])
  const material = useMemo(() => toon({ vertexColors: true, side: THREE.DoubleSide }), [])
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])
  return <mesh name="saigon-street-buildings" geometry={geometry} material={material} receiveShadow />
}
