import { duel } from '../systems/Duel'
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CapsuleCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import type { PitchConfig, Vec2 } from '../../shared/types/game'
import { inputManager } from '../controls/InputManager'
import { gameRuntime } from '../core/GameRuntime'
import { PLAYER_CONFIG } from '../core/GameConfig'
import { PLAYER_ASSET_CONFIG } from '../core/AssetConfig'
import { getFieldBounds } from '../core/FieldBounds'
import { updateMovement, type MovementState } from '../systems/MovementSystem'
import { PlayerModel, type PlayerAnimationState } from './player/PlayerModel'
import { ACTION_DURATION, type PlayerAnimation } from './player/PlayerAnimations'

const BODY_CENTER_Y = PLAYER_CONFIG.height / 2
const HALF_HEIGHT = Math.max(0.01, (PLAYER_CONFIG.height - PLAYER_CONFIG.radius * 2) / 2)
const bindings = { KeyE: 'pass', KeyQ: 'tackle', KeyF: 'fall', KeyC: 'celebrate' } as const

/** Physics/controller wrapper. All appearance and joint animation live in PlayerModel. */
export function ChibiPlayer({ spawn, pitch }: { spawn: Vec2; pitch: PitchConfig }) {
  const body = useRef<RapierRigidBody>(null)
  const visual = useRef<THREE.Group>(null)
  const animation = useRef<PlayerAnimationState['current']>('idle')
  const action = useRef<{ name: keyof typeof ACTION_DURATION; time: number } | null>(null)
  const movement = useRef<MovementState>({ position: { ...spawn }, velocity: { x: 0, z: 0 }, facing: Math.PI / 2 })
  const delay = useRef(0)
  const bounds = getFieldBounds(pitch)
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05), state = movement.current
    const sprinting = inputManager.isSprinting()
    const result = duel.getState().result
    const reset = inputManager.consume('KeyR')
    const released = inputManager.consume('shoot')
    const direction = inputManager.getMoveDirection()
    if (result) delay.current += dt
    if (reset || delay.current >= 1.65) {
      delay.current = 0
      inputManager.resetAim()
      action.current = null
      gameRuntime.resetBall = true
      gameRuntime.charging = false
      gameRuntime.shotPower = 0
      duel.setState({ result: '', power: 0, aim: 0 })
      state.position = { ...spawn }
      state.velocity = { x: 0, z: 0 }
      state.facing = Math.PI / 2
      body.current?.setTranslation({ ...spawn, y: BODY_CENTER_Y }, true)
    } else if (result) {
      animation.current = result === 'goal' ? 'celebrate' : 'idle'
      return
    } else if (!action.current && (inputManager.isCharging() || released)) {
      if (!gameRuntime.charging) gameRuntime.shotPower = 0
      gameRuntime.shotPower = Math.min(1, gameRuntime.shotPower + dt / 0.95)
      gameRuntime.shotAim = inputManager.shotDirection()
      gameRuntime.charging = !released
      if (released) {
        action.current = { name: 'kick', time: 0 }
        gameRuntime.ballActionConsumed = false
      }
      duel.setState({ power: released ? 0 : Math.ceil(gameRuntime.shotPower * 20) * 5, aim: gameRuntime.shotAim })
    } else {
      if (gameRuntime.charging) duel.setState({ power: 0 })
      gameRuntime.charging = false
    }
    if (!reset && !result) {
      updateMovement(state, direction, sprinting, dt, bounds.halfLength, bounds.halfWidth)
      if (duel.getState().aim !== inputManager.shotDirection()) duel.setState({ aim: inputManager.shotDirection() })
    }
    body.current?.setNextKinematicTranslation({ x: state.position.x, y: BODY_CENTER_Y, z: state.position.z })
    if (visual.current) visual.current.rotation.y = state.facing
    for (const [key, name] of Object.entries(bindings)) {
      if (inputManager.consume(key) && !action.current && !gameRuntime.charging) {
        action.current = { name, time: 0 }
        gameRuntime.ballActionConsumed = false
      }
    }
    if (action.current) {
      action.current.time += dt
      if (action.current.time >= ACTION_DURATION[action.current.name]) action.current = null
    }
    const speed = Math.hypot(state.velocity.x, state.velocity.z)
    animation.current = action.current?.name ?? (speed < 0.15 ? 'idle' : speed < 3 ? 'walk' : sprinting ? 'sprint' : 'run')
    gameRuntime.action = action.current?.name as PlayerAnimation ?? null
    gameRuntime.actionTime = action.current?.time ?? 0
    gameRuntime.playerPosition.set(state.position.x, BODY_CENTER_Y, state.position.z)
    gameRuntime.playerVelocity.set(state.velocity.x, 0, state.velocity.z)
    gameRuntime.playerFacing = state.facing
    gameRuntime.isSprinting = sprinting
  })
  return <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[spawn.x, BODY_CENTER_Y, spawn.z]} name="human-player">
    <CapsuleCollider args={[HALF_HEIGHT, PLAYER_CONFIG.radius]} />
    <group ref={visual}>
      <group position={[0, -BODY_CENTER_Y, 0]}>
        <PlayerModel team="home" number={10} scale={PLAYER_ASSET_CONFIG.scale} animation={animation} />
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -BODY_CENTER_Y + 0.02, 0]}>
        <ringGeometry args={[0.46, 0.55, 32]} />
        <meshBasicMaterial color="#F5CB68" />
      </mesh>
    </group>
  </RigidBody>
}
