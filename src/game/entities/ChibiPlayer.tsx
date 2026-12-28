import type { Squad } from '../systems/Squad'
import { restartAngle } from '../systems/Restarts'
import { useStore } from 'zustand'
import { assistedShot } from '../systems/BallControlSystem'
import { celebrationOver, match, resetPlay, setShot, tick } from '../systems/Match'
import { useRef } from 'react'
import { CapsuleCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import type { PitchConfig, Vec2 } from '../../shared/types/game'
import { inputManager } from '../controls/InputManager'
import { useGameStep } from '../core/GameLoop'
import { gameRuntime } from '../core/GameRuntime'
import { PLAYER_CONFIG, TACKLE_CONFIG } from '../core/GameConfig'
import { PLAYER_ASSET_CONFIG } from '../core/AssetConfig'
import { getFieldBounds } from '../core/FieldBounds'
import { updateMovement, updateTackle, type MovementState } from '../systems/MovementSystem'
import type { PlayerAnimation, PlayerAnimationState } from '../../shared/types/animation'
import { PlayerModel } from './player/PlayerModel'
import { ACTION_DURATION } from './player/PlayerAnimations'

const BODY_CENTER_Y = PLAYER_CONFIG.height / 2
const HALF_HEIGHT = Math.max(0.01, (PLAYER_CONFIG.height - PLAYER_CONFIG.radius * 2) / 2)
const bindings = { KeyE: 'pass', KeyQ: 'tackle', KeyF: 'fall', KeyC: 'celebrate' } as const

/** Physics/controller wrapper. All appearance and joint animation live in PlayerModel. */
export function ChibiPlayer({ spawn, pitch, squad }: { squad?: Squad; spawn: Vec2; pitch: PitchConfig }) {
  const number = useStore(match, state=>state.number)
  const body = useRef<RapierRigidBody>(null)
  const visual = useRef<THREE.Group>(null)
  const arrow = useRef<THREE.Group>(null)
  const animation = useRef<PlayerAnimationState['current']>('idle')
  const action = useRef<{ name: keyof typeof ACTION_DURATION; time: number } | null>(null)
  const movement = useRef<MovementState>({ position: { ...spawn }, velocity: { x: 0, z: 0 }, facing: Math.PI / 2 })
  const initial = useRef(true)
  const bounds = getFieldBounds(pitch)
  useGameStep('player', rawDelta => {
    const dt = Math.min(rawDelta, 0.05), state = movement.current
    const sprinting = inputManager.isSprinting()
    const { phase, goals, away } = match.getState()
    const result = phase.kind === 'result' ? phase.result : null
    const restart = phase.kind === 'restart' ? phase.restart : null
    const fullTime = phase.kind === 'fullTime'
    const reset = inputManager.consume('KeyR') || initial.current
    initial.current = false
    const released = inputManager.consume('shoot')
    const direction = inputManager.getMoveDirection()
    // No switching mid-action, or a missed tackle would cost nothing.
    if (inputManager.consume('KeyX') && phase.kind === 'playing' && !reset && !action.current &&
        !gameRuntime.charging && !gameRuntime.controllingBall && !squad?.holdingStep) squad?.switchPlayer(gameRuntime.ballPosition)
    if (squad?.handoff && !reset) {
      const next = squad.takeHandoff()!
      state.position = {x:next.x,z:next.z}
      state.facing = next.facing
      state.velocity = {x:0,z:0}
      action.current = null
      gameRuntime.charging = false
      gameRuntime.ballActionConsumed = false
      gameRuntime.playerPosition.set(next.x,BODY_CENTER_Y,next.z)
      gameRuntime.playerVelocity.set(0,0,0)
      body.current?.setTranslation({x:next.x,y:BODY_CENTER_Y,z:next.z},true)
      setShot({power:0})
    }
    if (restart && squad && !reset) {
      const red = restart.team === 1
      const facing = restartAngle(restart,direction)
      const pass = inputManager.consume('KeyE')
      for (const key of ['KeyC','KeyF','KeyQ']) inputManager.consume(key)
      action.current = null
      gameRuntime.action = null
      gameRuntime.charging = false
      gameRuntime.playerVelocity.set(0,0,0)
      state.velocity = {x:0,z:0}
      if (red) {
        if (!squad.hasKeepers || (restart.kind !== 'keeper' && restart.kind !== 'clearance')) state.facing = facing
        gameRuntime.shotAngle = facing
        if (released || pass) gameRuntime.action = pass ? 'pass' : 'kick'
      }
      if (visual.current) visual.current.rotation.y = state.facing
      if (arrow.current) {
        arrow.current.visible = red && (!squad.hasKeepers || (restart.kind !== 'keeper' && restart.kind !== 'clearance'))
        arrow.current.position.x = restart.kind === 'kickoff' ? -state.position.x : 0
        arrow.current.position.z = restart.kind === 'kickoff' ? -state.position.z : 0
        arrow.current.rotation.y = facing
      }
      animation.current = gameRuntime.action ?? 'idle'
      body.current?.setNextKinematicTranslation({...state.position,y:BODY_CENTER_Y})
      return
    }
    if (result) tick(dt)
    if (reset || celebrationOver()) {
      inputManager.resetAim()
      action.current = null
      gameRuntime.kickoffTeam = resetPlay().team
      gameRuntime.resetBall = true
      gameRuntime.charging = false
      gameRuntime.shotPower = 0
      state.position = { ...spawn }
      state.velocity = { x: 0, z: 0 }
      state.facing = Math.PI / 2
      body.current?.setTranslation({ ...spawn, y: BODY_CENTER_Y }, true)
    } else if (result || fullTime) {
      animation.current = result === 'goal' || (fullTime && goals > away) ? 'celebrate' : 'idle'
      if (fullTime && arrow.current) arrow.current.visible = false
      return
    } else if (!action.current && (inputManager.isCharging() || released)) {
      if (!gameRuntime.charging) gameRuntime.shotPower = 0
      gameRuntime.shotPower = Math.min(1, gameRuntime.shotPower + dt / 0.95)
      gameRuntime.charging = !released
      if (released) {
        action.current = { name: 'kick', time: 0 }
        gameRuntime.ballActionConsumed = false
      }
      setShot({ power: released ? 0 : Math.ceil(gameRuntime.shotPower * 20) * 5, aim: inputManager.shotDirection() })
    } else {
      if (gameRuntime.charging) setShot({ power: 0 })
      gameRuntime.charging = false
    }
    if (!reset && !result && !squad?.holdingStep) {
      const { x, z } = state.position
      if (action.current?.name === 'tackle') updateTackle(state, action.current.time, gameRuntime.ballActionConsumed, dt, bounds.halfLength, bounds.halfWidth)
      else updateMovement(state, direction, sprinting, dt, bounds.halfLength, bounds.halfWidth, gameRuntime.controllingBall)
      if (dt > 0) gameRuntime.playerVelocity.set((state.position.x - x) / dt, 0, (state.position.z - z) / dt)
      if (match.getState().aim !== inputManager.shotDirection()) setShot({ aim: inputManager.shotDirection() })
    }
    // Snapshot direction at release. Movement during follow-through cannot steer a shot.
    if (action.current?.name !== 'kick' || action.current.time === 0) {
      const facing = direction.x || direction.z ? Math.atan2(direction.x, direction.z) : state.facing
      gameRuntime.shotAngle = assistedShot(facing, inputManager.shotDirection(), gameRuntime.ballPosition, bounds.halfLength, pitch.goalWidth)
    }
    if (arrow.current) {
      arrow.current.position.x = arrow.current.position.z = 0
      arrow.current.rotation.y = gameRuntime.shotAngle
      arrow.current.visible = gameRuntime.controllingBall && !result
    }
    body.current?.setNextKinematicTranslation({ x: state.position.x, y: BODY_CENTER_Y, z: state.position.z })
    if (visual.current) visual.current.rotation.y = state.facing
    for (const [key, name] of Object.entries(bindings)) {
      if (inputManager.consume(key) && !action.current && !gameRuntime.charging &&
          (name !== 'tackle' || !gameRuntime.controllingBall)) {
        action.current = { name, time: 0 }
        gameRuntime.ballActionConsumed = false
      }
    }
    if (action.current) {
      action.current.time += dt
      const { name, time } = action.current
      // A won tackle gets up early. A missed one stays down.
      const won = name === 'tackle' && gameRuntime.ballActionConsumed && time >= TACKLE_CONFIG.followThrough
      if (won || time >= ACTION_DURATION[name]) action.current = null
    }
    const speed = Math.hypot(state.velocity.x, state.velocity.z)
    animation.current = (squad?.holdingStep && squad.untouched?.team === 1 ? gameRuntime.strikeKind : null) ?? action.current?.name ?? (speed < 0.15 ? 'idle' : speed < 3 ? 'walk' : sprinting ? 'sprint' : 'run')
    gameRuntime.action = action.current?.name as PlayerAnimation ?? null
    gameRuntime.actionTime = action.current?.time ?? 0
    gameRuntime.playerPosition.set(state.position.x, BODY_CENTER_Y, state.position.z)
    if (gameRuntime.resetBall) gameRuntime.playerVelocity.set(0, 0, 0)
    gameRuntime.playerFacing = state.facing
    gameRuntime.isSprinting = sprinting
  })
  return <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[spawn.x, BODY_CENTER_Y, spawn.z]} name="human-player">
    <CapsuleCollider args={[HALF_HEIGHT, PLAYER_CONFIG.radius]} />
    <group ref={arrow} position={[0, -BODY_CENTER_Y + 0.035, 0]}>
      <mesh renderOrder={5} position={[0, 0, 1.21]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.105, 0.23, 4]} />
        <meshBasicMaterial color="#ffda68" transparent depthTest={false} depthWrite={false} />
      </mesh>
    </group>
    <group ref={visual}>
      <group position={[0, -BODY_CENTER_Y, 0]}>
        <PlayerModel team="home" number={number} scale={PLAYER_ASSET_CONFIG.scale} animation={animation} />
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -BODY_CENTER_Y + 0.02, 0]}>
        <ringGeometry args={[0.46, 0.55, 32]} />
        <meshBasicMaterial color="#F5CB68" />
      </mesh>
    </group>
  </RigidBody>
}
