import * as THREE from 'three'
import { BODY, HEAD_CENTER } from './PlayerRig'
import { STRIKE_CONTACT } from '../../core/GameConfig'
import { PLAYER_POSE_CONFIG } from '../../core/AssetConfig'
import type { PlayerAnimation } from '../../../shared/types/animation'
import type { AnimationEvent, AnimationMarker, ClipEvents } from './AnimationEvents'
import {
  CYCLE_LOCOMOTION, GAITS, LOCOMOTION_DURATION, LOCOMOTION_REFERENCE, LOCOMOTION_SYNC,
  ONE_SHOT_LOCOMOTION, cycleTimeScale, gaitMarkers, type CycleLocomotionClip,
} from './LocomotionConfig'

export const ACTION_DURATION = { kick: 0.65, pass: 0.5, tackle: 0.85, fall: 1.3, celebrate: 1.8 } as const
/** Foot contact times shared with BallControlSystem (GameConfig): kick 0.25 s, pass 0.19 s. */
export const CONTACT_TIME = STRIKE_CONTACT
/** Authored wind-up peak, contact and follow-through times (seconds) for the kick and pass clips. */
export const STRIKE_TIMING = {
  kick: { wind: 0.14, contact: STRIKE_CONTACT.kick, follow: STRIKE_CONTACT.kick + 0.11 },
  pass: { wind: 0.1, contact: STRIKE_CONTACT.pass, follow: STRIKE_CONTACT.pass + 0.08 },
} as const

/** Presentation can recover from a moving pass before the gameplay action expires.
 * The gameplay timer remains authoritative for the ball strike and input lock. */
export interface TimedPlayerAction {
  name: keyof typeof ACTION_DURATION
  time: number
  visualRecovered?: boolean
}
export function movementAnimation(speed: number, sprinting: boolean): PlayerAnimation {
  return speed < 0.15 ? 'idle' : speed < 3 ? 'walk' : sprinting ? 'sprint' : 'run'
}
export function fieldAnimation(action: TimedPlayerAction | null, consumed: boolean, speed: number, sprinting: boolean): PlayerAnimation {
  // Contact and the authored follow-through must finish before blending to gait.
  // Once we leave the pass, stopping or changing direction must not replay it.
  if (action?.name === 'pass' && consumed && action.time >= STRIKE_TIMING.pass.follow && speed > 0.35) {
    action.visualRecovered = true
  }
  return action && !action.visualRecovered ? action.name : movementAnimation(speed, sprinting)
}
/**
 * Stride cadence matching. Reference speeds are the actual authored local stance speeds of the
 * cyclic clips (stride travel / stance time), so timeScale = groundSpeed / authoredSpeed keeps the
 * planted foot moving at the same speed as the turf. Clamping keeps extreme speeds readable/finite.
 */
export const STRIDE_SYNC = {
  reference: LOCOMOTION_REFERENCE,
  min: LOCOMOTION_SYNC.min,
  max: LOCOMOTION_SYNC.max,
  damp: LOCOMOTION_SYNC.damp,
  leanFullSpeed: 7,
  leanFadeIn: 0.12,
  leanFadeOut: 0.14,
} as const
export type StrideClip = CycleLocomotionClip

/** `AnimationAction.timeScale` that aligns a cyclic clip's cadence with ground speed. */
export function strideTimeScale(clip: StrideClip, speed: number): number {
  return cycleTimeScale(clip, speed)
}

/** Smoothly sync an active stride action's timeScale; paused frames (dt 0) never drift. */
export function syncStrideTimeScale(action: THREE.AnimationAction, clip: StrideClip, speed: number, dt: number): number {
  const target = strideTimeScale(clip, speed)
  if (dt > 0) action.timeScale = THREE.MathUtils.damp(action.timeScale, target, STRIDE_SYNC.damp, dt)
  return action.timeScale
}

/** Strength of the additive lean/bank layer, from a slow jog up to full sprint. */
export function additiveLeanWeight(speed: number): number {
  const value = Number.isFinite(speed) ? Math.max(0, speed) : 0
  return THREE.MathUtils.clamp(value / STRIDE_SYNC.leanFullSpeed, 0, 1)
}

/** Small render-only shoulder-girdle follow-through; deliberately excluded from mocap Power_Kick. */
export function clavicleMotion(clip: ClipName, phase: number, side: 0 | 1, powerKick = false): number {
  if (powerKick) return 0
  const wave = Math.sin(phase * Math.PI * 2)
  if (clip === 'walk' || clip === 'jog' || clip === 'run' || clip === 'sprint' || clip in GAITS) {
    const value = PLAYER_POSE_CONFIG.clavicle.locomotion[side] * wave
    return Math.abs(value) < 1e-12 ? 0 : value
  }
  if (clip === 'kick' || clip === 'pass') {
    const coil = Math.sin(phase * Math.PI)
    const value = PLAYER_POSE_CONFIG.clavicle.action[side] * coil
    return Math.abs(value) < 1e-12 ? 0 : value
  }
  return 0
}

