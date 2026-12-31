import type { AnimationEvent } from './AnimationEvents'

/** Locomotion clip names shipped in animation Phase 1. */
export const LOCOMOTION_CLIPS = [
  'idle', 'athleticReady',
  'walk', 'jog', 'run', 'sprint',
  'accelerate', 'decelerate', 'stop',
  'turnLeft90', 'turnRight90', 'turn180',
  'strafeLeft', 'strafeRight', 'backpedal',
] as const
export type LocomotionClip = typeof LOCOMOTION_CLIPS[number]
export type CycleLocomotionClip = 'walk' | 'jog' | 'run' | 'sprint' | 'accelerate' | 'decelerate' | 'strafeLeft' | 'strafeRight' | 'backpedal'
export type OneShotLocomotionClip = 'stop' | 'turnLeft90' | 'turnRight90' | 'turn180'

export const CYCLE_LOCOMOTION: readonly CycleLocomotionClip[] = [
  'walk', 'jog', 'run', 'sprint', 'accelerate', 'decelerate', 'strafeLeft', 'strafeRight', 'backpedal',
]
export const ONE_SHOT_LOCOMOTION: readonly OneShotLocomotionClip[] = [
  'stop', 'turnLeft90', 'turnRight90', 'turn180',
]

export interface GaitParameters {
  /** Seconds for one complete two-step cycle at reference speed. */
  readonly duration: number
  /** Share of the cycle one foot is on the ground. */
  readonly duty: number
  /** Half of the foot's local stance travel, in metres. */
  readonly stride: number
  /** Hip height parameter passed to the two-bone leg solver, in metres. */
  readonly drop: number
  /** Peak swing-foot lift, in metres. */
  readonly lift: number
  /** Arm swing amplitude in radians. */
  readonly arm: number
  readonly elbow: number
  /** Forward (+) / backward (-) torso lean in radians. */
  readonly lean: number
  readonly hipTwist: number
  readonly shoulderTwist: number
  readonly pelvisRoll: number
  readonly spineRoll: number
  readonly out: number
  /** Flight height in metres for running strides. */
  readonly flight: number
  /** Torso lean around the local Z axis for lateral strafing. */
  readonly sideLean?: number
  /** -1 moves toward character-left, +1 toward character-right, 0 is forward. */
  readonly lateral?: -1 | 0 | 1
  /** -1 moves backward, +1 forward. */
  readonly direction: 1 | -1
}

export const GAITS: Readonly<Record<CycleLocomotionClip, GaitParameters>> = {
  // The 19-bone rig has no ankle/foot bone, so bigger strides tilt the whole boot and make the
  // pelvis bounce. These stay close to the original silhouette; motion plays at natural 1x
  // (see LOCOMOTION_REFERENCE) instead of spinning the limbs to match arcade ground speed.
  walk: {
    duration: 0.85, duty: 0.56, stride: 0.18, drop: 0.81, lift: 0.14,
    arm: 0.56, elbow: 0.58, lean: 0.07, hipTwist: 0.05, shoulderTwist: 0.12,
    pelvisRoll: 0.028, spineRoll: 0.07, out: 0.05, flight: 0, direction: 1,
  },
  jog: {
    duration: 0.64, duty: 0.44, stride: 0.24, drop: 0.785, lift: 0.21,
    arm: 0.82, elbow: 1.02, lean: 0.18, hipTwist: 0.065, shoulderTwist: 0.18,
    pelvisRoll: 0.04, spineRoll: 0.10, out: 0.07, flight: 0.012, direction: 1,
  },
  run: {
    duration: 0.58, duty: 0.42, stride: 0.27, drop: 0.785, lift: 0.29,
    arm: 1.0, elbow: 1.25, lean: 0.24, hipTwist: 0.078, shoulderTwist: 0.22,
    pelvisRoll: 0.045, spineRoll: 0.11, out: 0.08, flight: 0.025, direction: 1,
  },
  sprint: {
    duration: 0.42, duty: 0.34, stride: 0.32, drop: 0.775, lift: 0.39,
    arm: 1.32, elbow: 1.6, lean: 0.40, hipTwist: 0.095, shoulderTwist: 0.29,
    pelvisRoll: 0.055, spineRoll: 0.14, out: 0.10, flight: 0.04, direction: 1,
  },
  accelerate: {
    duration: 0.46, duty: 0.36, stride: 0.27, drop: 0.75, lift: 0.28,
    arm: 1.18, elbow: 1.42, lean: 0.34, hipTwist: 0.08, shoulderTwist: 0.23,
    pelvisRoll: 0.05, spineRoll: 0.12, out: 0.09, flight: 0.015, direction: 1,
  },
  decelerate: {
    duration: 0.50, duty: 0.56, stride: 0.15, drop: 0.80, lift: 0.10,
    arm: 0.60, elbow: 0.75, lean: -0.08, hipTwist: 0.04, shoulderTwist: 0.10,
    pelvisRoll: 0.035, spineRoll: 0.07, out: 0.16, flight: 0, direction: 1,
  },
  backpedal: {
    duration: 0.60, duty: 0.50, stride: 0.20, drop: 0.78, lift: 0.11,
    arm: 0.38, elbow: 0.55, lean: -0.08, hipTwist: 0.04, shoulderTwist: 0.10,
    pelvisRoll: 0.03, spineRoll: 0.06, out: 0.12, flight: 0, direction: -1,
  },
  strafeLeft: {
    duration: 0.46, duty: 0.46, stride: 0.17, drop: 0.78, lift: 0.12,
    arm: 0.34, elbow: 0.55, lean: 0.08, hipTwist: 0.025, shoulderTwist: 0.06,
    pelvisRoll: 0.035, spineRoll: 0.08, out: 0.12, flight: 0, direction: 1,
    lateral: -1, sideLean: -0.10,
  },
  strafeRight: {
    duration: 0.46, duty: 0.46, stride: 0.17, drop: 0.78, lift: 0.12,
    arm: 0.34, elbow: 0.55, lean: 0.08, hipTwist: 0.025, shoulderTwist: 0.06,
    pelvisRoll: 0.035, spineRoll: 0.08, out: 0.12, flight: 0, direction: 1,
    lateral: 1, sideLean: 0.10,
  },
}

