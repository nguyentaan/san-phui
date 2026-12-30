import { useStore } from 'zustand'
import { match } from '../systems/Match'
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RigidBody, CapsuleCollider, type RapierRigidBody } from '@react-three/rapier'
import type { Group } from 'three'
import type { Outfielder } from '../systems/Outfielder'
import { PlayerModel } from './player/PlayerModel'
import { stepSpeed } from './player/PlayerAnimations'
import { NameTag } from './NameTag'
import { PLAYER_ASSET_CONFIG } from '../core/AssetConfig'

export function FieldBot({ player }: { player: Outfielder }) {
  useStore(match, state => state.number)
  const body = useRef<RapierRigidBody>(null)
  const visual = useRef<Group>(null)
  const speed = useRef(0)
  const previous = useRef({ x: player.x, z: player.z })
  useFrame((_, delta) => {
    const next = { x: player.x, z: player.z }
    speed.current = stepSpeed(previous.current, next, delta)
    previous.current = next
    const target = { x: player.x, y: 0, z: player.z }
    const rb = body.current
    if (rb) {
      const pos = rb.translation()
      if (Math.hypot(pos.x-player.x, pos.z-player.z) > 2) rb.setTranslation(target, true)
      rb.setNextKinematicTranslation(target)
    }
    if (visual.current) visual.current.rotation.y = player.facing
  })
  return <RigidBody ref={body} name={String(player.side * player.number)} type="kinematicPosition" colliders={false} position={[player.x, 0, player.z]}>
    <CapsuleCollider args={[0.35, 0.32]} position={[0, 0.67, 0]} />
    <group ref={visual}>
      <PlayerModel team={player.side === 1 ? 'home' : 'away'} number={player.number}
        scale={PLAYER_ASSET_CONFIG.scale} animation={player.animation} speed={speed} />
    </group>
    <NameTag team={player.side} number={player.number} headTop={1.90} />
  </RigidBody>
}