/** Small render-only axial upper-arm roll; Power_Kick leaves the sampled arm pose exact. */
export function upperArmTwistMotion(clip: ClipName, phase: number, side: 0 | 1, powerKick = false): number {
  if (powerKick) return 0
  const locomotion = clip === 'walk' || clip === 'jog' || clip === 'run' || clip === 'sprint' || clip in GAITS
  const action = clip === 'kick' || clip === 'pass'
  if (!locomotion && !action) return 0
  const values = locomotion ? PLAYER_POSE_CONFIG.upperArmTwist.locomotion : PLAYER_POSE_CONFIG.upperArmTwist.action
  const wave = Math.sin(phase * (locomotion ? Math.PI * 2 : Math.PI))
  const value = values[side] * wave
  return Math.abs(value) < 1e-12 ? 0 : value
}

export function dampClavicleAngle(current: number, target: number, dt: number): number {
  return dt > 0 ? THREE.MathUtils.damp(current, target, PLAYER_POSE_CONFIG.clavicle.damping, Math.min(dt, 0.05)) : current
}

/** Actual ground speed between consecutive visual positions, ignoring teleports/restart placements. */
export function stepSpeed(from: { x: number; z: number }, to: { x: number; z: number }, dt: number): number {
  if (!(dt > 0)) return 0
  const step = Math.hypot(to.x - from.x, to.z - from.z)
  if (!Number.isFinite(step)) return 0
  const capped = Math.min(dt, 0.05)
  if (step > capped * 18) return 0
  return Math.min(12, step / capped)
}

const LEAN_JOINTS = ['Spine', 'Head', 'LeftArm', 'RightArm', 'LeftForearm', 'RightForearm'] as const
type LeanJoint = typeof LEAN_JOINTS[number]
const LEAN_DURATION = 0.8
/** Ready-stance upper-body pose (radians), used as the neutral reference for the additive lean layer. */
const NEUTRAL_UPPER: Record<LeanJoint, Vec3> = {
  Spine: [0.07, 0, 0],
  Head: [0.04, 0, 0],
  LeftArm: [0.07, 0, -0.26],
  RightArm: [0.07, 0, 0.26],
  LeftForearm: [-0.42, 0, 0],
  RightForearm: [-0.42, 0, 0],
}

/** Leaning/running upper body: extra forward lean plus a cyclic left-right bank; legs stay untouched. */
function upperBodyPose(joint: LeanJoint, t: number, lean: boolean): Vec3 {
  const base = NEUTRAL_UPPER[joint]
  if (!lean) return [...base]
  const sway = Math.sin(t * Math.PI * 2)
  switch (joint) {
    case 'Spine': return [base[0] + 0.06 + 0.015 * sway, base[1] + 0.035 * sway, base[2] + 0.05 * sway]
    case 'Head': return [base[0] - 0.045 - 0.01 * sway, base[1] - 0.03 * sway, base[2] - 0.035 * sway]
    case 'LeftArm': return [base[0] - 0.05 + 0.05 * sway, base[1], base[2] - 0.06]
    case 'RightArm': return [base[0] - 0.05 - 0.05 * sway, base[1], base[2] + 0.06]
    default: return [base[0] - 0.05, base[1], base[2]]
  }
}

function upperBodyClip(name: string, lean: boolean): THREE.AnimationClip {
  const times = Array.from({ length: 25 }, (_, i) => i * LEAN_DURATION / 24)
  const euler = new THREE.Euler(), quaternion = new THREE.Quaternion()
  const tracks = LEAN_JOINTS.map(joint => {
    const values: number[] = []
    for (const time of times) {
      quaternion.setFromEuler(euler.set(...upperBodyPose(joint, time / LEAN_DURATION, lean)))
      quaternion.toArray(values, values.length)
    }
    return new THREE.QuaternionKeyframeTrack(`${joint}.quaternion`, times, values)
  })
  return new THREE.AnimationClip(name, LEAN_DURATION, tracks)
}

/**
 * Additive motion layers built through THREE.AnimationUtils.makeClipAdditive. The source pose is the lean/bank
 * upper body; the reference is the neutral ready stance, so the stored tracks are pure additive deltas and the
 * clip's blendMode is AdditiveAnimationBlendMode. Kept out of `createPlayerClips` so existing clip checks
 * (and one-shot timing) stay unchanged.
 */
export function createAdditiveClips(): { lean: THREE.AnimationClip } {
  const reference = upperBodyClip('lean-reference', false)
  const source = upperBodyClip('lean', true)
  const lean = THREE.AnimationUtils.makeClipAdditive(source, 0, reference, 30)
  return { lean }
}
const joints = ['Hips', 'Spine', 'Head', 'LeftArm', 'RightArm', 'LeftForearm', 'RightForearm', 'LeftThigh', 'RightThigh', 'LeftShin', 'RightShin'] as const
type Joint = typeof joints[number]
type Vec3 = [number, number, number]
/** Joint rotations, squash of the hips and spine (volume kept), and height off the ground. */
type Pose = Partial<Record<Joint, Vec3>> & { squash?: number; stretch?: number; air?: number }
/** Extra clips that only the view uses: other ways to celebrate, and losing. */
export type ClipName = PlayerAnimation | 'celebrate2' | 'celebrate3' | 'dejected'

