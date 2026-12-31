import type { Squad } from './Squad'
import type { RapierRigidBody } from '@react-three/rapier'
import { gameRuntime } from '../core/GameRuntime'
import { BALL_CONFIG } from '../core/AssetConfig'
import { emit } from '../core/GameEvents'
import { LOB_FLIGHT, POWER_SHOT_THRESHOLD, SPECIAL_CONFIG, STRIKE_CONTACT, TACKLE_CONFIG } from '../core/GameConfig'
import { recordStrike } from './Match'

/** The goal is always the target. The three aim keys choose a point inside the posts. */
export function assistedShot(ball: {x:number;z:number}, line: number, width: number, aim: number) {
  const target = aim * (width / 2 - 0.38)
  const distance = Math.max(0.3, line - ball.x)
  return Math.atan2(distance, target - ball.z)
}

/** With `facing`, the shot goes where the player faces and nothing corrects it. A special shot has no middle:
 * it takes the corner farther from the blue keeper. */
export function aimAtGoal(ball: {x:number;z:number}, line: number, width: number, aim: number, facing?: number, special = false) {
  if (special && !aim) aim = gameRuntime.keeperPosition.z > 0 ? -1 : 1
  gameRuntime.shotAim = facing === undefined ? aim : null
  if (facing !== undefined) {
    gameRuntime.shotAngle = facing
    gameRuntime.shotDistance = Math.hypot(line - ball.x, ball.z)
    return
  }
  gameRuntime.shotAngle = assistedShot(ball, line, width, aim)
  gameRuntime.shotDistance = Math.hypot(line - ball.x, ball.z - aim * (width / 2 - 0.38))
}

export function passSpeed(power: number) {
  return BALL_CONFIG.passSpeed * (0.78 + 0.5 * power)
}

/** Estimate flight time with drag, then choose the height at the goal line. */
export function shotVelocity(angle: number, distance: number, power: number, style: typeof gameRuntime.shotStyle) {
  const speed = BALL_CONFIG.kickSpeed * (0.84 + 0.58 * power)
  const flight = distance / Math.max(5, speed - distance * BALL_CONFIG.linearDamping * 0.5)
  const height = 2.65 * power ** 2
  const lift = style === 'low' ? 0.08 : 4.905 * flight + height / Math.max(0.28, flight)
  const bend = style === 'curl' ? (Math.cos(angle) < 0 ? -1 : 1) * 8 : 0
  const side = -bend * flight / 2
  return {
    velocity: { x: Math.sin(angle) * speed - Math.cos(angle) * side, y: lift, z: Math.cos(angle) * speed + Math.sin(angle) * side },
    bend, flight,
  }
}

/** Faster than any normal shot, and lifted to cross the goal line inside the goal. */
export function specialVelocity(angle: number, distance: number, aim: number | null) {
  const shot = SPECIAL_CONFIG[aim === null ? 'facing' : 'corner']
  const speed = BALL_CONFIG.kickSpeed * (0.84 + 0.58) * shot.speed
  const flight = distance / Math.max(5, speed - distance * BALL_CONFIG.linearDamping * 0.5)
  const lift = 4.905 * flight + (shot.height - BALL_CONFIG.radius) / Math.max(0.28, flight)
  return { velocity: { x: Math.sin(angle) * speed, y: lift, z: Math.cos(angle) * speed }, bend: 0, flight }
}

export function shootBall(body: RapierRigidBody) {
  const { shotAngle, shotDistance, shotPower, shotStyle, specialShot } = gameRuntime
  const { velocity, bend, flight } = specialShot ? specialVelocity(shotAngle, shotDistance, gameRuntime.shotAim) :
    shotVelocity(shotAngle, shotDistance, shotPower, shotStyle)
  strikeBall(body, 'kick', velocity, 1, specialShot)
  gameRuntime.specialShot = false
  gameRuntime.curveAngle = shotAngle
  gameRuntime.curveTime = bend ? flight : 0
  gameRuntime.curveAcceleration = bend
  body.setAngvel({ x: 0, y: bend ? -Math.sign(bend) * 32 : 0, z: 0 }, true)
}

