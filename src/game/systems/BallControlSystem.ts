import type { Squad } from './Squad'
import type { RapierRigidBody } from '@react-three/rapier'
import { gameRuntime } from '../core/GameRuntime'
import { BALL_CONFIG } from '../core/AssetConfig'
import { emit } from '../core/GameEvents'
import { TACKLE_CONFIG } from '../core/GameConfig'
import { recordStrike } from './Match'

/** Optional six-degree adjustment relative to the direction of play. */
export function shotAngle(facing: number, trim: number) {
  return facing - trim * Math.PI / 30
}

/** Blend towards the goal mouth only within a narrow forward cone. */
export function assistedShot(facing: number, trim: number, ball: {x:number;z:number}, line: number, width: number) {
  const raw = shotAngle(facing,trim)
  const dx = line-ball.x
  if (dx<=0 || Math.sin(facing)<=0) return raw
  const center = Math.atan2(dx,-ball.z)
  const error = Math.abs(Math.atan2(Math.sin(facing-center),Math.cos(facing-center)))
  const blend = Math.max(0,Math.min(1,(Math.PI/9-error)/(Math.PI/15)))
  const margin = width/2-0.38
  const target = trim ? trim*margin : Math.max(-margin,Math.min(margin,ball.z+dx/Math.tan(facing)))
  const delta = Math.atan2(dx,target-ball.z)-raw
  return raw + Math.atan2(Math.sin(delta),Math.cos(delta))*blend*0.8
}

/** The only way to strike the ball, so every strike gets the same trail, camera and sound cues. */
export function strikeBall(body: RapierRigidBody, kind: 'kick' | 'pass' | 'tackle', velocity: { x: number; y: number; z: number }, team = 1) {
  body.setLinvel(velocity, true)
  gameRuntime.strikeOrigin.copy(body.translation())
  gameRuntime.strikeKind = kind
  gameRuntime.strikeId++
  gameRuntime.controllingBall = false
  recordStrike(kind, team)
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
  if (distance > BALL_CONFIG.touchReach + (held ? 0.24 : 0) || ball.y > radius * 3.5) {
    gameRuntime.controllingBall = false
    return previousTouch
  }
  const fx = Math.sin(gameRuntime.playerFacing), fz = Math.cos(gameRuntime.playerFacing)
  const action = gameRuntime.action
  const speed = gameRuntime.playerVelocity.length()
  const windingUp = (action === 'kick' || action === 'pass') && !gameRuntime.ballActionConsumed
  const striking = (action === 'kick' || action === 'pass') && (held || dx * fx + dz * fz > 0) &&
    gameRuntime.actionTime >= (action === 'kick' ? 0.25 : 0.19) && gameRuntime.actionTime < 0.36 && !gameRuntime.ballActionConsumed
  if (striking) {
    const shooting = action === 'kick'
    const power = gameRuntime.shotPower
    const speed = shooting ? BALL_CONFIG.kickSpeed * (0.92 + power * 0.58) : BALL_CONFIG.passSpeed
    const angle = shooting ? gameRuntime.shotAngle : (squad?.passTarget(ball, gameRuntime.playerFacing) ?? gameRuntime.playerFacing)
    const lift = shooting ? 1.2 + 4 * power : 0.25
    strikeBall(body, action, { x: Math.sin(angle) * speed, y: lift, z: Math.cos(angle) * speed })
    gameRuntime.ballActionConsumed = true
    return time
  }

  const velocity = body.linvel()
  const rollingSpeed = Math.hypot(velocity.x, velocity.z)
  if ((action && !windingUp) || ball.y > radius * 2 || Math.abs(velocity.y) > 2 ||
      (!held && (rollingSpeed > 11 || dx * fx + dz * fz < -0.16))) {
    gameRuntime.controllingBall = false
    return previousTouch
  }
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
  const horizon = Math.abs(turn) > 0.45 ? 0.062 : interval
  const settle = stopping && distance < 0.94
  const vx = settle ? 0 : movement.x + (Math.sin(next) * lead - dx) / horizon
  const vz = settle ? 0 : movement.z + (Math.cos(next) * lead - dz) / horizon
  const limit = Math.min(1, 12 / Math.max(0.01, Math.hypot(vx, vz)))
  body.applyImpulse({ x: (vx * limit - velocity.x) * BALL_CONFIG.mass, y: 0, z: (vz * limit - velocity.z) * BALL_CONFIG.mass }, true)
  body.setAngvel({ x: vz * limit / radius, y: 0, z: -vx * limit / radius }, true)
  return time
}
