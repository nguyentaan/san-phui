import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { match } from '../../systems/Match'
import { toon } from '../toon'

const cloth = toon({})

const tops = ['#f3b7a6', '#fdd97a', '#8fc7c0', '#f1ecdc', '#a9bd8a', '#d9a9cf']
const skin = ['#f7b47f', '#d58a56', '#e8aa7c']
const positions = [-12.4,-11.6,-10.9,-9.9,-6.8,-6.1,-5.4,-4.6,-3.25,-2.45,2.3,3.1,4.45,5.2,6,6.7,7.4,13.1,13.8]
const parts = 8

/** Spectators share one instanced draw, including arms raised after a goal. */
export function Supporters() {
  const crowd = useRef<THREE.InstancedMesh>(null)
  const pose = useMemo(() => new THREE.Object3D(), [])
  const color = useMemo(() => new THREE.Color(), [])
  const time = useRef(0)
  useFrame((_, delta) => {
    const mesh = crowd.current
    if (!mesh || match.getState().paused) return
    const phase = match.getState().phase
    const cheering = phase.kind === 'result' && (phase.result === 'goal' || phase.result === 'away')
    time.current += Math.min(delta, 0.05)
    const updateColor = !mesh.instanceColor
    for (let i = 0; i < positions.length; i++) {
      const x = positions[i], z = -10.65 - (i % 3) * 0.32
      const pulse = Math.sin(time.current * (cheering ? 8 : 2.3) + i * 4.8)
      const y = 0.94 + 0.055 * (i % 4) + pulse * (cheering ? 0.105 : 0.013)
      const shirt = tops[(i * 5 + Math.floor(i / 3)) % tops.length]
      const face = skin[i % skin.length]
      const draw = (part: number, px: number, py: number, pz: number, w: number, h: number, d: number, paint: string, roll = 0) => {
        pose.position.set(x + px, py, z + pz)
        pose.rotation.set(0, -x * 0.038, roll)
        pose.scale.set(w, h, d)
        pose.updateMatrix()
        mesh.setMatrixAt(i * parts + part, pose.matrix)
        if (updateColor) mesh.setColorAt(i * parts + part, color.set(paint))
      }
      draw(0, 0, y, 0, 0.27, 0.38, 0.18, shirt)
      draw(1, 0, y+0.49, 0, 0.205, 0.235, 0.2, face)
      draw(2, 0, y+0.62, -0.04, 0.215, 0.155, 0.22, '#251e22')
      draw(3, 0, y-0.3, 0, 0.24, 0.19, 0.16, '#222d3c')
      for (const side of [-1,1]) {
        const lift = cheering ? 2.4 + pulse * 0.34 : 0.3 + 0.12 * pulse
        draw(side === -1 ? 4 : 5, side*0.12, 0.33, 0, 0.095, 0.36, 0.11, '#28303b')
        draw(side === -1 ? 6 : 7, side*(0.24 + 0.24*Math.sin(lift)), y+0.18-0.24*Math.cos(lift), 0.06,
          0.08, 0.29, 0.085, face, side*lift)
      }
    }
    mesh.instanceMatrix.needsUpdate = true
    if (updateColor && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })
  return <instancedMesh ref={crowd} args={[undefined, undefined, positions.length * parts]} frustumCulled={false}>
    <sphereGeometry args={[1, 7, 4]} />
    <primitive object={cloth} attach="material" />
  </instancedMesh>
}
