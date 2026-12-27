import type { Vec2 } from '../../shared/types/game'
import { clampToPitch } from '../../shared/utils/math'
import { PLAYER_CONFIG, TACKLE_CONFIG } from '../core/GameConfig'

export interface MovementState {
  position: Vec2
  velocity: Vec2
  facing: number
}

/**
 * Responsive arcade movement with acceleration, quick deceleration and pitch bounds.
 * Mutates `state` in place to avoid per-frame allocations.
 */
export function updateMovement(
  state: MovementState,
  inputDirection: Vec2,
  sprinting: boolean,
  dt: number,
  halfLength: number,
  halfWidth: number,
  controlling = false,
): void {
  // Plant the supporting foot on a sharp cut before accelerating away.
  const alignment = inputDirection.x * Math.sin(state.facing) + inputDirection.z * Math.cos(state.facing)
  const turning = controlling && alignment < 0.15
  const maxSpeed = turning ? 2.6 : sprinting ? PLAYER_CONFIG.sprintSpeed : PLAYER_CONFIG.walkSpeed
  const targetVx = inputDirection.x * maxSpeed
  const targetVz = inputDirection.z * maxSpeed
  const hasInput = inputDirection.x !== 0 || inputDirection.z !== 0
  const rate = (hasInput ? PLAYER_CONFIG.acceleration : PLAYER_CONFIG.deceleration) * dt

  state.velocity.x += clampDelta(targetVx - state.velocity.x, rate)
  state.velocity.z += clampDelta(targetVz - state.velocity.z, rate)

  state.position.x += state.velocity.x * dt
  state.position.z += state.velocity.z * dt
  clampToPitch(state.position, halfLength, halfWidth, PLAYER_CONFIG.radius)

  const speed = Math.hypot(state.velocity.x, state.velocity.z)
  if (speed > 0.35) {
    const targetFacing = Math.atan2(state.velocity.x, state.velocity.z)
    let diff = targetFacing - state.facing
    while (diff > Math.PI) diff -= Math.PI * 2
    while (diff < -Math.PI) diff += Math.PI * 2
    state.facing += diff * Math.min(1, PLAYER_CONFIG.rotationLerp * dt)
  }
}

/** Slide in a straight line, then stay down. Input cannot steer a committed tackle. After winning the ball, keep pace with it. */
export function updateTackle(state: MovementState, time: number, won: boolean, dt: number, halfLength: number, halfWidth: number): void {
  // Hold speed early so a slide catches an opponent that running would not.
  const slide = TACKLE_CONFIG.slideSpeed * Math.max(0, 1 - (time / TACKLE_CONFIG.slideTime) ** 2)
  const speed = won ? Math.min(slide, TACKLE_CONFIG.ballSpeed) : slide
  state.velocity.x = Math.sin(state.facing) * speed
  state.velocity.z = Math.cos(state.facing) * speed
  state.position.x += state.velocity.x * dt
  state.position.z += state.velocity.z * dt
  clampToPitch(state.position, halfLength, halfWidth, PLAYER_CONFIG.radius)
}

function clampDelta(delta: number, maxStep: number): number {
  if (Math.abs(delta) <= maxStep) return delta
  return Math.sign(delta) * maxStep
}