/** The foot's backwards sweep speed at playback rate 1 (metres per second). */
export function authoredStanceSpeed(name: CycleLocomotionClip): number {
  const gait = GAITS[name]
  return 2 * gait.stride / (gait.duty * gait.duration)
}

/**
 * Natural playback speed for each cyclic clip: a clip at its reference speed plays at 1x.
 * These match typical in-game ground speeds so locomotion stays near 1x instead of spinning.
 */
export const LOCOMOTION_REFERENCE: Readonly<Record<CycleLocomotionClip, number>> = {
  walk: 2.5,
  jog: 4.6,
  run: 6.4,
  sprint: 9.2,
  accelerate: 4.2,
  decelerate: 3.2,
  strafeLeft: 3.0,
  strafeRight: 3.0,
  backpedal: 3.0,
}

export function cycleReferenceSpeed(name: CycleLocomotionClip): number {
  return LOCOMOTION_REFERENCE[name]
}

/**
 * A gait foot lock is only feasible when the ground actually moves at the clip's authored
 * stance speed; at arcade speeds the short chibi legs would drag the pelvis down, so the
 * animation plays naturally instead of snapping.
 */
export function isPlantLockFeasible(
  name: CycleLocomotionClip, groundSpeed: number, timeScale: number, wasLocked = false,
): boolean {
  const authored = authoredStanceSpeed(name) * Math.max(0.01, timeScale)
  if (!Number.isFinite(authored) || authored <= 0 || !(groundSpeed > 0.05)) return false
  const ratio = groundSpeed / authored
  const min = wasLocked ? LOCOMOTION_THRESHOLDS.lockExitMin : LOCOMOTION_THRESHOLDS.lockEnterMin
  const max = wasLocked ? LOCOMOTION_THRESHOLDS.lockExitMax : LOCOMOTION_THRESHOLDS.lockEnterMax
  return ratio >= min && ratio <= max
}

export const LOCOMOTION_DURATION: Readonly<Record<LocomotionClip, number>> = {
  idle: 2.4,
  athleticReady: 2.2,
  walk: GAITS.walk.duration,
  jog: GAITS.jog.duration,
  run: GAITS.run.duration,
  sprint: GAITS.sprint.duration,
  accelerate: GAITS.accelerate.duration,
  decelerate: GAITS.decelerate.duration,
  strafeLeft: GAITS.strafeLeft.duration,
  strafeRight: GAITS.strafeRight.duration,
  backpedal: GAITS.backpedal.duration,
  stop: 0.42,
  turnLeft90: 0.46,
  turnRight90: 0.46,
  turn180: 0.72,
}

/** Local damping keeps every cyclic clip at natural 1x; only small corrections near reference speeds. */
export const LOCOMOTION_SYNC = { min: 0.75, max: 1.15, damp: 10 } as const

