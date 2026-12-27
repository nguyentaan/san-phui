import type { RapierRigidBody } from '@react-three/rapier'
import { gameRuntime } from '../core/GameRuntime'
import { BALL_CONFIG } from '../core/AssetConfig'

/** Discrete velocity-change impulses. No parenting, teleporting or per-frame ball pinning. */
export function touchBall(body: RapierRigidBody, time: number, previousTouch: number, radius: number, goalX: number, goalWidth: number): number {
  const ball = body.translation()
  const player = gameRuntime.playerPosition
  const dx = ball.x - player.x, dz = ball.z - player.z
  const distance = Math.hypot(dx, dz)
  if (distance > BALL_CONFIG.touchReach || ball.y > radius * 3.5) return previousTouch
  const fx = Math.sin(gameRuntime.playerFacing), fz = Math.cos(gameRuntime.playerFacing)
  const action = gameRuntime.action
  const speed = gameRuntime.playerVelocity.length()
  const windingUp = action === 'kick' && !gameRuntime.ballActionConsumed && gameRuntime.actionTime < 0.25
  // Take a settling touch only when stopping, never freeze a running dribble.
  if ((windingUp || gameRuntime.charging) && speed < 0.5 && dx * fx + dz * fz > 0 &&
      Math.hypot(body.linvel().x, body.linvel().z) > 0.5 && time - previousTouch > 0.06) {
    body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    return time
  }
  const striking = (action === 'kick' || action === 'pass') && dx * fx + dz * fz > 0 &&
    gameRuntime.actionTime >= (action === 'kick' ? 0.25 : 0.19) && gameRuntime.actionTime < 0.36 && !gameRuntime.ballActionConsumed
  if (striking) {
    const velocity = body.linvel()
    const shooting = action === 'kick'
    const power = gameRuntime.shotPower
    const speed = shooting ? BALL_CONFIG.kickSpeed * (0.92 + power * 0.58) : BALL_CONFIG.passSpeed
    const angle = shooting ? Math.atan2(goalX - ball.x, gameRuntime.shotAim * (goalWidth / 2 - 0.45) - ball.z) : gameRuntime.playerFacing
    const lift = shooting ? 1.2 + 4 * power : 0.25
    body.applyImpulse({
      x: (Math.sin(angle) * speed - velocity.x) * BALL_CONFIG.mass,
      y: (lift - velocity.y) * BALL_CONFIG.mass,
      z: (Math.cos(angle) * speed - velocity.z) * BALL_CONFIG.mass,
    }, true)
    gameRuntime.ballActionConsumed = true
    return time
  }
  const interval = speed < 3 ? 0.14 : BALL_CONFIG.touchInterval
  if ((action && !windingUp) || speed < 0.5 || time - previousTouch < interval || dx * fx + dz * fz < -0.1) return previousTouch
  const velocity = body.linvel()
  const lead = gameRuntime.isSprinting ? 0.97 : speed < 3 ? 0.63 : 0.79
  const target = Math.max(0, Math.min(speed + (lead - distance) / interval + 0.3, gameRuntime.isSprinting ? 10 : 7))
  const vx = fx * target - dx * 0.3, vz = fz * target - dz * 0.3
  body.applyImpulse({ x: (vx - velocity.x) * BALL_CONFIG.mass, y: 0, z: (vz - velocity.z) * BALL_CONFIG.mass }, true)
  // Physical rolling spin, free to change through Rapier contact/friction.
  body.setAngvel({ x: vz / radius, y: 0, z: -vx / radius }, true)
  return time
}