/** Eases through [time, value] keys. */
function keys(t: number, list: [number, number][]) {
  let i = 1
  while (i < list.length - 1 && list[i][0] < t) i++
  const [a, from] = list[i - 1], [b, to] = list[i]
  return THREE.MathUtils.lerp(from, to, THREE.MathUtils.smoothstep(t, a, b))
}

/** Two-bone leg IK: foot target `z` metres ahead and `drop` metres below the hip joint. Returns [thigh, shin] X rotations. */
function leg(targetZ: number, drop: number): [number, number] {
  const l1 = BODY.field.knee, l2 = BODY.field.sole
  const d = Math.min(Math.hypot(targetZ, drop), l1 + l2 - 0.004)
  const knee = Math.acos(THREE.MathUtils.clamp((d * d - l1 * l1 - l2 * l2) / (2 * l1 * l2), -1, 1))
  const thigh = Math.atan2(targetZ, drop) + Math.atan2(l2 * Math.sin(knee), l1 + l2 * Math.cos(knee))
  return [-thigh, knee]
}

/** Planar side-step IK: lateral foot target `x` relative to the hip, mirrored per leg to keep knees natural. */
function legLateral(targetX: number, drop: number, side: number): [number, number] {
  const l1 = BODY.field.knee, l2 = BODY.field.sole
  const d = Math.min(Math.hypot(targetX, drop), l1 + l2 - 0.004)
  const knee = Math.acos(THREE.MathUtils.clamp((d * d - l1 * l1 - l2 * l2) / (2 * l1 * l2), -1, 1))
  const phi = Math.atan2(targetX, drop)
  const alpha = Math.atan2(l2 * Math.sin(knee), l1 + l2 * Math.cos(knee))
  const bend = side < 0 ? -1 : 1
  return [phi + bend * alpha, -bend * knee]
}

/** Shared athletic-ready base pose used by idle/turn/stop transitions so crossfades start and end cleanly. */
function readyBase(p: Pose, breath = 0) {
  p.Hips = [0.04, 0.025 * breath, 0.02 * breath]
  p.Spine = [0.17 + 0.015 * breath, 0.04 * breath, 0.02 * breath]
  p.Head = [-0.05 - 0.01 * breath, -0.03 * breath, 0]
  p.LeftArm = [0.22 + 0.03 * breath, 0, -0.34]
  p.RightArm = [0.22 - 0.03 * breath, 0, 0.34]
  p.LeftForearm = [-0.72, 0, 0]
  p.RightForearm = [-0.72, 0, 0]
  p.LeftThigh = [-0.34 + 0.02 * breath, 0, -0.11]
  p.RightThigh = [-0.34 - 0.02 * breath, 0, 0.11]
  p.LeftShin = [0.54 + 0.02 * breath, 0, 0]
  p.RightShin = [0.54 - 0.02 * breath, 0, 0]
  p.stretch = 0.01 * breath
}

