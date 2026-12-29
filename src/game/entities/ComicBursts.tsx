import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { onGameEvent } from '../core/GameEvents'
import { gameRuntime as game } from '../core/GameRuntime'
import { match } from '../systems/Match'
import { burstGeometry, puffGeometry } from './comic'

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
// Built once and shared, so a mode change leaves nothing on the GPU.
const BURST = burstGeometry(), PUFF = puffGeometry()

function createPool(size: number) {
  return {
    next: 0,
    live: false,
    slots: Array.from({ length: size }, () => ({ age: 1, life: 1, size: 0, spin: 0, color: '', at: new THREE.Vector3() })),
  }
}
type Pool = ReturnType<typeof createPool>

/** The oldest slot is reused, so a busy moment drops nothing new. */
function spawn(pool: Pool, at: THREE.Vector3, size: number, life: number, color: string) {
  const slot = pool.slots[pool.next]
  pool.next = (pool.next + 1) % pool.slots.length
  slot.at.copy(at)
  Object.assign(slot, { age: 0, life, size, color, spin: pool.next * 2.1 })
  pool.live = true
}

/** Comic impacts for saves, the post and tackles, and dust under a slide. Two pooled draws. */
export function ComicBursts() {
  const stars = useRef<THREE.InstancedMesh>(null)
  const puffs = useRef<THREE.InstancedMesh>(null)
  const assets = useMemo(() => ({
    hits: createPool(6), dust: createPool(12),
    pose: new THREE.Object3D(), color: new THREE.Color(), at: new THREE.Vector3(), nextPuff: 0,
  }), [])
  const state = useRef(assets)

  useEffect(() => {
    if (reduced) return
    const { hits, dust, at } = state.current
    return onGameEvent(event => {
      // A hard shot has its own spray, in PowerShot.
      if (event.kind === 'save') spawn(hits, game.ballPosition, 1.1, 0.4, '#fff6df')
      else if (event.kind === 'post') spawn(hits, game.ballPosition, 1, 0.35, '#ff8a2a')
      else if (event.kind === 'tackle') {
        spawn(hits, game.ballPosition, 0.9, 0.3, '#ffd23f')
        for (const side of [-0.45, 0.45]) spawn(dust, at.set(game.ballPosition.x + side, 0.25, game.ballPosition.z), 0.42, 0.45, '#f3ddb0')
      }
    })
  }, [])

  useFrame(({ camera }, delta) => {
    const { hits, dust, pose, color, at } = state.current
    const matchState = match.getState()
    if (matchState.paused) return
    // Keep the F4 goal cinematic clean: hide shot/save/tackle bursts while a match goal result plays.
    const phase = matchState.phase
    if (matchState.size > 0 && phase.kind === 'result' && (phase.result === 'goal' || phase.result === 'away')) {
      if (stars.current) stars.current.visible = false
      if (puffs.current) puffs.current.visible = false
      hits.live = false
      dust.live = false
      return
    }
    if (!reduced && game.action === 'tackle' && game.actionTime < 0.55) {
      state.current.nextPuff -= delta
      if (state.current.nextPuff <= 0) {
        state.current.nextPuff = 0.07
        spawn(dust, at.set(game.playerPosition.x, 0.18, game.playerPosition.z + 0.15), 0.34, 0.4, '#f3ddb0')
      }
    } else state.current.nextPuff = 0
    const draw = (mesh: THREE.InstancedMesh | null, pool: Pool, star: boolean) => {
      if (!mesh) return
      mesh.visible = pool.live
      if (!pool.live) return
      pool.live = false
      pool.slots.forEach((slot, i) => {
        slot.age += Math.min(delta, 0.05)
        const t = slot.age / slot.life
        let scale = 0
        if (t < 1) {
          pool.live = true
          // Snap out, overshoot, then hold. Dust swells and shrinks away as it rises.
          scale = slot.size * (star ? Math.min(1.12, 0.45 + t * 4) - Math.max(0, t - 0.2) * 0.12 : Math.sin(Math.PI * (0.18 + 0.82 * t)))
        }
        pose.position.copy(slot.at)
        if (!star) pose.position.y += t * 0.25
        pose.quaternion.copy(camera.quaternion)
        if (star) pose.rotateZ(slot.spin)
        pose.scale.setScalar(scale)
        pose.updateMatrix()
        mesh.setMatrixAt(i, pose.matrix)
        mesh.setColorAt(i, color.set(slot.color || '#fff'))
      })
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    draw(stars.current, hits, true)
    draw(puffs.current, dust, false)
  })

  return <>
    <instancedMesh ref={puffs} args={[PUFF, undefined, assets.dust.slots.length]} frustumCulled={false} visible={false}>
      <meshBasicMaterial vertexColors toneMapped={false} />
    </instancedMesh>
    <instancedMesh ref={stars} args={[BURST, undefined, assets.hits.slots.length]} frustumCulled={false} visible={false} renderOrder={4}>
      <meshBasicMaterial vertexColors toneMapped={false} depthTest={false} depthWrite={false} />
    </instancedMesh>
  </>
}
