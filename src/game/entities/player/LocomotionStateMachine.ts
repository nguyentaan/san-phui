import {
  CYCLE_LOCOMOTION, LOCOMOTION_DURATION, LOCOMOTION_SYNC, LOCOMOTION_THRESHOLDS,
  cycleTimeScale, type CycleLocomotionClip, type LocomotionClip,
} from './LocomotionConfig'

/** Per-frame motion values shared through refs (never React state) from player/entity controllers. */
export interface PlayerMotionSample {
  speed: number
  /** Local movement direction relative to facing: +right (character's +X) / +forward (+Z). */
  localRight: number
  localForward: number
  /** Ground-speed acceleration in m/s². */
  acceleration: number
  /** Facing angular velocity in rad/s (+ = turning toward character's right). */
  turnRate: number
}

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
  private cooldown = 0
  private previousSpeed = 0

  reset(clip: LocomotionClip = 'athleticReady') {
    this.clip = this.previous = clip
    this.elapsed = 0
    this.reason = 'reset'
    this.cooldown = 0
    this.previousSpeed = 0
  }

  get isOneShot() { return ONE_SHOTS.has(this.clip) }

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
    const accel = finite(input.acceleration)
    const turnRate = finite(input.turnRate)
    const right = finite(input.localRight)
    const forward = finite(input.localForward)
    this.elapsed += step
    this.cooldown = Math.max(0, this.cooldown - step)

    let out: LocomotionOutput = {
      clip: this.clip, previous: this.previous, changed: false, oneShot: false,
      timeScale: isCycle(this.clip) && !ONE_SHOTS.has(this.clip) ? cycleTimeScale(this.clip, speed) : 1,
      fade: 0, reason: this.reason,
    }

    // One-shot pivot/stop clips run to completion unless play stops or the hero is requested.
    if (ONE_SHOTS.has(this.clip)) {
      if (input.hero || input.calm) {
        const target: LocomotionClip = 'idle'
        this.previousSpeed = speed
        return this.apply(target, input.hero ? 'special close-up' : 'play stopped', LOCOMOTION_THRESHOLDS.fade.recover, out)
      }
      if (this.elapsed < LOCOMOTION_DURATION[this.clip]) {
        this.previousSpeed = speed
        return { ...out, clip: this.clip, oneShot: true, timeScale: 1, fade: 0, reason: this.reason }
      }
      // Finished: fall through to normal selection with a short recovery cooldown.
      this.elapsed = 0
      out = { ...out, previous: this.clip, clip: this.clip, changed: false }
    }

    if (input.hero || (input.calm && speed < LOCOMOTION_THRESHOLDS.moving)) {
      const target: LocomotionClip = 'idle'
      this.previousSpeed = speed
      return this.apply(target, input.hero ? 'special close-up' : 'play stopped', LOCOMOTION_THRESHOLDS.fade.recover, out)
    }

    const moving = speed >= LOCOMOTION_THRESHOLDS.moving
    const lateralLength = Math.hypot(right, forward)
    const localRight = lateralLength > 1e-4 ? right / lateralLength : 0
    const localForward = lateralLength > 1e-4 ? forward / lateralLength : 1

    // Pivots: a sharp facing change while moving gets its own planted footwork clip.
    const absTurn = Math.abs(turnRate)
    if (moving && speed > 0.25 && absTurn >= LOCOMOTION_THRESHOLDS.turnMin && this.cooldown <= 0 && !input.calm) {
      const target: LocomotionClip = absTurn >= LOCOMOTION_THRESHOLDS.turn180Min ? 'turn180' : turnRate > 0 ? 'turnRight90' : 'turnLeft90'
      this.cooldown = LOCOMOTION_THRESHOLDS.turnCooldown
      this.elapsed = 0
      this.previousSpeed = speed
      const savedPrevious = this.previous
      const result = this.apply(target, `turn ${absTurn.toFixed(1)} rad/s`, LOCOMOTION_THRESHOLDS.fade.turn, out)
      this.previous = savedPrevious
      return { ...result, oneShot: true, timeScale: 1 }
    }

    // Stop plant after moving, before settling into the ready stance.
    if (this.previousSpeed > LOCOMOTION_THRESHOLDS.stopBelow && speed <= LOCOMOTION_THRESHOLDS.stopBelow && !input.calm && this.cooldown <= 0) {
      this.cooldown = 0.18
      this.elapsed = 0
      this.previousSpeed = speed
      const result = this.apply('stop', `brake to ${speed.toFixed(2)} m/s`, LOCOMOTION_THRESHOLDS.fade.stop, out)
      return { ...result, oneShot: true, timeScale: 1 }
    }

    let target: LocomotionClip
    let reason: string
    let fade: number = LOCOMOTION_THRESHOLDS.fade.locomotion
    if (!moving) {
      target = input.calm ? 'idle' : 'athleticReady'
      reason = target === 'idle' ? 'calm stance' : 'athletic ready stance'
      fade = LOCOMOTION_THRESHOLDS.fade.recover
    } else if (localForward < -LOCOMOTION_THRESHOLDS.backpedalMin && Math.abs(localForward) >= Math.abs(localRight) * 0.8) {
      target = 'backpedal'
      reason = 'backpedal'
    } else if (Math.abs(localRight) >= LOCOMOTION_THRESHOLDS.lateralMin && Math.abs(localRight) >= Math.abs(localForward) * 0.9) {
      target = localRight > 0 ? 'strafeRight' : 'strafeLeft'
      reason = target === 'strafeRight' ? 'strafe right' : 'strafe left'
    } else if (speed > 0.4 && accel >= LOCOMOTION_THRESHOLDS.accelerate) {
      target = 'accelerate'
      reason = `accelerating ${accel.toFixed(0)} m/s²`
      fade = LOCOMOTION_THRESHOLDS.fade.accelerate
    } else if (speed > LOCOMOTION_THRESHOLDS.stopBelow && accel <= LOCOMOTION_THRESHOLDS.decelerate) {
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
