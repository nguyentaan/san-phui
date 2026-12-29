import { match } from '../systems/Match'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { gameRuntime as game } from '../core/GameRuntime'

const count = 24

function createTrail() {
  const geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(count * 6), 3).setUsage(T.DynamicDrawUsage)
  const tint = new T.BufferAttribute(new Float32Array(count * 8), 4).setUsage(T.DynamicDrawUsage)
  const indices: number[] = []
  for (let i = 2; i < count * 2; i += 2) indices.push(i-2,i-1,i, i,i-1,i+1)
  geometry.setIndex(indices)
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', tint)
  return {
    geometry, position, tint, id: game.strikeId, age: 0, length: 0,
    samples: Array.from({length:count}, () => new T.Vector3()),
    times: new Float32Array(count),
    tangent: new T.Vector3(), across: new T.Vector3(), view: new T.Vector3(),
    color: new T.Color(), hot: new T.Color('#ff902b'), cool: new T.Color('#26cfff'),
    white: new T.Color('#fffde6'),
  }
}

/** A single camera-facing ribbon sampled in world space, independent of ball spin. */
export function BallTrail({ radius }: { radius: number }) {
  const mesh = useRef<T.Mesh>(null)
  const asset = useMemo(() => createTrail(), [])
  const state = useRef(asset)
  useFrame(({camera}, delta) => {
    const trail = state.current
    const ribbon = mesh.current
    if (!ribbon || match.getState().paused) return
    const { samples, times, position, tint, tangent, across, view, color } = trail
    if (trail.id !== game.strikeId) {
      trail.id = game.strikeId
      trail.age = 0
      trail.length = 1
      samples[0].copy(game.strikeOrigin)
      times[0] = 0
    }
    trail.age += delta
    const shot = game.strikeKind === 'kick'
    const power = shot && game.powerShot
    const lifetime = power ? 0.28 : shot ? 0.175 : 0.125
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
    const fade = Math.min(1,(speed-2)/5,((shot ? 1.35 : 1)-trail.age)/0.2)
    for (let i=0;i<trail.length;i++) {
      const p = samples[i]
      const t = Math.min(1,Math.max(0,(trail.age-times[i])/lifetime))
      tangent.subVectors(samples[Math.max(0,i-1)],samples[Math.min(trail.length-1,i+1)])
      view.subVectors(camera.position,p)
      across.crossVectors(tangent,view).normalize().multiplyScalar(radius * (power ? 1.48 : shot ? 0.92 : 0.62) * (1-t))
      position.setXYZ(2*i,p.x-across.x,p.y-across.y,p.z-across.z)
      position.setXYZ(2*i+1,p.x+across.x,p.y+across.y,p.z+across.z)
      color.copy(trail.white).lerp(shot && game.strikeTeam > 0 ? trail.hot : trail.cool, Math.min(1,t*3.5))
      const alpha = fade * (1-t) * (shot ? 0.88 : 0.72)
      tint.setXYZW(i*2,color.r,color.g,color.b,alpha)
      tint.setXYZW(i*2+1,color.r,color.g,color.b,alpha)
    }
    position.needsUpdate = tint.needsUpdate = true
    trail.geometry.setDrawRange(0,(trail.length-1)*6)
    ribbon.visible = true
  })
  return <mesh ref={mesh} geometry={asset.geometry} frustumCulled={false} visible={false}>
    <meshBasicMaterial vertexColors transparent depthWrite={false} side={T.DoubleSide} forceSinglePass toneMapped={false} />
  </mesh>
}