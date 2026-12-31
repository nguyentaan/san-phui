import {
  CYCLE_LOCOMOTION, LOCOMOTION_DURATION, LOCOMOTION_SYNC, LOCOMOTION_THRESHOLDS,
  cycleTimeScale, type CycleLocomotionClip, type LocomotionClip,
} from './LocomotionConfig'
import type { PlayerMotionSample } from '../../../shared/types/animation'

export const EMPTY_MOTION_SAMPLE: PlayerMotionSample = {
  speed: 0, localRight: 0, localForward: 1, acceleration: 0, turnRate: 0,
}

export interface LocomotionInput extends PlayerMotionSample {
  /** Requested gameplay animation. Action clips are handled before this machine. */
  requested: string
  /** Play has stopped (goal result/full time): settle to the calm idle stance. */
  calm: boolean
  /** Special close-up hero: hold the calm idle stance. */
  hero: boolean
}

export interface LocomotionOutput {
  clip: LocomotionClip
  previous: LocomotionClip
  changed: boolean
  oneShot: boolean
  /** Playback rate for the action. One-shots always play at 1. */
  timeScale: number
  /** Crossfade duration used when entering `clip`. */
  fade: number
  /** Human-readable transition reason for the debug overlay. */
  reason: string
}

const FORWARD_BANDS: readonly CycleLocomotionClip[] = ['walk', 'jog', 'run', 'sprint']
const FORWARD_LIMITS = [
  LOCOMOTION_THRESHOLDS.walkMax,
  LOCOMOTION_THRESHOLDS.jogMax,
  LOCOMOTION_THRESHOLDS.runMax,
] as const
const ONE_SHOTS = new Set<LocomotionClip>(['stop', 'turnLeft90', 'turnRight90', 'turn180'])
const CYCLES = new Set<string>(CYCLE_LOCOMOTION)

function isCycle(clip: LocomotionClip): clip is CycleLocomotionClip {
  return CYCLES.has(clip)
}

function finite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback
}

/**
 * Pure deterministic locomotion state machine. It owns locomotion clip selection only;
 * rendering, mixer crossfades and IK live in PlayerModel/FootPlantIK. Actions such as
 * kick/pass/tackle/celebrate are selected by PlayerModel before this machine runs.
 */
export class LocomotionStateMachine {
  clip: LocomotionClip = 'athleticReady'
  previous: LocomotionClip = 'athleticReady'
  elapsed = 0
  reason = 'spawn'
  private turnCooldown = 0
  private stopCooldown = 0
  private previousSpeed = 0
  private acceleration = 0
  private accelerationReady = false
  private directionCandidate: 'strafeLeft' | 'strafeRight' | 'backpedal' | null = null
  private directionTime = 0

  reset(clip: LocomotionClip = 'athleticReady') {
    this.clip = this.previous = clip
    this.elapsed = 0
    this.reason = 'reset'
    this.turnCooldown = 0
    this.stopCooldown = 0
    this.previousSpeed = 0
    this.acceleration = 0
    this.accelerationReady = false
    this.directionCandidate = null
    this.directionTime = 0
  }

  get isOneShot() { return ONE_SHOTS.has(this.clip) }

  /**
   * Resume the outgoing avatar's locomotion state after a control handoff: keep its momentum for
   * braking and continue an in-flight brake/pivot one-shot instead of cutting it to the ready stance.
   */
  seedHandoff(clip: string | null, time: number, speed: number) {
    this.previousSpeed = Math.max(0, finite(speed))
    if (clip && ONE_SHOTS.has(clip as LocomotionClip)) {
      const oneShot = clip as LocomotionClip
      this.clip = this.previous = oneShot
      this.elapsed = Math.max(0, Math.min(LOCOMOTION_DURATION[oneShot], finite(time)))
      this.reason = 'handoff'
    }
  }

  private apply(next: LocomotionClip, reason: string, fade: number, out: LocomotionOutput): LocomotionOutput {
    const changed = next !== this.clip
    if (changed) {
      this.previous = this.clip
      this.clip = next
      this.elapsed = 0
      this.reason = reason
    }
    return {
      ...out,
      previous: this.previous,
      clip: this.clip,
      changed,
      reason: changed ? reason : this.reason,
      fade: changed ? fade : 0,
    }
  }

