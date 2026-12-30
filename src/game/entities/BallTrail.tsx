import { match } from '../systems/Match'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { gameRuntime as game } from '../core/GameRuntime'
import { INK } from './comic'

const count = 24
/** Offsets across the ribbon as [fill half width, ink width]: ink, fill, ink, with doubled vertices so the edge stays hard. */
const ACROSS = [[-1, -1], [-1, 0], [-1, 0], [1, 0], [1, 0], [1, 1]] as const

function createTrail() {
  const geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(count * 18), 3).setUsage(T.DynamicDrawUsage)
  const tint = new T.BufferAttribute(new Float32Array(count * 18), 3)
  const indices: number[] = []
  for (let i = 1; i < count; i++) {
    for (let band = 0; band < 6; band += 2) {
      const b = i * 6 + band, a = b - 6
      indices.push(a, a + 1, b, b, a + 1, b + 1)
    }
  }
  geometry.setIndex(indices)
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', tint)
  return {
    geometry, position, tint, id: -1, age: 0, length: 0,
    samples: Array.from({length:count}, () => new T.Vector3()),
    times: new Float32Array(count),
    tangent: new T.Vector3(), across: new T.Vector3(), view: new T.Vector3(),
    hot: new T.Color('#ffd23f'), special: new T.Color('#ff4a1f'), cool: new T.Color('#8fdcff'), plain: new T.Color('#fff6df'),
  }
}

/** A single flat, ink-edged ribbon facing the camera, sampled in world space, independent of ball spin. */
export function BallTrail({ radius }: { radius: number }) {
  const mesh = useRef<T.Mesh>(null)
  const asset = useMemo(() => createTrail(), [])
  const state = useRef(asset)
  useFrame(({camera}, delta) => {
    const trail = state.current
    const ribbon = mesh.current
    const matchState = match.getState()
    if (!ribbon || matchState.paused) return
    // Keep the F4 goal cinematic clean: no shot trail over the impact/hero overlay.
    const phase = matchState.phase
    if (matchState.size > 0 && phase.kind === 'result' && (phase.result === 'goal' || phase.result === 'away')) {
      ribbon.visible = false
      trail.length = 0
      return
    }
    const { samples, times, position, tint, tangent, across, view } = trail
    const shot = game.strikeKind === 'kick'
    if (trail.id !== game.strikeId) {
      trail.id = game.strikeId
      trail.age = 0
      trail.length = 1
      samples[0].copy(game.strikeOrigin)
      times[0] = 0
      const fill = !shot ? trail.plain : game.specialStrikeId === game.strikeId ? trail.special : game.strikeTeam > 0 ? trail.hot : trail.cool
      for (let i = 0; i < count * 6; i++) {
        const color = i % 6 === 2 || i % 6 === 3 ? fill : INK
        tint.setXYZ(i, color.r, color.g, color.b)
      }
      tint.needsUpdate = true
    }
    trail.age += delta
    const power = shot && game.powerShot
    const special = shot && game.specialStrikeId === game.strikeId
    const lifetime = special ? 0.42 : power ? 0.28 : shot ? 0.175 : 0.125
    const speed = game.ballVelocity.length()
    if (!game.strikeKind || game.controllingBall || trail.age > (shot ? 1.35 : 1) ||
        speed < 2 || delta > 0.2 || game.ballPosition.distanceToSquared(samples[0]) > 36) trail.length = 0
    ribbon.visible = false
    if (!trail.length) return

    if (samples[0].distanceToSquared(game.ballPosition) > 0.0001) {
      trail.length = Math.min(count,trail.length+1)
      for (let i=trail.length-1;i>0;i--) {
        samples[i].copy(samples[i-1])
        times[i] = times[i-1]
      }
      samples[0].copy(game.ballPosition)
      times[0] = trail.age
    }
    if (trail.length < 2) return
    const fade = Math.max(0, Math.min(1,(speed-2)/5,((shot ? 1.35 : 1)-trail.age)/0.2))
    const width = radius * (special ? 2.1 : power ? 1.15 : shot ? 0.75 : 0.45) * fade
    for (let i=0;i<trail.length;i++) {
      const p = samples[i]
      const t = Math.min(1,Math.max(0,(trail.age-times[i])/lifetime))
      tangent.subVectors(samples[Math.max(0,i-1)],samples[Math.min(trail.length-1,i+1)])
      view.subVectors(camera.position,p)
      across.crossVectors(tangent,view).normalize()
      // Pinched at the ball, so the ball's own outline stays clear.
      const half = width * (1-t) * Math.min(1, 0.3 + i * 0.35)
      const edge = Math.min(half, radius * 0.24)
      for (let v = 0; v < 6; v++) {
        const reach = ACROSS[v][0] * half + ACROSS[v][1] * edge
        position.setXYZ(6*i+v, p.x+across.x*reach, p.y+across.y*reach, p.z+across.z*reach)
      }
    }
    position.needsUpdate = true
    trail.geometry.setDrawRange(0,(trail.length-1)*18)
    ribbon.visible = true
  })
  return <mesh ref={mesh} geometry={asset.geometry} frustumCulled={false} visible={false}>
    <meshBasicMaterial vertexColors side={T.DoubleSide} toneMapped={false} />
  </mesh>
}