/** `t` runs from 0 to 1 over the clip. */
function pose(name: ClipName, t: number, duration: number): Pose {
  const wave = Math.sin(t * Math.PI * 2), double = Math.cos(t * Math.PI * 4)
  const p: Pose = { LeftArm: [0, 0, -0.2], RightArm: [0, 0, 0.2] }
  if (name === 'idle') {
    // Calm standing idle (dead ball/result/sideline): loose arms, subtle breathing and weight shift.
    p.stretch = 0.025 * double
    p.Hips = [0, 0, 0.025 * wave]
    p.Spine = [0.07 + 0.02 * double, 0.07 * wave, -0.025 * wave]
    p.Head = [0.04 - 0.02 * double, 0.2 * wave, 0.04 * wave]
    p.LeftArm = [0.07 + 0.04 * wave, 0, -0.26 - 0.04 * double]
    p.RightArm = [0.07 - 0.04 * wave, 0, 0.26 + 0.04 * double]
    p.LeftForearm = p.RightForearm = [-0.42 - 0.08 * double, 0, 0]
    p.LeftThigh = [-0.3, 0, -0.13]
    p.RightThigh = [0.08, 0, 0.13]
    p.LeftShin = [0.36 + 0.05 * double, 0, 0]
    p.RightShin = [0.14 + 0.05 * double, 0, 0]
  } else if (name === 'athleticReady') {
    // In-play ready stance: lower centre of gravity, feet apart, elbows bent, light bounce.
    const breath = Math.sin(t * Math.PI * 2), bounce = Math.cos(t * Math.PI * 4)
    readyBase(p, breath)
    p.stretch = 0.012 * bounce
    p.Hips = [0.04, 0.035 * breath, 0.025 * breath]
    p.Spine = [0.17 + 0.02 * bounce, 0.05 * breath, 0.03 * breath]
    p.Head = [-0.05 - 0.015 * bounce, -0.03 * breath, 0]
    p.LeftArm = [0.22 + 0.04 * breath, 0, -0.34 - 0.02 * bounce]
    p.RightArm = [0.22 - 0.04 * breath, 0, 0.34 + 0.02 * bounce]
  } else if (name in GAITS) {
    const c = GAITS[name as CycleLocomotionClip]
    const flex = c.lift * 0.13
    const c1 = Math.cos(t * Math.PI * 2), s1 = Math.sin(t * Math.PI * 2)
    const lateral = c.lateral ?? 0
    if (lateral) {
      // Side shuffle: feet travel sideways while the chest stays mostly square, with a lean into the step.
      const step = (phase: number) => {
        const u = phase - Math.floor(phase)
        if (u < c.duty) {
          const k = u / c.duty
          return { x: lateral * c.stride * (1 - 2 * k), drop: c.drop - flex * Math.sin(Math.PI * k) }
        }
        const v = (u - c.duty) / (1 - c.duty)
        const reach = v * v * (3 - 2 * v), lift = Math.pow(Math.sin(Math.PI * v), 0.85)
        return { x: lateral * c.stride * (2 * reach - 1), drop: c.drop - c.lift * lift }
      }
      const l = step(t), r = step(t + 0.5)
      const [ltz, lsz] = legLateral(l.x, l.drop, -1)
      const [rtz, rsz] = legLateral(r.x, r.drop, 1)
      p.LeftThigh = [0.05, 0, ltz]
      p.RightThigh = [0.05, 0, rtz]
      p.LeftShin = [0, 0, lsz]
      p.RightShin = [0, 0, rsz]
      p.air = 0
      p.Hips = [0.03, 0.03 * c1, c.pelvisRoll * 0.8 * s1]
      p.Spine = [c.lean, -c.shoulderTwist * c1, c.sideLean ?? 0]
      p.Head = [-c.lean * 0.5, c.shoulderTwist * 0.8 * c1, -(c.sideLean ?? 0) * 0.6]
      p.LeftArm = [0.12 + 0.10 * c1, 0, -0.30 - c.out]
      p.RightArm = [0.12 - 0.10 * c1, 0, 0.30 + c.out]
      p.LeftForearm = p.RightForearm = [-0.62, 0, 0]
      p.stretch = 0.012 * Math.cos(t * Math.PI * 4)
    } else {
      // Forward/backward gait cycle: each foot has a linear planted stance, a lifted swing and an IK knee bend.
      const direction = c.direction
      const step = (phase: number) => {
        const u = phase - Math.floor(phase)
        if (u < c.duty) {
          const k = u / c.duty
          return { z: direction * c.stride * (1 - 2 * k), drop: c.drop - flex * Math.sin(Math.PI * k) }
        }
        const v = (u - c.duty) / (1 - c.duty)
        const reach = v * v * (3 - 2 * v), lift = Math.pow(Math.sin(Math.PI * v), 0.85)
        return { z: direction * c.stride * (2 * reach - 1), drop: c.drop - c.lift * lift }
      }
      const l = step(t), r = step(t + 0.5)
      const [lt, lk] = leg(l.z, l.drop), [rt, rk] = leg(r.z, r.drop)
      p.LeftThigh = [lt, 0, 0]
      p.RightThigh = [rt, 0, 0]
      p.LeftShin = [lk, 0, 0]
      p.RightShin = [rk, 0, 0]
      const window = 0.5 - c.duty
      let air = 0
      if (window > 0) {
        const w = ((t % 0.5) - c.duty) / window
        if (w > 0 && w < 1) air = c.flight * Math.sin(Math.PI * w)
      }
      p.air = air
      // Hips lead the stride, shoulders counter-rotate, torso leans over the stance leg.
      p.Hips = [0, c.hipTwist * c1, -c.pelvisRoll * s1]
      p.Spine = [c.lean, -(c.hipTwist + c.shoulderTwist) * c1, c.spineRoll * s1]
      p.Head = [-c.lean * 0.62, c.shoulderTwist * 0.85 * c1, -c.spineRoll * 0.5 * s1]
      // Opposite arm swings forward with the leading leg; elbows pump with the shoulder line.
      p.LeftArm = [c.arm * c1, 0, -0.2 - c.out]
      p.RightArm = [-c.arm * c1, 0, 0.2 + c.out]
      p.LeftForearm = [-(c.elbow + 0.28 * c1), 0, 0]
      p.RightForearm = [-(c.elbow - 0.28 * c1), 0, 0]
    }
  } else if (name === 'stop') {
    // Brake and settle: brace low with arms out, then return to the shared ready stance.
    const brace = keys(t, [[0, 1], [0.34, 0.72], [1, 0]])
    const brace2 = keys(t, [[0, 1], [0.5, 0.35], [1, 0]])
    readyBase(p, 0)
    p.Hips = [-0.04 * brace2, 0, 0.04 * brace]
    p.Spine = [0.12 + 0.07 * brace2, 0, -0.03 * brace]
    p.Head = [-0.04 + 0.04 * brace2, 0, 0.02 * brace]
    p.LeftThigh = [-0.34 - 0.16 * brace2, 0, -0.11 - 0.03 * brace]
    p.RightThigh = [-0.34 - 0.06 * brace2, 0, 0.11 + 0.03 * brace]
    p.LeftShin = [0.54 + 0.22 * brace2, 0, 0]
    p.RightShin = [0.54 + 0.16 * brace2, 0, 0]
    p.LeftArm = [0.22 + 0.26 * brace, 0, -0.34 - 0.12 * brace]
    p.RightArm = [0.22 + 0.26 * brace, 0, 0.34 + 0.12 * brace]
    p.LeftForearm = p.RightForearm = [-0.72 - 0.12 * brace, 0, 0]
    p.stretch = 0
  } else if (name === 'turnLeft90' || name === 'turnRight90') {
    // Quick 90-degree pivot: planted support foot, stepping foot arcs around, torso winds then resets.
    const s = name === 'turnRight90' ? 1 : -1
    const pivot = keys(t, [[0, 0], [0.32, 1], [0.68, 1], [1, 0]])
    const lift = Math.sin(Math.PI * t)
    readyBase(p, 0)
    p.Hips = [0.04, s * 0.30 * pivot, -s * 0.06 * pivot]
    p.Spine = [0.17, s * 0.44 * pivot, s * 0.04 * pivot]
    p.Head = [-0.05, -s * 0.20 * pivot, 0]
    if (s > 0) {
      p.RightThigh = [-0.34 - 0.34 * lift, 0, 0.11 + 0.12 * pivot]
      p.RightShin = [0.54 + 0.46 * lift, 0, 0]
    } else {
      p.LeftThigh = [-0.34 - 0.34 * lift, 0, -0.11 - 0.12 * pivot]
      p.LeftShin = [0.54 + 0.46 * lift, 0, 0]
    }
    p.LeftArm = [0.22, 0, -0.34 - s * 0.10 * pivot]
    p.RightArm = [0.22, 0, 0.34 - s * 0.10 * pivot]
    p.LeftForearm = p.RightForearm = [-0.72, 0, 0]
    p.stretch = 0
  } else if (name === 'turn180') {
    // Two-step 180 reversal: first foot pivots, second foot follows, torso unwinds into the ready stance.
    const a = keys(t, [[0, 0], [0.24, 1], [0.52, 0], [1, 0]])
    const b = keys(t, [[0, 0], [0.48, 0], [0.74, 1], [1, 0]])
    const twist = Math.sin(Math.PI * t)
    readyBase(p, 0)
    p.Hips = [0.04, 0.36 * twist, -0.08 * twist]
    p.Spine = [0.17, 0.72 * twist, 0.06 * Math.sin(t * Math.PI * 2)]
    p.Head = [-0.05, -0.36 * twist, 0]
    p.LeftThigh = [-0.34 - 0.26 * a, 0, -0.11 + 0.10 * a]
    p.LeftShin = [0.54 + 0.38 * a, 0, 0]
    p.RightThigh = [-0.34 - 0.28 * b, 0, 0.11 - 0.10 * b]
    p.RightShin = [0.54 + 0.40 * b, 0, 0]
    p.LeftArm = [0.22, 0, -0.34 - 0.12 * twist]
    p.RightArm = [0.22, 0, 0.34 + 0.04 * twist]
    p.LeftForearm = p.RightForearm = [-0.72, 0, 0]
    p.stretch = 0
  } else if (name === 'kick' || name === 'pass') {
    // Kick strikes at 0.25 s, pass at 0.19 s, matching BallControlSystem. Both plant the support foot,
    // coil back, snap through the ball and follow through before settling into the ready pose.
    const s = t * duration, kick = name === 'kick', amount = kick ? 1 : 0.58
    const { wind, contact, follow } = STRIKE_TIMING[name]
    const settle = duration * 0.72
    const at = (start: number, windValue: number, hit: number, through: number, end = start) =>
      keys(s, [[0, start], [wind, windValue], [contact, hit], [follow, through], [settle, (through + end) / 2], [duration, end]])
    // Support leg stays planted while the knee loads and releases; the kicking foot is aimed with IK.
    const supportZ = kick ? 0.22 : 0.20, supportDrop = kick ? at(0.8, 0.75, 0.755, 0.8) : at(0.79, 0.755, 0.76, 0.8)
    const kickZ = kick ? at(-0.03, -0.48, 0.47, 0.34) : at(-0.03, -0.34, 0.43, 0.4)
    const kickDrop = kick ? at(0.79, 0.56, 0.64, 0.4) : at(0.785, 0.58, 0.69, 0.55)
    const [lt, lk] = leg(supportZ, supportDrop), [rt, rk] = leg(kickZ, kickDrop)
    p.LeftThigh = [lt, 0, 0]
    p.LeftShin = [lk, 0, 0]
    p.RightThigh = [rt, 0, 0]
    p.RightShin = [rk, 0, 0]
    const lean = kick ? at(0.07, 0.22, 0.05, -0.12, 0.07) : at(0.07, 0.16, 0.05, -0.04, 0.07)
    const twist = amount * at(0, 0.5, -0.08, -0.5, 0)
    const roll = amount * at(0, 0.12, 0.1, 0.03, 0)
    p.Spine = [lean, twist, roll]
    p.Head = [at(0.04, 0.14, 0.26, 0.02, 0.04), -0.72 * twist, -0.5 * roll]
    // Arms counterbalance the kicking leg: lead arm forward in the wind-up, trail arm follows through.
    p.LeftArm = [amount * at(0, -1.05, -0.55, 0.7, 0), 0, -0.22 - amount * at(0, 0.85, 0.75, 0.45, 0)]
    p.RightArm = [amount * at(0, 0.85, 0.2, -0.95, 0), 0, 0.22 + amount * at(0, 0.55, 0.6, 0.35, 0)]
    p.LeftForearm = [-0.35 + amount * at(0, -0.7, -0.25, -0.45, 0), 0, 0]
    p.RightForearm = [-0.35 + amount * at(0, -0.75, -0.25, -0.3, 0), 0, 0]
  } else if (name === 'tackle') {
    // Drop fast, slide low with one leg out and the other tucked, then scramble up.
    const down = keys(t, [[0, 0], [0.18, 1], [0.74, 1], [1, 0]])
    p.Hips = [-1.05 * down, 0, 0.3 * down]
    p.Spine = [0.45 * down, -0.25 * down, 0]
    p.Head = [0.4 * down, 0, -0.15 * down]
    p.LeftThigh = [-0.55 * down, 0, -0.1 * down]
    p.LeftShin = [0.05 * down, 0, 0]
    p.RightThigh = [-0.5 * down, 0, 0.45 * down]
    p.RightShin = [2 * down, 0, 0]
    p.LeftArm = [0.6 * down, 0, -0.2 - 1.3 * down]
    p.RightArm = [-0.5 * down, 0, 0.2 + 1.7 * down]
    p.LeftForearm = p.RightForearm = [-0.4 * down, 0, 0]
    p.squash = keys(t, [[0, 0], [0.08, -0.1], [0.24, 0.1], [0.45, 0], [1, 0]])
  } else if (name === 'fall') {
    const down = Math.sin(Math.min(1, t * 2) * Math.PI / 2) * (t > 0.75 ? (1 - t) / 0.25 : 1)
    p.Hips = [-down * 1.5, 0, down * 0.3]
    p.LeftThigh = [-down * 0.9, 0, -down * 0.2]
    p.RightThigh = [-down * 0.3, 0, down * 0.2]
    p.RightShin = [down * 1.3, 0, 0]
    p.Head = [down * 0.45, 0, down * 0.2]
    p.LeftArm = [-down * 1.6, 0, -0.2 - down * 1]
    p.RightArm = [-down * 1.2, 0, 0.2 + down * 1.3]
    p.squash = keys(t, [[0, 0], [0.38, -0.08], [0.5, 0.14], [0.65, 0], [1, 0]])
  } else if (name === 'dejected') {
    p.Spine = [0.36 + 0.03 * double, 0, 0]
    p.Head = [0.34, 0.2 * wave, 0]
    p.LeftArm = [-0.3, 0, -0.12]
    p.RightArm = [-0.3, 0, 0.12]
    p.LeftForearm = p.RightForearm = [-0.1, 0, 0]
    p.LeftThigh = [-0.2, 0, -0.06]
    p.RightThigh = [-0.2, 0, 0.06]
    p.LeftShin = p.RightShin = [0.4, 0, 0]
    p.squash = 0.04
  } else {
    // Celebrations: how far into it, and two hops.
    const up = keys(t, [[0, 0], [0.14, 1], [0.84, 1], [1, 0.55]])
    const hop = Math.max(0, Math.sin((t - 0.08) * Math.PI * 4.4)) * (t > 0.08 && t < 0.99 ? 1 : 0)
    const land = keys(t, [[0, 0], [0.07, 0.14], [0.18, -0.1], [0.3, 0], [0.5, 0.1], [0.64, -0.08], [1, 0]])
    p.squash = land * 0.6
    p.LeftShin = p.RightShin = [Math.max(0, land) * 4, 0, 0]
    p.LeftThigh = [-Math.max(0, land) * 2, 0, -0.1 * up]
    p.RightThigh = [-Math.max(0, land) * 2, 0, 0.1 * up]
    if (name === 'celebrate') {
      // A leap, one fist to the sky and the other cocked, a knee driven up.
      p.air = 0.34 * hop
      p.RightArm = [-2.95 * up, 0, 0.2 + 0.2 * up]
      p.RightForearm = [-0.08 * up, 0, 0]
      p.LeftArm = [0.45 * up, 0, -0.2 - 0.45 * up]
      p.LeftForearm = [-2 * up, 0, 0]
      p.LeftThigh = [p.LeftThigh[0] - 1.35 * hop, 0, -0.14 * up]
      p.LeftShin = [p.LeftShin[0] + 1.9 * hop, 0, 0]
      p.RightShin = [p.RightShin[0] + 0.45 * hop, 0, 0]
      p.Spine = [-0.16 * up, -0.3 * up, -0.08 * up]
      p.Head = [-0.3 * up, 0.25 * up, 0.08 * up]
    } else if (name === 'celebrate2') {
      // Down on both knees, leaning back, fists clenched in a roar.
      const down = keys(t, [[0, 0], [0.22, 1], [0.84, 1], [1, 0.5]]), shake = Math.sin(t * Math.PI * 12) * down
      p.LeftThigh = [-0.12 * down, 0, -0.1 - 0.16 * down]
      p.RightThigh = [-0.12 * down, 0, 0.1 + 0.16 * down]
      p.LeftShin = p.RightShin = [1.75 * down, 0, 0]
      p.Spine = [-0.4 * down, 0.04 * shake, 0]
      p.Head = [-0.3 * down, 0, 0.03 * shake]
      p.LeftArm = [0.25 * down, 0, -0.2 - 0.75 * down - 0.05 * shake]
      p.RightArm = [0.25 * down, 0, 0.2 + 0.75 * down + 0.05 * shake]
      p.LeftForearm = p.RightForearm = [-1.75 * down, 0, 0]
      p.squash = 0
    } else {
      // Chest out, arms flung wide, head back.
      const sway = Math.sin(t * Math.PI * 4) * up
      p.LeftArm = [0.3 * up, 0, -0.2 - 1.3 * up]
      p.RightArm = [0.3 * up, 0, 0.2 + 1.3 * up]
      p.LeftForearm = p.RightForearm = [-0.3 * up, 0, 0]
      p.Spine = [-0.3 * up, 0.18 * sway, 0.07 * sway]
      p.Head = [-0.35 * up, -0.12 * sway, 0]
      p.LeftThigh = [p.LeftThigh[0] + 0.05 * up, 0, -0.1 - 0.24 * up]
      p.RightThigh = [p.RightThigh[0] - 0.2 * up, 0, 0.1 + 0.24 * up]
    }
  }
  return p
}

