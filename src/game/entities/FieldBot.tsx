import type { PlayerMotionSample } from '../../shared/types/animation'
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
  const previousFacing = useRef(player.facing)
  const motion = useRef<PlayerMotionSample>({ speed: 0, localRight: 0, localForward: 1, acceleration: 0, turnRate: 0 })
  useFrame((_, delta) => {
    const old = previous.current
    const next = { x: player.x, z: player.z }
    const measured = stepSpeed(old, next, delta)
    speed.current = measured
    previous.current = next
    // Local movement direction and cadence inputs for the locomotion state machine.
    const step = Math.max(delta, 1e-4)
    const dx = next.x - old.x, dz = next.z - old.z
    const moveLength = Math.hypot(dx, dz)
    const cf = Math.cos(player.facing), sf = Math.sin(player.facing)
    const localRight = moveLength > 1e-4 ? (dx * cf - dz * sf) / moveLength : 0
    const localForward = moveLength > 1e-4 ? (dx * sf + dz * cf) / moveLength : 1
    const facingDelta = Math.atan2(Math.sin(player.facing - previousFacing.current), Math.cos(player.facing - previousFacing.current))
    const m = motion.current
    const acceleration = (measured - m.speed) / step
    m.speed = measured
    m.localRight = localRight
    m.localForward = localForward
    m.acceleration = Number.isFinite(acceleration) ? Math.max(-120, Math.min(120, acceleration)) : 0
    m.turnRate = Math.abs(facingDelta) > 1.5 ? 0 : Number.isFinite(facingDelta) ? Math.max(-24, Math.min(24, facingDelta / step)) : 0
    previousFacing.current = player.facing
    // Publish the measured motion for a control handoff (Squad.swap captures it for the human's seed).
    player.storeMotion(m)
    const target = { x: player.x, y: 0, z: player.z }
    // The swapped-out body holds its rendered spot until the human's handoff step runs in the same
    // paired frame; its physics body still snaps immediately (kept outside the visual gate).
    const holdVisual = player.snapPending
    const rb = body.current
    if (rb) {
      const pos = rb.translation()
      // A handoff moves the old human body in one step: snap the rigid body so the avatar does not
      // slide between spots while the newly controlled human takes over the receiver's position.
      if (player.snap || Math.hypot(pos.x-player.x, pos.z-player.z) > 2) {
        rb.setTranslation(target, true)
        if (!holdVisual) player.consumeSnap()
      }
      rb.setNextKinematicTranslation(target)
    }
    if (!holdVisual) {
      // The physics stepper runs first in the frame; render the bot at its authoritative squad position
      // so a handoff teleport swaps both avatars in the same frame with no gap or interpolation trail.
      const anchor = visual.current?.parent
      if (anchor) anchor.position.set(player.x, 0, player.z)
      if (visual.current) visual.current.rotation.y = player.facing
    }
  })
  return <RigidBody ref={body} name={String(player.side * player.number)} type="kinematicPosition" colliders={false} position={[player.x, 0, player.z]}>
    <CapsuleCollider args={[0.35, 0.32]} position={[0, 0.67, 0]} />
    <group ref={visual}>
      <PlayerModel team={player.side === 1 ? 'home' : 'away'} number={player.number}
        scale={PLAYER_ASSET_CONFIG.scale} animation={player.animation} speed={speed} motion={motion}
        playbackRef={player.playbackRef} />
    </group>
    <NameTag team={player.side} number={player.number} headTop={1.90} />
  </RigidBody>
}
