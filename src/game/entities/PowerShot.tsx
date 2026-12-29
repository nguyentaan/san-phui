import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gameRuntime as game } from '../core/GameRuntime'
import { match } from '../systems/Match'

const count = 18
const forward = new THREE.Vector3(0, 0, 1)

/** An expanding shock ring and a single instanced fan of tapered speed lines. */
export function PowerShot() {
  const root = useRef<THREE.Group>(null)
  const lines = useRef<THREE.InstancedMesh>(null)
  const wave = useRef<THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>>(null)
  const setup = useMemo(() => ({
    id: -1, age: 1, pose: new THREE.Object3D(), direction: new THREE.Vector3(),
    color: new THREE.Color(), reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  }), [])
  const animation = useRef(setup)
  useFrame((_, delta) => {
    const state = animation.current
    const group = root.current, sparks = lines.current, ring = wave.current
    if (!group || !sparks || !ring || match.getState().paused || state.reduced) return
    if (state.id !== game.strikeId) {
      state.id = game.strikeId
      state.age = game.powerShot ? 0 : 1
      state.direction.copy(game.ballVelocity).normalize()
      group.quaternion.setFromUnitVectors(forward, state.direction)
      ring.position.copy(game.strikeOrigin)
      ring.quaternion.copy(group.quaternion)
      for (let i = 0; i < count; i++) {
        const hue = game.strikeTeam > 0 ? (i % 2 ? '#ff4a18' : '#ffcf36') : (i % 2 ? '#148bff' : '#55ecff')
        sparks.setColorAt(i, state.color.set(i % 3 ? hue : '#fffce3'))
      }
      if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true
    }
    state.age += Math.min(delta, 0.05)
    const t = state.age
    group.visible = game.strikeKind === 'kick' && t < 0.85 && !game.controllingBall && game.ballVelocity.dot(state.direction) > 5
    ring.visible = group.visible && t < 0.24
    if (!group.visible) return
    ring.scale.setScalar(0.18 + 5 * t)
    ring.material.opacity = Math.max(0, 1 - t / 0.24)
    group.position.copy(game.ballPosition)
    const pose = state.pose
    for (let i = 0; i < count; i++) {
      const angle = i * 2.4 + t * 9
      const life = (i * 0.618 + t * 4) % 1
      const distance = 0.16 + 0.48 * life
      const thickness = (0.018 + (i % 3) * 0.013) * (1 - life)
      const length = Math.min(0.6 + life * 2.3, t * 16)
      pose.position.set(Math.cos(angle) * distance, Math.sin(angle) * distance, -length * 0.55)
      pose.rotation.set(Math.PI / 2, 0, 0)
      pose.scale.set(thickness, length, thickness)
      pose.updateMatrix()
      sparks.setMatrixAt(i, pose.matrix)
    }
    sparks.instanceMatrix.needsUpdate = true
  })
  return <>
    <mesh ref={wave} visible={false}>
      <ringGeometry args={[0.94, 1, 48]} />
      <meshBasicMaterial color="#fff6b0" transparent depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
    <group ref={root} visible={false}>
      <instancedMesh ref={lines} args={[undefined, undefined, count]} frustumCulled={false}>
        <coneGeometry args={[1, 1, 4]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  </>
}