/** A bare copy of the leg and body joints, to find how low a pose reaches. */
function createGauge() {
  const joint = (parent: THREE.Object3D, x: number, y: number) => {
    const o = new THREE.Object3D()
    o.position.set(x, y, 0)
    parent.add(o)
    return o
  }
  const size = BODY.field
  const hips = joint(new THREE.Object3D(), 0, 0), spine = joint(hips, 0, size.spine), head = joint(spine, 0, size.head)
  const legs = [-1, 1].map(s => {
    const thigh = joint(hips, s * size.hip, -0.03)
    return { thigh, shin: joint(thigh, 0, -size.knee) }
  })
  const limbs: Partial<Record<Joint, THREE.Object3D>> = { Hips: hips, Spine: spine, Head: head, LeftThigh: legs[0].thigh, RightThigh: legs[1].thigh, LeftShin: legs[0].shin, RightShin: legs[1].shin }
  // Points that can touch the ground, with the radius around them: soles, knees, seat, back and head.
  const touching: [THREE.Object3D, number, number, number, number][] = [
    ...legs.flatMap(({ shin }) => [[shin, -0.085, -size.sole, 0, 0], [shin, 0.17, -size.sole, 0, 0], [shin, 0, 0, 0, 0.055]] as [THREE.Object3D, number, number, number, number][]),
    [hips, 0, 0, 0, 0.11], [spine, 0, 0.22, 0, 0.14], [head, 0, HEAD_CENTER.y, 0, 0.19],
  ]
  const point = new THREE.Vector3()
  return { limbs, spine, hips, lowest: () => {
    hips.updateMatrixWorld(true)
    return Math.min(...touching.map(([joint, z, y, x, radius]) => point.set(x, y, z).applyMatrix4(joint.matrixWorld).y - radius))
  } }
}

