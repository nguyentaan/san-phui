import type { Vec2 } from '../../shared/types/game'
import { CENTER_RADIUS, type FieldBounds } from '../core/FieldBounds'
import type { Restart } from './Restarts'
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
  const directionLength = Math.hypot(inputDirection.x, inputDirection.z)
  const alignment = (inputDirection.x * Math.sin(state.facing) + inputDirection.z * Math.cos(state.facing)) / Math.max(0.01, directionLength)
  const turning = controlling && alignment < 0.15
  const maxSpeed = turning ? 2.6 : sprinting ? PLAYER_CONFIG.sprintSpeed : PLAYER_CONFIG.walkSpeed
  const targetVx = inputDirection.x * maxSpeed
  const targetVz = inputDirection.z * maxSpeed
  const hasInput = inputDirection.x !== 0 || inputDirection.z !== 0
  const rate = (hasInput ? PLAYER_CONFIG.acceleration : PLAYER_CONFIG.deceleration) * dt

  // Limit acceleration as a vector, so running diagonally has the same response.
  const oldVx = state.velocity.x, oldVz = state.velocity.z
  const dx = targetVx - state.velocity.x, dz = targetVz - state.velocity.z
  const change = Math.min(1, rate / Math.max(0.001, Math.hypot(dx, dz)))
  state.velocity.x += dx * change
  state.velocity.z += dz * change

  // Trapezoidal integration: average old and new velocity over the step, so path distance is frame-rate independent.
  state.position.x += 0.5 * (oldVx + state.velocity.x) * dt
  state.position.z += 0.5 * (oldVz + state.velocity.z) * dt
  clampToPitch(state.position, halfLength, halfWidth, PLAYER_CONFIG.radius)

  const speed = Math.hypot(state.velocity.x, state.velocity.z)
  if (speed > 0.35) {
    const targetFacing = Math.atan2(state.velocity.x, state.velocity.z)
    let diff = targetFacing - state.facing
    while (diff > Math.PI) diff -= Math.PI * 2
    while (diff < -Math.PI) diff += Math.PI * 2
    state.facing += diff * (1 - Math.exp(-PLAYER_CONFIG.rotationLerp * dt))
  }
}

/** Walk the dead-ball taker back from the runoff rather than snapping across the line.
 * Call only during open play; regular movement still uses the usual pitch clamp. */
export function returnRestartTaker(state: MovementState, dt: number, bounds: FieldBounds): boolean {
  const target = { ...state.position }
  clampToPitch(target, bounds.halfLength, bounds.halfWidth, PLAYER_CONFIG.radius)
  const dx = target.x - state.position.x, dz = target.z - state.position.z
  const gap = Math.hypot(dx, dz)
  if (gap < 1e-7 || dt <= 0) return false
  const factor = Math.min(1, PLAYER_CONFIG.walkSpeed * dt / gap)
  state.position.x += dx * factor
  state.position.z += dz * factor
  state.velocity = { x: dx * factor / dt, z: dz * factor / dt }
  state.facing = Math.atan2(dx, dz)
  return true
}

/** Slide in a straight line, then stay down. Input cannot steer a committed tackle. After winning the ball, keep pace with it. */
export function updateTackle(state: MovementState, time: number, won: boolean, dt: number, halfLength: number, halfWidth: number): void {
  // Hold speed early so a slide catches an opponent that running would not.
  const speedAt = (at: number) => {
    const slide = TACKLE_CONFIG.slideSpeed * Math.max(0, 1 - (at / TACKLE_CONFIG.slideTime) ** 2)
    return won ? Math.min(slide, TACKLE_CONFIG.ballSpeed) : slide
  }
  // Trapezoidal integration of the slide speed curve over this frame (t to t + dt), without
  // dragging in whatever velocity the player had before the slide committed.
  const now = speedAt(time), next = speedAt(time + dt)
  const sin = Math.sin(state.facing), cos = Math.cos(state.facing)
  state.velocity.x = sin * now
  state.velocity.z = cos * now
  state.position.x += sin * 0.5 * (now + next) * dt
  state.position.z += cos * 0.5 * (now + next) * dt
  clampToPitch(state.position, halfLength, halfWidth, PLAYER_CONFIG.radius)
}

/** Slide past teammates and opponents instead of passing through their bodies. */
export function separatePlayers(state: MovementState, players: readonly Vec2[], bounds: FieldBounds) {
  const p = state.position
  for (const other of players) {
    const dx = p.x - other.x, dz = p.z - other.z
    const gap = Math.hypot(dx, dz)
    const radius = 0.72
    if (gap >= radius) continue
    const nx = gap > 0.001 ? dx / gap : 0
    const nz = gap > 0.001 ? dz / gap : 1
    p.x = other.x + nx * radius
    p.z = other.z + nz * radius
    const into = Math.min(0, state.velocity.x * nx + state.velocity.z * nz)
    state.velocity.x -= nx * into
    state.velocity.z -= nz * into
  }
  clampToPitch(p, bounds.halfLength, bounds.halfWidth, PLAYER_CONFIG.radius)
}

/** Defend a restart without crossing the centre line or the exclusion circle. */
export function defendRestart(state: MovementState, input: Vec2, sprint: boolean, dt: number, bounds: FieldBounds, restart: Restart, players: readonly Vec2[] = []) {
  const kickoff = restart.kind === 'kickoff'
  const limit = kickoff ? CENTER_RADIUS : 5
  const oldX = state.position.x, oldZ = state.position.z
  updateMovement(state, input, sprint, dt, bounds.halfLength, bounds.halfWidth)
  separatePlayers(state, players, bounds)
  const p = state.position
  if (kickoff) p.x = Math.min(-PLAYER_CONFIG.radius, p.x)
  const dx = p.x - restart.x, dz = p.z - restart.z
  const gap = Math.hypot(dx, dz)
  if (gap < limit) {
    const angle = gap > 0.001 ? Math.atan2(dx, dz) : Math.atan2(-restart.x, -restart.z)
    p.x = restart.x + Math.sin(angle) * limit
    p.z = restart.z + Math.cos(angle) * limit
    clampToPitch(p, bounds.halfLength, bounds.halfWidth, PLAYER_CONFIG.radius)
    if (kickoff) p.x = Math.min(-PLAYER_CONFIG.radius, p.x)
    if (Math.hypot(p.x - restart.x, p.z - restart.z) < limit - 0.0001) {
      p.x = oldX
      p.z = oldZ
    }
  }
  if (dt > 0) {
    state.velocity.x = (p.x - oldX) / dt
    state.velocity.z = (p.z - oldZ) / dt
  }
}