export function bendBall(body: RapierRigidBody, dt: number) {
  if (gameRuntime.curveTime <= 0) return
  const step = Math.min(dt, gameRuntime.curveTime)
  gameRuntime.curveTime -= step
  const impulse = gameRuntime.curveAcceleration * step * body.mass()
  const angle = gameRuntime.curveAngle
  body.applyImpulse({ x: -Math.cos(angle) * impulse, y: 0, z: Math.sin(angle) * impulse }, true)
}

/** The only way to strike the ball, so every strike gets the same trail, camera and sound cues. */
export function strikeBall(body: RapierRigidBody, kind: 'kick' | 'pass' | 'tackle', velocity: { x: number; y: number; z: number }, team = 1, special = false) {
  gameRuntime.curveTime = 0
  body.setLinvel(velocity, true)
  gameRuntime.strikeOrigin.copy(body.translation())
  gameRuntime.strikeKind = kind
  gameRuntime.strikeTeam = team
  gameRuntime.powerShot = kind === 'kick' && (team > 0 ? gameRuntime.shotPower >= POWER_SHOT_THRESHOLD : Math.hypot(velocity.x,velocity.z) >= 17)
  gameRuntime.strikeId++
  if (special) gameRuntime.specialStrikeId = gameRuntime.strikeId
  gameRuntime.controllingBall = false
  recordStrike(kind, team, special)
  emit({ kind: 'kick', speed: Math.hypot(velocity.x, velocity.y, velocity.z) })
}

/** Win a low ball in front of the slide. Returns whether it was won. */
function tackleBall(body: RapierRigidBody, dx: number, dz: number, radius: number, squad?: Squad) {
  const { actionTime: time, playerFacing: facing } = gameRuntime
  const distance = Math.hypot(dx, dz)
  if (gameRuntime.ballActionConsumed || time > TACKLE_CONFIG.winUntil ||
      distance > TACKLE_CONFIG.reach || body.translation().y > radius * 3.5 ||
      dx * Math.sin(facing) + dz * Math.cos(facing) < distance * TACKLE_CONFIG.cone) return false
  strikeBall(body, 'tackle', { x: Math.sin(facing) * TACKLE_CONFIG.ballSpeed, y: 0, z: Math.cos(facing) * TACKLE_CONFIG.ballSpeed })
  gameRuntime.ballActionConsumed = true
  squad?.dispossess(body.translation())
  emit({ kind: 'tackle' })
  return true
}