const CLIP_DURATIONS: Record<ClipName, number> = {
  idle: LOCOMOTION_DURATION.idle,
  athleticReady: LOCOMOTION_DURATION.athleticReady,
  walk: LOCOMOTION_DURATION.walk,
  jog: LOCOMOTION_DURATION.jog,
  run: LOCOMOTION_DURATION.run,
  sprint: LOCOMOTION_DURATION.sprint,
  accelerate: LOCOMOTION_DURATION.accelerate,
  decelerate: LOCOMOTION_DURATION.decelerate,
  stop: LOCOMOTION_DURATION.stop,
  turnLeft90: LOCOMOTION_DURATION.turnLeft90,
  turnRight90: LOCOMOTION_DURATION.turnRight90,
  turn180: LOCOMOTION_DURATION.turn180,
  strafeLeft: LOCOMOTION_DURATION.strafeLeft,
  strafeRight: LOCOMOTION_DURATION.strafeRight,
  backpedal: LOCOMOTION_DURATION.backpedal,
  ...ACTION_DURATION,
  celebrate2: 1.8,
  celebrate3: 1.8,
  dejected: 2,
}

export function createPlayerClips(): Record<ClipName, THREE.AnimationClip> {
  const durations = CLIP_DURATIONS
  const gauge = createGauge()
  const euler = new THREE.Euler(), quaternion = new THREE.Quaternion()
  return Object.fromEntries(Object.entries(durations).map(([key, duration]) => {
    const name = key as ClipName
    const times = Array.from({ length: 41 }, (_, i) => i * duration / 40)
    const rotations = joints.map((): number[] => [])
    const heights: number[] = [], hipScales: number[] = [], spineScales: number[] = []
    const airs: number[] = []
    times.forEach((_, i) => {
      const p = pose(name, i / 40, duration)
      const wide = (y: number) => [1 / Math.sqrt(y), y, 1 / Math.sqrt(y)]
      const hips = wide(1 - (p.squash ?? 0)), spine = wide(1 + (p.stretch ?? 0))
      gauge.hips.scale.fromArray(hips)
      gauge.spine.scale.fromArray(spine)
      joints.forEach((joint, j) => {
        quaternion.setFromEuler(euler.set(...(p[joint] ?? [0, 0, 0])))
        quaternion.toArray(rotations[j], i * 4)
        gauge.limbs[joint]?.quaternion.copy(quaternion)
      })
      // The lowest part of the pose rests on the ground, so the feet never sink or float.
      heights.push((p.air ?? 0) - gauge.lowest())
      airs.push(p.air ?? 0)
      hipScales.push(...hips)
      spineScales.push(...spine)
    })
    // During a run/sprint flight phase both feet are lifted, so grounding the lowest sole would
    // pull the whole body down instead of letting it fly. Interpolate the stance hip height across
    // the flight window and add only the real airborne rise; this removes the 10+ cm body bounce/pop.
    const gait = GAITS[name as CycleLocomotionClip]
    if (gait && gait.flight > 0) {
      const wrap = (value: number) => value - Math.floor(value)
      const stance = (t: number) => wrap(t) <= gait.duty + 1e-9 || wrap(t + 0.5) <= gait.duty + 1e-9
      const stanceIndices: number[] = []
      times.forEach((_, i) => { if (stance(i / 40)) stanceIndices.push(i) })
      times.forEach((_, i) => {
        if (stance(i / 40)) return
        let prev = stanceIndices[0], next = stanceIndices[stanceIndices.length - 1]
        for (const index of stanceIndices) {
          if (index <= i) prev = index
          if (index > i) { next = index; break }
        }
        const span = next - prev
        const k = span > 0 ? (i - prev) / span : 0
        heights[i] = THREE.MathUtils.lerp(heights[prev], heights[next], k) + airs[i]
      })
    }
    return [name, new THREE.AnimationClip(name, duration, [
      ...joints.map((joint, j) => new THREE.QuaternionKeyframeTrack(`${joint}.quaternion`, times, rotations[j])),
      new THREE.NumberKeyframeTrack('Hips.position[y]', times, heights),
      new THREE.VectorKeyframeTrack('Hips.scale', times, hipScales),
      new THREE.VectorKeyframeTrack('Spine.scale', times, spineScales),
    ])]
  })) as Record<ClipName, THREE.AnimationClip>
}

