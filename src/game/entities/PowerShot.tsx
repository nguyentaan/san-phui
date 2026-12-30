import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gameRuntime as game } from '../core/GameRuntime'
import { match } from '../systems/Match'
import { INK, sprayGeometry } from './comic'

const count = 18
const forward = new THREE.Vector3(0, 0, 1)
const SPRAY = sprayGeometry()

/** A spray of inked ticks behind the kick and a fan of inked speed lines. */
export function PowerShot() {
  const root = useRef<THREE.Group>(null)
  const lines = useRef<THREE.InstancedMesh>(null)
  const edges = useRef<THREE.InstancedMesh>(null)
  const spray = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>(null)
  const setup = useMemo(() => ({
    id: -1, age: 1, special: false, pose: new THREE.Object3D(), direction: new THREE.Vector3(),
    color: new THREE.Color(), flight: new THREE.Vector3(), turn: new THREE.Quaternion(), reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  }), [])
  const animation = useRef(setup)
  useFrame(({ camera }, delta) => {
    const state = animation.current
    const group = root.current, sparks = lines.current, edge = edges.current, kick = spray.current
    const matchState = match.getState()
    if (!group || !sparks || !edge || !kick || matchState.paused || state.reduced) return
    // Keep the F4 goal cinematic clean: no power-shot spray over the impact/hero overlay.
    const phase = matchState.phase
    if (matchState.size > 0 && phase.kind === 'result' && (phase.result === 'goal' || phase.result === 'away')) {
      group.visible = false
      kick.visible = false
      return
    }
    if (state.id !== game.strikeId) {
      state.id = game.strikeId
      state.age = game.powerShot ? 0 : 1
      state.direction.copy(game.ballVelocity).normalize()
      group.quaternion.setFromUnitVectors(forward, state.direction)
      kick.position.copy(game.strikeOrigin)
      state.special = game.specialStrikeId === game.strikeId
      kick.material.color.set(state.special ? '#ff5a2a' : game.strikeTeam > 0 ? '#ffd23f' : '#8fdcff')
      for (let i = 0; i < count; i++) {
        const hue = state.special ? (i % 2 ? '#e5232b' : '#ff8a1f') : game.strikeTeam > 0 ? (i % 2 ? '#ff7a2f' : '#ffd23f') : (i % 2 ? '#3f8fe0' : '#8fdcff')
        sparks.setColorAt(i, state.color.set(i % 3 ? hue : '#fff6df'))
      }
      if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true
    }
    state.age += Math.min(delta, 0.05)
    const t = state.age
    group.visible = game.strikeKind === 'kick' && t < 0.85 && !game.controllingBall && game.ballVelocity.dot(state.direction) > 5
    kick.visible = group.visible && t < 0.24
    if (!group.visible) return
    // Turned on screen so the fan trails the ball's flight.
    const flight = state.flight.copy(state.direction).applyQuaternion(state.turn.copy(camera.quaternion).invert())
    kick.quaternion.copy(camera.quaternion)
    kick.rotateZ(Math.atan2(flight.y, flight.x))
    // Big enough to start behind the shooter. Mirrored for a shot to the left, so it still leans downwards.
    const big = state.special ? 1.7 : 1
    const size = Math.min(1.45, 1.1 + t * 4) * big
    kick.scale.set(size, flight.x < 0 ? -size : size, size)
    group.position.copy(game.ballPosition)
    group.scale.set(big, big, state.special ? 1.4 : 1)
    const pose = state.pose
    for (let i = 0; i < count; i++) {
      const angle = i * 2.4 + t * 9
      const life = (i * 0.618 + t * 4) % 1
      const distance = 0.16 + 0.48 * life
      const thickness = (0.03 + (i % 3) * 0.016) * (1 - life)
      const length = Math.min(0.6 + life * 2.3, t * 16)
      pose.position.set(Math.cos(angle) * distance, Math.sin(angle) * distance, -length * 0.55)
      pose.rotation.set(Math.PI / 2, 0, 0)
      pose.scale.set(thickness, length, thickness)
      pose.updateMatrix()
      sparks.setMatrixAt(i, pose.matrix)
      // The ink line is the same cone, a little fatter, seen from inside.
      pose.scale.set(thickness && thickness + 0.022, length + 0.06, thickness && thickness + 0.022)
      pose.updateMatrix()
      edge.setMatrixAt(i, pose.matrix)
    }
    sparks.instanceMatrix.needsUpdate = edge.instanceMatrix.needsUpdate = true
  })
  return <>
    <mesh ref={spray} geometry={SPRAY} visible={false} renderOrder={4}>
      <meshBasicMaterial vertexColors side={THREE.DoubleSide} toneMapped={false} depthTest={false} depthWrite={false} />
    </mesh>
    <group ref={root} visible={false}>
      <instancedMesh ref={edges} args={[undefined, undefined, count]} frustumCulled={false}>
        <coneGeometry args={[1, 1, 4]} />
        <meshBasicMaterial color={INK} side={THREE.BackSide} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={lines} args={[undefined, undefined, count]} frustumCulled={false}>
        <coneGeometry args={[1, 1, 4]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  </>
}
