import type { Squad } from '../systems/Squad'
import { groundRestart, restartAngle, restartTakerPose } from '../systems/Restarts'
import { useStore } from 'zustand'
import { chargeKick, trySpecial } from '../systems/KickControl'
import { aimAtGoal } from '../systems/BallControlSystem'
import { celebrationOver, match, resetPlay, setShot, tick } from '../systems/Match'
import { useRef } from 'react'
import { CapsuleCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import type { PitchConfig, Vec2 } from '../../shared/types/game'
import { inputManager } from '../controls/InputManager'
import { useGameStep } from '../core/GameLoop'
import { gameRuntime } from '../core/GameRuntime'
import { PLAYER_CONFIG, SET_PIECE_CONFIG, TACKLE_CONFIG } from '../core/GameConfig'
import { PLAYER_ASSET_CONFIG } from '../core/AssetConfig'
import { getFieldBounds } from '../core/FieldBounds'
import { defendRestart, returnRestartTaker, separatePlayers, updateMovement, updateTackle, type MovementState } from '../systems/MovementSystem'
import type { PlayerAnimation, PlayerAnimationState, PlayerMotionSample } from '../../shared/types/animation'
import { PlayerModel, type PlayerHandoffSeed } from './player/PlayerModel'
import { NameTag } from './NameTag'
import { ACTION_DURATION } from './player/PlayerAnimations'
import { selectPowerKick, selectRestartPowerKick } from './player/mocap/PowerKickClip'

const BODY_CENTER_Y = PLAYER_CONFIG.height / 2
const HALF_HEIGHT = Math.max(0.01, (PLAYER_CONFIG.height - PLAYER_CONFIG.radius * 2) / 2)
const bindings = { KeyF: 'fall', KeyC: 'celebrate' } as const

/** Physics/controller wrapper. All appearance and joint animation live in PlayerModel. */
export function ChibiPlayer({ spawn, pitch, squad }: { squad?: Squad; spawn: Vec2; pitch: PitchConfig }) {
  const number = useStore(match, state=>state.number)
  const body = useRef<RapierRigidBody>(null)
  const visual = useRef<THREE.Group>(null)
  const arrow = useRef<THREE.Group>(null)
  const groundSpeed = useRef(0)
  const animation = useRef<PlayerAnimationState['current']>('idle')
  /** True while the current charged `kick` action used a power shot (>= POWER_SHOT_THRESHOLD). */
  const powerKick = useRef(false)
  const livePass = useRef(false)
  const firstTouch = useRef(false)
  const seenFirstTouchEvent = useRef(gameRuntime.firstTouchEventId)
  const action = useRef<{ name: keyof typeof ACTION_DURATION; time: number; special?: boolean; powerKick?: boolean } | null>(null)
  /** Incoming receiver playback for the model rebuild on handoff (read once by PlayerModel). */
  const handoffSeed = useRef<PlayerHandoffSeed | null>(null)
  const afterCloseUp = useRef(false)
  const closeUp = useStore(match, state=>!!state.special)
  const movement = useRef<MovementState>({ position: { ...spawn }, velocity: { x: 0, z: 0 }, facing: Math.PI / 2 })
  const motion = useRef<PlayerMotionSample>({ speed: 0, localRight: 0, localForward: 1, acceleration: 0, turnRate: 0 })
  const previousSpeed = useRef(0)
  const previousFacing = useRef(Math.PI / 2)
  const publishMotion = (vx: number, vz: number, facing: number, dt: number, inputX = 0, inputZ = 0) => {
    const speed = Math.hypot(vx, vz)
    const inputLength = Math.hypot(inputX, inputZ)
    let mx = inputX, mz = inputZ
    if (inputLength > 0.01) {
      mx /= inputLength
      mz /= inputLength
    } else if (speed > 0.05) {
      mx = vx / speed
      mz = vz / speed
    } else {
      mx = 0
      mz = 0
    }
    const cf = Math.cos(facing), sf = Math.sin(facing)
    const localRight = mx * cf - mz * sf
    const localForward = mx * sf + mz * cf
    const step = Math.max(dt, 1e-4)
    const acceleration = (speed - previousSpeed.current) / step
    const delta = Math.atan2(Math.sin(facing - previousFacing.current), Math.cos(facing - previousFacing.current))
    // Ignore facing teleports from handoffs/restarts so they never fire a pivot clip.
    const turnRate = Math.abs(delta) > 1.5 ? 0 : THREE.MathUtils.clamp(delta / step, -24, 24)
    const m = motion.current
    m.speed = speed
    m.localRight = localRight
    m.localForward = inputLength > 0.01 || speed > 0.05 ? localForward : 1
    m.acceleration = THREE.MathUtils.clamp(Number.isFinite(acceleration) ? acceleration : 0, -120, 120)
    m.turnRate = Number.isFinite(turnRate) ? turnRate : 0
    previousSpeed.current = speed
    previousFacing.current = facing
  }
  const restartShot = useRef(0)
  const initial = useRef(true)
  const takerShielded = useRef(false)
  const savedCollisionGroups = useRef<number | null>(null)
  /** The red set-piece taker must not block or deflect the ball as it leaves the dead-ball spot. */
  const setTakerShield = (on: boolean) => {
    const collider = body.current?.collider(0)
    if (!collider || on === takerShielded.current) return
    if (on) {
      savedCollisionGroups.current = collider.collisionGroups()
      collider.setCollisionGroups(0)
    } else {
      collider.setCollisionGroups(savedCollisionGroups.current ?? 0xffffffff)
    }
    takerShielded.current = on
  }
  const bounds = getFieldBounds(pitch)
  useGameStep('player', rawDelta => {
    const dt = Math.min(rawDelta, 0.05), state = movement.current
    if (gameRuntime.action === 'pass' && gameRuntime.strikeKind === 'pass') {
      gameRuntime.humanPassStrikeId = gameRuntime.strikeId
      gameRuntime.humanPassStrikeNumber = match.getState().number
    }
    if (gameRuntime.firstTouchEventId !== seenFirstTouchEvent.current) {
      seenFirstTouchEvent.current = gameRuntime.firstTouchEventId
      firstTouch.current = match.getState().phase.kind === 'playing'
    } else if (match.getState().phase.kind !== 'playing') firstTouch.current = false
    // Browser input reaches the controlled keeper through InputManager, never a stale scripted override.
    gameRuntime.keeperMove = null
    const sprinting = inputManager.isSprinting()
    const { phase, goals, away, challenge } = match.getState()
    const result = phase.kind === 'result' ? phase.result : null
    const restart = phase.kind === 'restart' ? phase.restart : null
    const fullTime = phase.kind === 'fullTime'
    const reset = (inputManager.consume('KeyR') && (!challenge || fullTime)) || initial.current
    initial.current = false
    // Red throw-ins and corners: keep the taker's body off the ball during setup and launch.
    const deadBall = restart ?? squad?.untouched
    const shieldTaker = !reset && !!squad && !!deadBall && deadBall.team === 1 &&
      (deadBall.kind === 'line' || deadBall.kind === 'corner') &&
      (!!restart || Math.hypot(gameRuntime.ballPosition.x - deadBall.x, gameRuntime.ballPosition.z - deadBall.z) < SET_PIECE_CONFIG.shieldRadius)
    setTakerShield(shieldTaker)
    // Q and a fresh S press switch to the nearest red teammate off the ball; Q on the ball calls a runner.
    // S is also a charge key, so its edge is read before readCharge and its charge dropped on a switch.
    const qPress = inputManager.consume('KeyQ')
    const sSwitch = inputManager.consumePress('KeyS')
    // No switching or calling mid-action, or a missed tackle would cost nothing.
    const canSwitch = phase.kind === 'playing' && !reset && !action.current &&
      !gameRuntime.charging && !squad?.holdingStep
    if (qPress && canSwitch) {
      if (gameRuntime.controllingBall) squad?.callRunner(gameRuntime.ballPosition, bounds)
      else squad?.switchPlayer(gameRuntime.ballPosition)
    }
    if (sSwitch && canSwitch && !gameRuntime.controllingBall) {
      inputManager.discard('KeyS')
      squad?.switchPlayer(gameRuntime.ballPosition)
    }
    // Near-ball assist: hands control to the red teammate best placed for a nearby loose ball.
    // Still ticks its cooldown while ineligible; `canSwitch` keeps it out of actions and charges.
    if (squad) squad.updateSwitchAssist(gameRuntime.ballPosition, gameRuntime.playerPosition, dt, canSwitch && !gameRuntime.controllingBall)
    gameRuntime.switchAssistTarget = squad?.switchAssistTargetNumber ?? 0
    gameRuntime.switchAssistCooldown = squad?.switchCooldown ?? 0
    gameRuntime.switchAssistCount = squad?.assistSwitchCount ?? 0
    const charge = inputManager.readCharge()
    // Curl and low shots beat the keeper at almost any power, and a touch screen has neither.
    const input = challenge ? { ...charge, style: 'normal' as const } : charge
    const { key, style } = input
    const through = inputManager.consume('KeyW')
    const specialKey = inputManager.consume('KeyX')
    const alternate = inputManager.consume('KeyA')
    const direction = inputManager.getMoveDirection()
    if (squad?.handoff && !reset) {
      const next = squad.takeHandoff()!
      state.position = {x:next.x,z:next.z}
      state.facing = next.facing
      state.velocity = {x:0,z:0}
      action.current = null
      powerKick.current = false
      handoffSeed.current = next.playback?.clip ? {
        clip: next.playback.clip,
        time: next.playback.time,
        timeScale: next.playback.timeScale,
        speed: next.motion?.speed ?? 0,
      } : null
      livePass.current = false
      gameRuntime.charging = false
      gameRuntime.ballActionConsumed = false
      gameRuntime.playerPosition.set(next.x,BODY_CENTER_Y,next.z)
      gameRuntime.playerVelocity.set(0,0,0)
      groundSpeed.current = 0
      body.current?.setTranslation({x:next.x,y:BODY_CENTER_Y,z:next.z},true)
      body.current?.setNextKinematicTranslation({x:next.x,y:BODY_CENTER_Y,z:next.z})
      setShot({power:0})
    }
    const redRestart = restart?.team === 1
    const ready = !reset && !fullTime && !result && !action.current && !squad?.holdingStep
    const canStrike = ready && (!challenge || key === 'KeyD') && (redRestart || (!restart && gameRuntime.controllingBall))
    const lowShot = key === 'KeyD' && style === 'low'
    if (lowShot && action.current?.name === 'kick' && !gameRuntime.ballActionConsumed) {
      gameRuntime.shotStyle = 'low'
      gameRuntime.shotPower = Math.max(0.62, gameRuntime.shotPower)
    }
    const setPiece = restart?.kind === 'line' || restart?.kind === 'corner'
    let strike = chargeKick(input, canStrike && (key !== 'KeyW' || !squad?.alone), setPiece, dt)
    const loft = canStrike && alternate && !key
    const throughPass = canStrike && through && !key && !loft && !!squad && !squad.alone
    if (loft || throughPass) {
      gameRuntime.lofted = loft
      gameRuntime.throughPass = throughPass
      gameRuntime.passPower = loft ? 0.5 : 0.72
      strike = 'pass'
    }
    if (restart && squad && !reset) {
      if (match.getState().aim !== inputManager.shotDirection()) setShot({ aim: inputManager.shotDirection() })
      const red = restart.team === 1
      const facing = restartAngle(restart, direction)
      const keeperHold = red && squad.hasKeepers && (restart.kind === 'keeper' || restart.kind === 'clearance')
      const origin = keeperHold ? { x: gameRuntime.ballPosition.x, z: gameRuntime.ballPosition.z } : restart
      const passAngle = squad.aimRestart(restart, direction, gameRuntime.throughPass, key === 'KeyD' || strike === 'kick', origin)
      // The goal is empty in 1v1, so its kickoff is always a tap.
      const direct = (restart.kind === 'kickoff' && squad.hasKeepers) || restart.kind === 'corner'
      if (strike === 'kick' && restart.kind === 'kickoff' && !direct) strike = 'pass'
      if (!red || strike === 'pass') restartShot.current = 0
      if (strike === 'kick' && direct && style === 'normal') {
        restartShot.current = 0.24
        strike = null
      }
      if (restartShot.current > 0) {
        restartShot.current -= dt
        if (restartShot.current <= 0 || lowShot) {
          strike = 'kick'
          restartShot.current = 0
        }
      }
      const shooting = direct && (key === 'KeyD' || restartShot.current > 0 || strike === 'kick')
      if (shooting) aimAtGoal(restart, bounds.halfLength, pitch.goalWidth, inputManager.shotDirection(), squad.hasKeepers ? undefined : facing)
      const angle = shooting ? gameRuntime.shotAngle : passAngle
      for (const key of ['KeyC','KeyF']) inputManager.consume(key)
      action.current = null
      gameRuntime.action = null
      gameRuntime.specialShot = afterCloseUp.current = false
      if (!red) {
        defendRestart(state, direction, sprinting, dt, bounds, restart, squad.players)
      } else {
        state.velocity = {x:0,z:0}
        if (groundRestart(restart, squad.hasKeepers)) {
          const pose = restartTakerPose(restart, angle)
          state.position = { x: pose.x, z: pose.z }
          state.facing = pose.facing
        } else if (!keeperHold) state.facing = angle
        gameRuntime.shotAngle = angle
        gameRuntime.action = strike
      }
      if (visual.current) visual.current.rotation.y = state.facing
      if (arrow.current) {
        arrow.current.visible = red && (!squad.hasKeepers || (restart.kind !== 'keeper' && restart.kind !== 'clearance'))
        const atBall = restart.kind === 'kickoff' || groundRestart(restart, squad.hasKeepers)
        arrow.current.position.x = atBall ? restart.x - state.position.x : 0
        arrow.current.position.z = atBall ? restart.z - state.position.z : 0
        arrow.current.rotation.y = angle
      }
      const restartSpeed = Math.hypot(state.velocity.x, state.velocity.z)
      const moving = restartSpeed > 0.35
      groundSpeed.current = restartSpeed
      animation.current = gameRuntime.action ?? (moving ? sprinting ? 'sprint' : 'run' : 'idle')
      // Direct charged restart shots use the same power threshold as open-play charged shots;
      // keeper-held restarts are distribution throws/punts, never a power-kick mocap shot.
      powerKick.current = selectRestartPowerKick(gameRuntime.action, gameRuntime.shotPower, keeperHold)
      gameRuntime.powerKick = powerKick.current
      publishMotion(state.velocity.x, state.velocity.z, state.facing, dt, direction.x, direction.z)
      gameRuntime.playerPosition.set(state.position.x, BODY_CENTER_Y, state.position.z)
      gameRuntime.playerVelocity.set(state.velocity.x, 0, state.velocity.z)
      gameRuntime.playerFacing = state.facing
      gameRuntime.isSprinting = sprinting
      body.current?.setNextKinematicTranslation({...state.position,y:BODY_CENTER_Y})
      // The physics stepper runs before the game steps and interpolates across ticks; place the
      // rendered rig from the authoritative movement state so a handoff/teleport has no one-frame lag.
      visual.current?.parent?.position.set(state.position.x, BODY_CENTER_Y, state.position.z)
      return
    }
    restartShot.current = 0
    if (reset || restart) afterCloseUp.current = false
    // Legal only for a free player. The close-up starts on this frame and nothing moves until it ends.
    if (specialKey && ready && !restart && !key && trySpecial(state.facing, squad?.hasKeepers ?? true)) {
      afterCloseUp.current = true
      powerKick.current = false
      gameRuntime.powerKick = false
      state.velocity = { x: 0, z: 0 }
      groundSpeed.current = 0
      gameRuntime.playerVelocity.set(0, 0, 0)
      publishMotion(0, 0, state.facing, dt)
      return
    }
    if (result) tick(dt)
    if (reset || celebrationOver()) {
      inputManager.setAim(0)
      inputManager.clearQueue()
      action.current = null
      powerKick.current = false
      handoffSeed.current = null
      gameRuntime.powerKick = false
      groundSpeed.current = 0
      gameRuntime.kickoffTeam = resetPlay().team
      if (match.getState().phase.kind === 'fullTime') return
      gameRuntime.resetBall = true
      gameRuntime.charging = false
      gameRuntime.shotPower = 0
      gameRuntime.curveTime = 0
      gameRuntime.passPower = 0.5
      gameRuntime.lofted = gameRuntime.throughPass = false
      state.position = { ...spawn }
      state.velocity = { x: 0, z: 0 }
      state.facing = Math.PI / 2
      body.current?.setTranslation({ ...spawn, y: BODY_CENTER_Y }, true)
    } else if (result || fullTime) {
      animation.current = result === 'goal' || (fullTime && goals > away) ? 'celebrate' : 'idle'
      powerKick.current = false
      gameRuntime.powerKick = false
      groundSpeed.current = 0
      publishMotion(0, 0, state.facing, dt)
      if (fullTime && arrow.current) arrow.current.visible = false
      return
    } else if (afterCloseUp.current) {
      // The normal kick, with full power. `shootBall` gives it the special velocity.
      afterCloseUp.current = false
      action.current = { name: 'kick', time: 0, special: true, powerKick: false }
      gameRuntime.ballActionConsumed = false
      gameRuntime.shotPower = 1
      gameRuntime.shotStyle = 'normal'
    } else if (strike || (ready && alternate && !gameRuntime.controllingBall && squad)) {
      // Charged open-play shots at/above the 0.65 power threshold use mocap Power_Kick_Shot; the
      // special X close-up is excluded (it never comes through this release path).
      action.current = { name: strike ?? 'tackle', time: 0, powerKick: selectPowerKick(strike, gameRuntime.shotPower) }
      livePass.current = strike === 'pass' && !restart
      gameRuntime.ballActionConsumed = false
    }
    // Hold the shooter's feet through the special wind-up until the ball is struck at contact.
    const specialWindup = !!action.current?.special && !gameRuntime.ballActionConsumed
    if (!challenge && !reset && !result && !(squad?.holdingStep && squad.untouched?.team === 1)) {
      const returning = !specialWindup && returnRestartTaker(state, dt, bounds)
      if (specialWindup) {
        state.velocity = { x: 0, z: 0 }
      } else if (!returning) {
        if (action.current?.name === 'tackle') updateTackle(state, action.current.time, gameRuntime.ballActionConsumed, dt, bounds.halfLength, bounds.halfWidth)
        else updateMovement(state, direction, sprinting, dt, bounds.halfLength, bounds.halfWidth, gameRuntime.controllingBall)
      }
      if (!returning && !specialWindup && squad && action.current?.name !== 'tackle') separatePlayers(state, squad.players, bounds)
      // Trapezoidal position integration changed the old displacement/dt shortcut; report the movement state's velocity.
      gameRuntime.playerVelocity.set(state.velocity.x, 0, state.velocity.z)
      if (match.getState().aim !== inputManager.shotDirection()) setShot({ aim: inputManager.shotDirection() })
    }
    // Snapshot direction at release. Movement during follow-through cannot steer a shot.
    if (challenge && match.getState().aim !== inputManager.shotDirection()) setShot({ aim: inputManager.shotDirection() })
    // The special shot aims again up to the strike, or a running shooter's wind-up would carry it wide.
    if (action.current?.name !== 'kick' || action.current.time === 0 || action.current.special) {
      aimAtGoal(gameRuntime.ballPosition, bounds.halfLength, pitch.goalWidth, inputManager.shotDirection(), squad && !squad.hasKeepers ? state.facing : undefined, action.current?.special)
    }
    if (arrow.current) {
      arrow.current.position.x = arrow.current.position.z = 0
      arrow.current.rotation.y = gameRuntime.shotAngle
      arrow.current.visible = gameRuntime.controllingBall && !result
    }
    body.current?.setNextKinematicTranslation({ x: state.position.x, y: BODY_CENTER_Y, z: state.position.z })
    visual.current?.parent?.position.set(state.position.x, BODY_CENTER_Y, state.position.z)
    if (visual.current) visual.current.rotation.y = state.facing
    for (const [key, name] of Object.entries(bindings)) {
      if (inputManager.consume(key) && !challenge && !action.current && !gameRuntime.charging) {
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
    if (!action.current) livePass.current = false
    const speed = Math.hypot(state.velocity.x, state.velocity.z)
    groundSpeed.current = speed
    publishMotion(state.velocity.x, state.velocity.z, state.facing, dt, direction.x, direction.z)
    animation.current = (squad?.holdingStep && squad.untouched?.team === 1 ? gameRuntime.strikeKind : null) ?? action.current?.name ?? (speed < 0.15 ? 'idle' : speed < 3 ? 'walk' : sprinting ? 'sprint' : 'run')
    powerKick.current = action.current?.name === 'kick' && action.current.powerKick === true
    gameRuntime.powerKick = powerKick.current
    gameRuntime.action = action.current?.name as PlayerAnimation ?? null
    gameRuntime.actionTime = action.current?.time ?? 0
    gameRuntime.specialShot = !!action.current?.special && !gameRuntime.ballActionConsumed
    gameRuntime.playerPosition.set(state.position.x, BODY_CENTER_Y, state.position.z)
    if (gameRuntime.resetBall) gameRuntime.playerVelocity.set(0, 0, 0)
    gameRuntime.playerFacing = state.facing
    gameRuntime.isSprinting = sprinting
  })
  return <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[spawn.x, BODY_CENTER_Y, spawn.z]} name="human-player">
    <CapsuleCollider args={[HALF_HEIGHT, PLAYER_CONFIG.radius]} />
    <group ref={arrow} position={[0, -BODY_CENTER_Y + 0.035, 0]}>
      <mesh visible={!closeUp} renderOrder={5} position={[0, 0, 1.21]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.105, 0.23, 4]} />
        <meshBasicMaterial color="#ffda68" transparent depthTest={false} depthWrite={false} />
      </mesh>
    </group>
    <mesh visible={!closeUp} renderOrder={6} position={[0, 1.42, 0]} rotation={[0, 0, Math.PI]}>
      <coneGeometry args={[0.125, 0.22, 4]} />
      <meshBasicMaterial color="#ffda68" transparent depthTest={false} depthWrite={false} />
    </mesh>
    <group ref={visual}>
      <group position={[0, -BODY_CENTER_Y, 0]}>
        <PlayerModel team="home" number={number} scale={PLAYER_ASSET_CONFIG.scale} animation={animation} speed={groundSpeed} motion={motion} powerKick={powerKick} livePass={livePass} firstTouchRef={firstTouch} handoffRef={handoffSeed} debugKey="human" />
      </group>
      <mesh visible={!closeUp} rotation={[-Math.PI / 2, 0, 0]} position={[0, -BODY_CENTER_Y + 0.02, 0]}>
        <ringGeometry args={[0.48, 0.56, 40]} />
        <meshBasicMaterial color="#F5CB68" />
      </mesh>
    </group>
    <NameTag team={1} number={number} headTop={1.90 - BODY_CENTER_Y} />
  </RigidBody>
}