/** True for looping locomotion cycles; one-shot clips are clamped by the state machine. */
export const LOOPING_CLIPS: ReadonlySet<ClipName> = new Set<ClipName>([
  'idle', 'athleticReady', 'walk', 'jog', 'run', 'sprint', 'accelerate', 'decelerate',
  'strafeLeft', 'strafeRight', 'backpedal', 'dejected',
])

function actionEvents(name: ClipName, duration: number): AnimationEvent[] {
  const recover: AnimationEvent = { kind: 'RecoveryEnd', time: Number(duration.toFixed(4)) }
  if (name === 'kick' || name === 'pass') {
    const timing = STRIKE_TIMING[name]
    const events: AnimationEvent[] = [
      { kind: 'FootPlant', time: 0, foot: 'left', note: 'support foot locks' },
      { kind: 'FootLift', time: Number(timing.wind.toFixed(4)), foot: 'right' },
      { kind: 'BallContact', time: timing.contact, foot: 'right', note: `${name} contact frame` },
      { kind: 'FollowThrough', time: Number(timing.follow.toFixed(4)), foot: 'right' },
      recover,
    ]
    return events
  }
  if (name === 'tackle') return [{ kind: 'FootLift', time: 0.12, foot: 'right' }, recover]
  if (name === 'fall') return [{ kind: 'FootPlant', time: 0.35, foot: 'left' }, recover]
  if (name === 'celebrate' || name === 'celebrate2' || name === 'celebrate3') return [recover]
  if (name.startsWith('turn') || name === 'stop') {
    const events: AnimationEvent[] = [
      { kind: 'FootPlant', time: 0, foot: 'left' },
      { kind: 'FootLift', time: 0.12, foot: 'right' },
      { kind: 'FootPlant', time: Number((duration * 0.55).toFixed(4)), foot: 'right' },
      recover,
    ]
    return events
  }
  return [recover]
}

