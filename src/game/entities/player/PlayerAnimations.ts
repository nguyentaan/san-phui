import * as THREE from 'three'
import { BODY, HEAD_CENTER } from './PlayerRig'
import { STRIKE_CONTACT } from '../../core/GameConfig'
import type { PlayerAnimation } from '../../../shared/types/animation'

export const ACTION_DURATION = { kick: 0.65, pass: 0.5, tackle: 0.85, fall: 1.3, celebrate: 1.8 } as const
/** Foot contact times shared with BallControlSystem (GameConfig): kick 0.25 s, pass 0.19 s. */
export const CONTACT_TIME = STRIKE_CONTACT
/** Authored wind-up peak, contact and follow-through times (seconds) for the kick and pass clips. */
export const STRIKE_TIMING = {
  kick: { wind: 0.14, contact: STRIKE_CONTACT.kick, follow: STRIKE_CONTACT.kick + 0.11 },
  pass: { wind: 0.1, contact: STRIKE_CONTACT.pass, follow: STRIKE_CONTACT.pass + 0.08 },
} as const
/**
 * Animation-only stride tuning. Reference speeds are visual cadence targets (metres per second) where each
 * clip plays at its authored speed; the legs are procedural chibi proportions, so this is not physical stance
 * locking. Clamping keeps cadence readable and finite.
 */
export const STRIDE_SYNC = {
  reference: { walk: 1.8, run: 4.8, sprint: 7.0 },
  min: 0.55,
  max: 1.6,
  damp: 14,
  leanFullSpeed: 7,
  leanFadeIn: 0.12,
  leanFadeOut: 0.14,
} as const
export type StrideClip = 'walk' | 'run' | 'sprint'

/** `AnimationAction.timeScale` that aligns a stride clip's cadence with ground speed. */
export function strideTimeScale(clip: StrideClip, speed: number): number {
  const ratio = Number.isFinite(speed) ? Math.max(0, speed) / STRIDE_SYNC.reference[clip] : 0
  return THREE.MathUtils.clamp(ratio, STRIDE_SYNC.min, STRIDE_SYNC.max)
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

/** `t` runs from 0 to 1 over the clip. */
function pose(name: ClipName, t: number, duration: number): Pose {
  const wave = Math.sin(t * Math.PI * 2), double = Math.cos(t * Math.PI * 4)
  const p: Pose = { LeftArm: [0, 0, -0.2], RightArm: [0, 0, 0.2] }
  if (name === 'idle') {
    // A confident ready stance: feet apart, knees loose, chin down, fists held off the hips.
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
  } else if (name === 'walk' || name === 'run' || name === 'sprint') {
    // A real gait cycle: each foot has a planted stance moving smoothly back, then a lifted swing forward.
    // Knees bend through IK so the feet clear the turf without ever sinking, and the pelvis/torso shift weight over the stance leg.
    const c = name === 'walk'
      ? { duty: 0.56, stride: 0.15, drop: 0.82, flex: 0.018, lift: 0.14, flight: 0, arm: 0.52, elbow: 0.55, lean: 0.07, hipTwist: 0.05, shoulderTwist: 0.12, pelvisRoll: 0.028, spineRoll: 0.07, out: 0.05 }
      : name === 'run'
        ? { duty: 0.42, stride: 0.25, drop: 0.79, flex: 0.038, lift: 0.29, flight: 0.06, arm: 0.95, elbow: 1.2, lean: 0.22, hipTwist: 0.075, shoulderTwist: 0.21, pelvisRoll: 0.045, spineRoll: 0.11, out: 0.08 }
        : { duty: 0.34, stride: 0.30, drop: 0.78, flex: 0.05, lift: 0.39, flight: 0.11, arm: 1.28, elbow: 1.55, lean: 0.40, hipTwist: 0.095, shoulderTwist: 0.29, pelvisRoll: 0.055, spineRoll: 0.14, out: 0.10 }
    const step = (phase: number) => {
      const u = phase - Math.floor(phase)
      if (u < c.duty) {
        // Stance: linear backward travel keeps the planted foot from sliding forward; the knee loads at mid-stance.
        const k = u / c.duty
        return { z: c.stride * (1 - 2 * k), drop: c.drop - c.flex * Math.sin(Math.PI * k) }
      }
      // Swing: the foot lifts quickly off the toe, tucks under the hip and reaches forward for the next strike.
      const v = (u - c.duty) / (1 - c.duty)
      const reach = v * v * (3 - 2 * v), lift = Math.pow(Math.sin(Math.PI * v), 0.85)
      return { z: c.stride * (2 * reach - 1), drop: c.drop - c.lift * lift }
    }
    const l = step(t), r = step(t + 0.5)
    const [lt, lk] = leg(l.z, l.drop), [rt, rk] = leg(r.z, r.drop)
    p.LeftThigh = [lt, 0, 0]
    p.RightThigh = [rt, 0, 0]
    p.LeftShin = [lk, 0, 0]
    p.RightShin = [rk, 0, 0]
    // Flight windows between toe-off and the opposite strike, only for run and sprint.
    const window = 0.5 - c.duty
    let air = 0
    if (window > 0) {
      const w = ((t % 0.5) - c.duty) / window
      if (w > 0 && w < 1) air = c.flight * Math.sin(Math.PI * w)
    }
    p.air = air
    const c1 = Math.cos(t * Math.PI * 2), s1 = Math.sin(t * Math.PI * 2)
    // Hips lead the stride (left leg forward at t = 0), shoulders counter-rotate, torso leans over the stance leg.
    p.Hips = [0, c.hipTwist * c1, -c.pelvisRoll * s1]
    p.Spine = [c.lean, -(c.hipTwist + c.shoulderTwist) * c1, c.spineRoll * s1]
    p.Head = [-c.lean * 0.62, c.shoulderTwist * 0.85 * c1, -c.spineRoll * 0.5 * s1]
    // Opposite arm swings forward with the leading leg; elbows pump with the shoulder line.
    p.LeftArm = [c.arm * c1, 0, -0.2 - c.out]
    p.RightArm = [-c.arm * c1, 0, 0.2 + c.out]
    p.LeftForearm = [-(c.elbow + 0.28 * c1), 0, 0]
    p.RightForearm = [-(c.elbow - 0.28 * c1), 0, 0]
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

export function createPlayerClips(): Record<ClipName, THREE.AnimationClip> {
  const durations: Record<ClipName, number> = { idle: 2.4, walk: 0.85, run: 0.58, sprint: 0.42, ...ACTION_DURATION, celebrate2: 1.8, celebrate3: 1.8, dejected: 2 }
  const gauge = createGauge()
  const euler = new THREE.Euler(), quaternion = new THREE.Quaternion()
  return Object.fromEntries(Object.entries(durations).map(([key, duration]) => {
    const name = key as ClipName
    const times = Array.from({ length: 41 }, (_, i) => i * duration / 40)
    const rotations = joints.map((): number[] => [])
    const heights: number[] = [], hipScales: number[] = [], spineScales: number[] = []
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
      hipScales.push(...hips)
      spineScales.push(...spine)
    })
    return [name, new THREE.AnimationClip(name, duration, [
      ...joints.map((joint, j) => new THREE.QuaternionKeyframeTrack(`${joint}.quaternion`, times, rotations[j])),
      new THREE.NumberKeyframeTrack('Hips.position[y]', times, heights),
      new THREE.VectorKeyframeTrack('Hips.scale', times, hipScales),
      new THREE.VectorKeyframeTrack('Spine.scale', times, spineScales),
    ])]
  })) as Record<ClipName, THREE.AnimationClip>
}
