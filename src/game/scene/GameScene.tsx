import { useMemo } from 'react'
import { useStore } from 'zustand'
import { Squad } from '../systems/Squad'
import { match } from '../systems/Match'
import { ComicBursts } from '../entities/ComicBursts'
import { TeammateMarker } from '../entities/TeammateMarker'
import { FieldBot } from '../entities/FieldBot'
import { Goalkeeper } from '../entities/Goalkeeper'
import { Football } from '../entities/Football'
import { CuboidCollider, Physics, RigidBody } from '@react-three/rapier'
import { SidelineCamera } from '../camera/SidelineCamera'
import { useGameLoop } from '../core/GameLoop'
import { getFieldBounds } from '../core/FieldBounds'
import { pitchFor } from '../core/GameConfig'
import { ChibiPlayer } from '../entities/ChibiPlayer'
import type { MapConfig } from '../../shared/types/game'
import { Environment } from './Environment'
import { SAIGON_STREET_ID } from '../maps/configurations/saigonStreet'
import { Pitch } from './Pitch'

function GameLoop() {
  useGameLoop()
  return null
}

/** Active match scene: only the selected map's content is mounted. */
export function GameScene({ config }: { config: MapConfig }) {
  const size = useStore(match, state => state.size)
  const challenge = useStore(match, state => !!state.challenge)
  const cup = useStore(match, state => !!state.cup)
  const paused = useStore(match, state => state.paused || !!state.special)
  // The cup and 5v5 are one size. A new team stops the last match's shirt numbers naming the new bodies.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const squad = useMemo(() => size ? new Squad(size) : undefined, [size, cup])
  const pitch = useMemo(() => pitchFor(config.pitch, size), [config.pitch, size])
  const { halfLength, halfWidth } = getFieldBounds(pitch)
  const spawn = challenge ? { x: halfLength - 10.5, z: 0 } : config.spawnPoints.player
  // The back stop leaves room for the pocket to stretch behind the goal.
  const fenceHalfL = halfLength + Math.max(1.2, pitch.goalDepth + 0.85)
  const fenceHalfW = halfWidth + 1.2

  return (
    <Physics gravity={[0, -9.81, 0]} paused={paused}>
      <SidelineCamera />
      <GameLoop />
      <Environment config={config} />
      <Pitch config={pitch} street={config.id === SAIGON_STREET_ID} />
      <group key={challenge ? 'challenge' : cup ? 'cup' : size}>
        <ChibiPlayer squad={squad} spawn={spawn} pitch={pitch} />
        <Football squad={squad} pitch={pitch} spawn={[spawn.x + 0.75, spawn.z]} />
        {squad?.players.map(p => <FieldBot key={p.side * p.original} player={p} />)}
        {squad && <TeammateMarker squad={squad} />}
        <ComicBursts />
        {size !== 1 && <Goalkeeper x={halfLength - 1} pitch={pitch} />}
        {size >= 2 && <Goalkeeper x={1 - halfLength} pitch={pitch} />}
      </group>
      <RigidBody type="fixed" colliders={false} name="pitch-bounds">
        <CuboidCollider args={[fenceHalfL + 1, 0.1, fenceHalfW + 1]} position={[0, -0.1, 0]} />
        <CuboidCollider args={[fenceHalfL, 1.5, 0.12]} position={[0, 1.5, -fenceHalfW]} />
        <CuboidCollider args={[fenceHalfL, 1.5, 0.12]} position={[0, 1.5, fenceHalfW]} />
        <CuboidCollider args={[0.12, 1.5, fenceHalfW]} position={[-fenceHalfL, 1.5, 0]} />
        <CuboidCollider args={[0.12, 1.5, fenceHalfW]} position={[fenceHalfL, 1.5, 0]} />
      </RigidBody>
    </Physics>
  )
}