function buildEventConfig(): Record<ClipName, ClipEvents> {
  const table = {} as Record<ClipName, ClipEvents>
  for (const name of Object.keys(CLIP_DURATIONS) as ClipName[]) {
    const duration = CLIP_DURATIONS[name]
    const loop = LOOPING_CLIPS.has(name)
    const gait = GAITS[name as CycleLocomotionClip]
    let events: AnimationEvent[]
    if (gait) events = gaitMarkers(name as CycleLocomotionClip)
    else if (name === 'idle' || name === 'athleticReady') events = [
      { kind: 'FootPlant', time: 0, foot: 'left' },
      { kind: 'FootPlant', time: 0, foot: 'right' },
    ]
    else events = actionEvents(name, duration)
    // Every clip closes its lifecycle with RecoveryEnd so state code has one uniform completion marker.
    if (!events.some(event => event.kind === 'RecoveryEnd')) events = [...events, { kind: 'RecoveryEnd', time: duration }]
    table[name] = { duration, loop, events }
  }
  return table
}

/** Configurable animation event table used by gameplay/debug tooling. */
export const CLIP_EVENTS: Readonly<Record<ClipName, ClipEvents>> = buildEventConfig()

/** Convenience typed lookup for animation markers. */
export function clipEvents(name: ClipName): ClipEvents {
  return CLIP_EVENTS[name]
}

/** All Phase 1 cyclic clip names (single source for tests/debug). */
export { CYCLE_LOCOMOTION, ONE_SHOT_LOCOMOTION }
export type { AnimationMarker, ClipEvents }