  update(input: LocomotionInput, dt: number): LocomotionOutput {
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 0
    const speed = Math.max(0, finite(input.speed))
    const rawAccel = finite(input.acceleration)
    const turnRate = finite(input.turnRate)
    const right = finite(input.localRight)
    const forward = finite(input.localForward)
    const absTurnRate = Math.abs(turnRate)
    this.elapsed += step
    this.turnCooldown = Math.max(0, this.turnCooldown - step)
    this.stopCooldown = Math.max(0, this.stopCooldown - step)
    if (step > 0) {
      // First sample uses the raw signal so a fresh state machine reacts on frame one; afterwards a
      // low-pass filter removes single-frame speed jitter from physics/bot stepping.
      if (!this.accelerationReady) {
        this.acceleration = rawAccel
        this.accelerationReady = true
      } else {
        this.acceleration += (rawAccel - this.acceleration) * (1 - Math.exp(-LOCOMOTION_THRESHOLDS.accelSmooth * step))
      }
    } else if (!this.accelerationReady) {
      this.acceleration = rawAccel
    }
    const accel = this.acceleration

    // Facing-relative movement error: + is target heading clockwise/right of current facing.
    const directionLength = Math.hypot(right, forward)
    const localRight = directionLength > 1e-4 ? right / directionLength : 0
    const localForward = directionLength > 1e-4 ? forward / directionLength : 1
    const headingError = Math.atan2(localRight, localForward)
    const absHeadingError = Math.abs(headingError)

    let out: LocomotionOutput = {
      clip: this.clip, previous: this.previous, changed: false, oneShot: false,
      timeScale: isCycle(this.clip) && !ONE_SHOTS.has(this.clip) ? cycleTimeScale(this.clip, speed) : 1,
      fade: 0, reason: this.reason,
    }

    // One-shot stop/pivot clips run only while justified: pivots cancel once facing catches up,
    // stop cancels if the player accelerates away again. This keeps a pivot from dragging on while
    // the character is already running.
    if (ONE_SHOTS.has(this.clip)) {
      if (input.hero || input.calm) {
        const target: LocomotionClip = 'idle'
        this.previousSpeed = speed
        return this.apply(target, input.hero ? 'special close-up' : 'play stopped', LOCOMOTION_THRESHOLDS.fade.recover, out)
      }
      const duration = LOCOMOTION_DURATION[this.clip]
      const isTurn = this.clip.startsWith('turn')
      const turnResolved = isTurn && this.elapsed >= LOCOMOTION_THRESHOLDS.turnMinPlay &&
        (absHeadingError <= LOCOMOTION_THRESHOLDS.turnRecoveryAngle || speed <= LOCOMOTION_THRESHOLDS.moving)
      const stopResumed = this.clip === 'stop' && this.elapsed >= LOCOMOTION_THRESHOLDS.stopMinPlay &&
        speed > LOCOMOTION_THRESHOLDS.stopBelow + 0.25
      if (this.elapsed < duration && !turnResolved && !stopResumed) {
        this.previousSpeed = speed
        return { ...out, clip: this.clip, oneShot: true, timeScale: 1, fade: 0, reason: this.reason }
      }
      // Finished or cancelled: fall through to normal selection.
      this.elapsed = 0
      out = { ...out, previous: this.clip, clip: this.clip, changed: false }
    }

    if (input.hero || (input.calm && speed < LOCOMOTION_THRESHOLDS.moving)) {
      const target: LocomotionClip = 'idle'
      this.previousSpeed = speed
      return this.apply(target, input.hero ? 'special close-up' : 'play stopped', LOCOMOTION_THRESHOLDS.fade.recover, out)
    }

    const moving = speed >= LOCOMOTION_THRESHOLDS.moving

    // Pivots: real heading error while facing is rotating, at low/moderate speed. A small steering
    // correction or a high-speed running cut keeps the forward gait instead.
    if (moving && speed > 0.25 && speed <= LOCOMOTION_THRESHOLDS.turnMaxSpeed &&
        absHeadingError >= LOCOMOTION_THRESHOLDS.turnMinAngle && absTurnRate >= LOCOMOTION_THRESHOLDS.turnMinRate &&
        this.turnCooldown <= 0 && !input.calm) {
      const target: LocomotionClip = absHeadingError >= LOCOMOTION_THRESHOLDS.turn180MinAngle
        ? 'turn180'
        : headingError >= 0 ? 'turnRight90' : 'turnLeft90'
      this.turnCooldown = LOCOMOTION_THRESHOLDS.turnCooldown
      this.elapsed = 0
      this.previousSpeed = speed
      const savedPrevious = this.previous
      const degrees = (absHeadingError * 180 / Math.PI).toFixed(0)
      const result = this.apply(target, `turn ${degrees}°`, LOCOMOTION_THRESHOLDS.fade.turn, out)
      this.previous = savedPrevious
      return { ...result, oneShot: true, timeScale: 1 }
    }

    // Stop plant after moving, before settling into the ready stance.
    if (this.previousSpeed > LOCOMOTION_THRESHOLDS.stopBelow && speed <= LOCOMOTION_THRESHOLDS.stopBelow &&
        !input.calm && this.stopCooldown <= 0) {
      this.stopCooldown = LOCOMOTION_THRESHOLDS.stopCooldown
      this.elapsed = 0
      this.previousSpeed = speed
      const result = this.apply('stop', `brake to ${speed.toFixed(2)} m/s`, LOCOMOTION_THRESHOLDS.fade.stop, out)
      return { ...result, oneShot: true, timeScale: 1 }
    }

    let target: LocomotionClip
    let reason: string
    let fade: number = LOCOMOTION_THRESHOLDS.fade.locomotion
    // Strafe/backpedal only apply when facing is stable and the sideways/backward input persists;
    // a one-frame lag while the body rotates to a new heading is a turn, not a shuffle.
    const stableFacing = absTurnRate < LOCOMOTION_THRESHOLDS.turnMinRate
    let lateralTarget: 'strafeLeft' | 'strafeRight' | 'backpedal' | null = null
    if (moving && stableFacing) {
      if (localForward < -LOCOMOTION_THRESHOLDS.backpedalMin && Math.abs(localForward) >= Math.abs(localRight) * 0.8) {
        lateralTarget = 'backpedal'
      } else if (Math.abs(localRight) >= LOCOMOTION_THRESHOLDS.lateralMin && Math.abs(localRight) >= Math.abs(localForward) * 0.9) {
        lateralTarget = localRight > 0 ? 'strafeRight' : 'strafeLeft'
      }
    }
    if (lateralTarget !== null && lateralTarget === this.directionCandidate) this.directionTime += step
    else {
      this.directionCandidate = lateralTarget
      this.directionTime = 0
    }
    const lateralReady = lateralTarget !== null &&
      (this.directionTime >= LOCOMOTION_THRESHOLDS.directionHold || this.clip === lateralTarget)
    const forwardAligned = absHeadingError <= LOCOMOTION_THRESHOLDS.accelHeading
    if (!moving) {
      target = input.calm ? 'idle' : 'athleticReady'
      reason = target === 'idle' ? 'calm stance' : 'athletic ready stance'
      fade = LOCOMOTION_THRESHOLDS.fade.recover
    } else if (lateralReady && lateralTarget === 'backpedal') {
      target = 'backpedal'
      reason = 'backpedal'
    } else if (lateralReady && lateralTarget !== null) {
      target = lateralTarget
      reason = target === 'strafeRight' ? 'strafe right' : 'strafe left'
    } else if (forwardAligned && speed > 0.4 && speed < LOCOMOTION_THRESHOLDS.jogMax &&
        accel >= (this.clip === 'accelerate' ? LOCOMOTION_THRESHOLDS.accelerateExit : LOCOMOTION_THRESHOLDS.accelerate)) {
      target = 'accelerate'
      reason = `accelerating ${accel.toFixed(0)} m/s²`
      fade = LOCOMOTION_THRESHOLDS.fade.accelerate
    } else if (forwardAligned && speed > LOCOMOTION_THRESHOLDS.stopBelow && accel <= (this.clip === 'decelerate' ? LOCOMOTION_THRESHOLDS.decelerateExit : LOCOMOTION_THRESHOLDS.decelerate)) {
      target = 'decelerate'
      reason = `braking ${accel.toFixed(0)} m/s²`
      fade = LOCOMOTION_THRESHOLDS.fade.accelerate
    } else {
      // Forward speed bands with hysteresis around the current band.
      let band = FORWARD_BANDS.indexOf(this.clip as CycleLocomotionClip)
      if (band < 0) band = 0
      const h = LOCOMOTION_THRESHOLDS.bandHysteresis
      while (band < FORWARD_BANDS.length - 1 && speed > FORWARD_LIMITS[band] + h) band++
      while (band > 0 && speed < FORWARD_LIMITS[band - 1] - h) band--
      target = FORWARD_BANDS[band]
      reason = `speed ${speed.toFixed(2)} m/s`
    }

    this.previousSpeed = speed
    const result = this.apply(target, reason, fade, out)
    return {
      ...result,
      timeScale: isCycle(result.clip) ? cycleTimeScale(result.clip, speed) : 1,
      oneShot: ONE_SHOTS.has(result.clip),
    }
  }
}

export { LOCOMOTION_SYNC }
