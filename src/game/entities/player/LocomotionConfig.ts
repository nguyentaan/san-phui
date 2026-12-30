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
  walk: {
    duration: 0.85, duty: 0.56, stride: 0.15, drop: 0.82, lift: 0.14,
    arm: 0.52, elbow: 0.55, lean: 0.07, hipTwist: 0.05, shoulderTwist: 0.12,
    pelvisRoll: 0.028, spineRoll: 0.07, out: 0.05, flight: 0, direction: 1,
  },
  jog: {
    duration: 0.64, duty: 0.44, stride: 0.225, drop: 0.79, lift: 0.21,
    arm: 0.80, elbow: 1.0, lean: 0.17, hipTwist: 0.065, shoulderTwist: 0.17,
    pelvisRoll: 0.04, spineRoll: 0.095, out: 0.07, flight: 0.035, direction: 1,
  },
  run: {
    duration: 0.58, duty: 0.36, stride: 0.25, drop: 0.79, lift: 0.29,
    arm: 0.95, elbow: 1.2, lean: 0.22, hipTwist: 0.075, shoulderTwist: 0.21,
    pelvisRoll: 0.045, spineRoll: 0.11, out: 0.08, flight: 0.07, direction: 1,
  },
  sprint: {
    duration: 0.42, duty: 0.34, stride: 0.30, drop: 0.78, lift: 0.39,
    arm: 1.28, elbow: 1.55, lean: 0.40, hipTwist: 0.095, shoulderTwist: 0.29,
    pelvisRoll: 0.055, spineRoll: 0.14, out: 0.10, flight: 0.11, direction: 1,
  },
  accelerate: {
    duration: 0.46, duty: 0.36, stride: 0.26, drop: 0.75, lift: 0.28,
    arm: 1.15, elbow: 1.4, lean: 0.35, hipTwist: 0.08, shoulderTwist: 0.23,
    pelvisRoll: 0.05, spineRoll: 0.12, out: 0.09, flight: 0.07, direction: 1,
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

/** Authored ground speed of each cyclic clip at timeScale 1 (metres per second). */
export function cycleReferenceSpeed(name: CycleLocomotionClip): number {
  const gait = GAITS[name]
  return 2 * gait.stride / (gait.duty * gait.duration)
}

export const LOCOMOTION_REFERENCE: Readonly<Record<CycleLocomotionClip, number>> = Object.fromEntries(
  CYCLE_LOCOMOTION.map(name => [name, cycleReferenceSpeed(name)]),
) as Record<CycleLocomotionClip, number>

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

export const LOCOMOTION_SYNC = { min: 0.55, max: 3.2, damp: 14 } as const

/** Playback rate that makes a clip's authored stride cover the actual ground speed. */
export function cycleTimeScale(clip: CycleLocomotionClip, speed: number): number {
  const reference = LOCOMOTION_REFERENCE[clip]
  const ratio = Number.isFinite(speed) ? Math.max(0, speed) / reference : 0
  return Math.min(LOCOMOTION_SYNC.max, Math.max(LOCOMOTION_SYNC.min, ratio))
}

/** State-machine thresholds, in metres per second / radians per second. */
export const LOCOMOTION_THRESHOLDS = {
  moving: 0.15,
  walkMax: 2.8,
  jogMax: 5.0,
  runMax: 7.6,
  /** Hysteresis around band boundaries so a speed hovering on a threshold cannot flicker. */
  bandHysteresis: 0.22,
  /** Positive acceleration triggers the accelerate drive clip. */
  accelerate: 10,
  /** Negative acceleration triggers braking footwork. */
  decelerate: -14,
  /** Falling below this speed after moving triggers the stop plant. */
  stopBelow: 0.8,
  /** Local movement components needed before strafe/backpedal replace forward locomotion. */
  lateralMin: 0.55,
  backpedalMin: 0.45,
  /** Facing change rate (rad/s) that triggers 90/180 pivot clips. */
  turnMin: 3.2,
  turn180Min: 8.5,
  turnCooldown: 0.42,
  /** Crossfade durations in seconds. */
  fade: {
    locomotion: 0.14,
    accelerate: 0.11,
    stop: 0.10,
    turn: 0.10,
    action: 0.07,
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