/** Playback rate that makes a clip's authored stride cover the actual ground speed. */
export function cycleTimeScale(clip: CycleLocomotionClip, speed: number): number {
  const reference = LOCOMOTION_REFERENCE[clip]
  const ratio = Number.isFinite(speed) ? Math.max(0, speed) / reference : 0
  return Math.min(LOCOMOTION_SYNC.max, Math.max(LOCOMOTION_SYNC.min, ratio))
}

/** Crossfade for a same-controller clip change that arrives without a machine transition fade. */
export function transitionFade(clip: string): number {
  if (clip === 'stop') return LOCOMOTION_THRESHOLDS.fade.stop
  if (clip.startsWith('turn')) return LOCOMOTION_THRESHOLDS.fade.turn
  if (clip === 'kick' || clip === 'pass') return LOCOMOTION_THRESHOLDS.fade.action
  if (clip === 'accelerate') return LOCOMOTION_THRESHOLDS.fade.accelerate
  if ((CYCLE_LOCOMOTION as readonly string[]).includes(clip)) return LOCOMOTION_THRESHOLDS.fade.locomotion
  return LOCOMOTION_THRESHOLDS.fade.recover
}

/** State-machine thresholds, in metres per second / radians per second. */
export const LOCOMOTION_THRESHOLDS = {
  moving: 0.15,
  walkMax: 2.8,
  jogMax: 5.0,
  runMax: 7.6,
  /** Hysteresis around band boundaries so a speed hovering on a threshold cannot flicker. */
  bandHysteresis: 0.22,
  /** Positive acceleration enters the accelerate drive clip; it exits once acceleration settles. */
  accelerate: 10,
  accelerateExit: 5,
  /** Negative acceleration enters braking footwork; it exits once braking settles. */
  decelerate: -14,
  decelerateExit: -6,
  /** Low-pass rate (1/s) for acceleration so single-frame bot speed jitter cannot swap clips. */
  accelSmooth: 16,
  /** Accelerate/decelerate only apply while facing and travel are roughly aligned, not during a cut. */
  accelHeading: 0.5,
  /** Hysteresis for plant-lock feasibility (enter 0.78-1.30, keep 0.68-1.45). */
  lockEnterMin: 0.78,
  lockEnterMax: 1.3,
  lockExitMin: 0.68,
  lockExitMax: 1.45,
  /** Falling below this speed after moving triggers the stop plant. */
  stopBelow: 0.8,
  stopMinPlay: 0.06,
  stopCooldown: 0.18,
  /** Local movement components needed before strafe/backpedal replace forward locomotion. */
  lateralMin: 0.55,
  backpedalMin: 0.45,
  /** Stable lateral/back input must persist this long before committing to strafe/backpedal. */
  directionHold: 0.08,
  /**
   * Pivot clips key off the facing-relative movement error (radians), not instantaneous yaw velocity:
   * a small steering correction no longer reads as a 180 pivot. Pivots only trigger while facing is
   * actually rotating, at low/moderate speed, and cancel once the heading error resolves so a pivot
   * can never drag on while the player is already running again.
   */
  turnMinAngle: 0.9,
  turn180MinAngle: 2.2,
  turnMinRate: 1.8,
  turnMaxSpeed: 3.0,
  turnRecoveryAngle: 0.35,
  turnMinPlay: 0.14,
  turnCooldown: 0.45,
  /** Crossfade durations in seconds. */
  fade: {
    locomotion: 0.14,
    accelerate: 0.11,
    stop: 0.10,
    turn: 0.10,
    action: 0.06,
    recover: 0.12,
  },
} as const

/**
 * Markers authored alongside the procedural clips. FootPlant/FootLift follow the
 * stance/swing split of the two feet; ball actions keep the shared STRIKE_CONTACT timings.
 * `createPlayerClips` exposes the full table through `LOCOMOTION_MARKERS`/`BALL_ACTION_MARKERS`.
 */
export function gaitMarkers(name: CycleLocomotionClip): AnimationEvent[] {
  const gait = GAITS[name]
  const T = gait.duration
  const stance = gait.duty * T
  const wrap = (time: number) => ((time % T) + T) % T
  const events: AnimationEvent[] = [
    { kind: 'FootPlant', time: 0, foot: 'left', note: name },
    { kind: 'FootLift', time: Number(wrap(stance).toFixed(4)), foot: 'left', note: name },
    { kind: 'FootPlant', time: Number((T / 2).toFixed(4)), foot: 'right', note: name },
    { kind: 'FootLift', time: Number(wrap(T / 2 + stance).toFixed(4)), foot: 'right', note: name },
  ]
  return events.sort((a, b) => a.time - b.time)
}
