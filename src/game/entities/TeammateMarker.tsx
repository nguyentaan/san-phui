import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Mesh, MeshBasicMaterial } from 'three'
import { gameRuntime } from '../core/GameRuntime'
import { match } from '../systems/Match'
import type { Squad } from '../systems/Squad'

/** Ring under the teammate that S or A passes to, or without the ball, the one Q switches to. */
export function TeammateMarker({ squad }: { squad: Squad }) {
  const ring = useRef<Mesh<never, MeshBasicMaterial>>(null)
  useFrame(() => {
    if (!ring.current) return
    const { controllingBall, ballPosition, playerFacing } = gameRuntime
    const phase = match.getState().phase
    const mate = phase.kind === 'restart' && phase.restart.team === 1 && (phase.restart.kind === 'line' || phase.restart.kind === 'corner')
      ? squad.findPass(ballPosition, playerFacing)
      : phase.kind === 'playing'
      ? controllingBall ? squad.findPass(ballPosition, playerFacing) : squad.nearestMate(ballPosition)
      : undefined
    ring.current.visible = !!mate
    if (!mate) return
    ring.current.position.set(mate.x, 0.02, mate.z)
    ring.current.material.color.set(controllingBall || phase.kind === 'restart' ? '#7DD3FC' : '#FFFFFF')
  })
  return <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
    <ringGeometry args={[0.46, 0.54, 32]} />
    <meshBasicMaterial transparent opacity={0.8} />
  </mesh>
}