/** Discrete velocity-change impulses. No parenting, teleporting or per-frame ball pinning. */
export function touchBall(body: RapierRigidBody, time: number, previousTouch: number, radius: number, dt = 0, squad?: Squad): number {
  const ball = body.translation()
  const player = gameRuntime.playerPosition
  // The kinematic target is one render step ahead of the simulated ball.
  const dx = ball.x - player.x + gameRuntime.playerVelocity.x * dt
  const dz = ball.z - player.z + gameRuntime.playerVelocity.z * dt
  if (gameRuntime.action === 'tackle') {
    gameRuntime.controllingBall = false
    return tackleBall(body, dx, dz, radius, squad) ? time : previousTouch
  }
  const distance = Math.hypot(dx, dz)
  const held = gameRuntime.controllingBall
  const action = gameRuntime.action
  // While a special shot winds up, allow a little extra reach and hold the ball at the planted feet.
  const specialWindup = action === 'kick' && gameRuntime.specialShot && !gameRuntime.ballActionConsumed
  if (distance > BALL_CONFIG.touchReach + (held ? 0.24 : 0) + (specialWindup ? 0.35 : 0) || ball.y > radius * 3.5) {
    gameRuntime.controllingBall = false
    return previousTouch
  }
  const fx = Math.sin(gameRuntime.playerFacing), fz = Math.cos(gameRuntime.playerFacing)
  const speed = gameRuntime.playerVelocity.length()
  const windingUp = (action === 'kick' || action === 'pass') && !gameRuntime.ballActionConsumed
  const contact = action === 'kick' ? STRIKE_CONTACT.kick : STRIKE_CONTACT.pass
  const striking = (action === 'kick' || action === 'pass') && (held || specialWindup || dx * fx + dz * fz > 0) &&
    gameRuntime.actionTime >= contact && gameRuntime.actionTime < 0.36 && !gameRuntime.ballActionConsumed
  if (striking) {
    if (action === 'kick') shootBall(body)
    else {
      // A high pass with a receiver is weighted to come down on them.
      const mate = gameRuntime.lofted ? squad?.findPass(ball, gameRuntime.playerFacing) : undefined
      const speed = mate ? Math.hypot(mate.x - ball.x, mate.z - ball.z) / LOB_FLIGHT : passSpeed(gameRuntime.passPower)
      const angle = squad?.passTarget(ball, gameRuntime.playerFacing, gameRuntime.throughPass) ?? gameRuntime.playerFacing
      const lift = gameRuntime.lofted ? 5.6 : 0.25
      strikeBall(body, action, { x: Math.sin(angle) * speed, y: lift, z: Math.cos(angle) * speed })
    }
    gameRuntime.ballActionConsumed = true
    return time
  }

  const velocity = body.linvel()
  const rollingSpeed = Math.hypot(velocity.x, velocity.z)
  if (specialWindup) {
    // Planted shooter: kill horizontal drift without teleporting, so contact still lands on the ball.
    gameRuntime.curveTime = 0
    gameRuntime.controllingBall = true
    if (rollingSpeed > 0.01) {
      body.applyImpulse({ x: -velocity.x * body.mass(), y: 0, z: -velocity.z * body.mass() }, true)
      body.setAngvel({ x: 0, y: 0, z: 0 }, true)
      return time
    }
    return previousTouch
  }
  if ((action && !windingUp) || ball.y > radius * 2 || Math.abs(velocity.y) > 2 ||
      (!held && (rollingSpeed > 11 || dx * fx + dz * fz < -0.16))) {
    gameRuntime.controllingBall = false
    return previousTouch
  }
  gameRuntime.curveTime = 0
  gameRuntime.controllingBall = true
  const movement = gameRuntime.playerVelocity
  const close = speed < 3
  const sprint = gameRuntime.isSprinting && !close
  const interval = close ? 0.06 : sprint ? 0.12 : BALL_CONFIG.touchInterval
  const change = Math.hypot(velocity.x - movement.x, velocity.z - movement.z)
  const stopping = speed < 0.1
  if (stopping && rollingSpeed < 0.005 && distance < 0.94) return previousTouch
  // Shorten the next touch immediately on braking or changing direction.
  if (held && time - previousTouch < (stopping ? 0 : change > 1.8 ? 0.032 : interval)) return previousTouch

  // Move the contact point around the capsule on turns instead of kicking through it.
  const lead = sprint ? 0.9 : close ? 0.65 : 0.74
  const bearing = Math.atan2(dx, dz)
  const error = gameRuntime.playerFacing - bearing
  const turn = Math.atan2(Math.sin(error), Math.cos(error))
  const next = bearing + Math.max(-0.58, Math.min(0.58, turn))
  const horizon = Math.abs(turn) > 0.45 ? 0.072 : interval
  const settle = stopping && distance < 0.94
  const vx = settle ? 0 : movement.x + (Math.sin(next) * lead - dx) / horizon
  const vz = settle ? 0 : movement.z + (Math.cos(next) * lead - dz) / horizon
  const limit = Math.min(1, 12 / Math.max(0.01, Math.hypot(vx, vz)))
  body.applyImpulse({ x: (vx * limit - velocity.x) * BALL_CONFIG.mass, y: 0, z: (vz * limit - velocity.z) * BALL_CONFIG.mass }, true)
  body.setAngvel({ x: vz * limit / radius, y: 0, z: -vx * limit / radius }, true)
  return time
}
