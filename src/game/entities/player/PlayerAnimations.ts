import * as THREE from 'three'
import { BODY, HEAD_CENTER } from './PlayerRig'
import type { PlayerAnimation } from '../../../shared/types/animation'

export const ACTION_DURATION = { kick: 0.65, pass: 0.5, tackle: 0.85, fall: 1.3, celebrate: 1.8 } as const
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
    const [a, lean, bounce, flight, elbow] = name === 'walk' ? [0.45, 0.08, 0.02, 0, 0.55] : name === 'run' ? [0.85, 0.28, 0.05, 0.06, 1.4] : [1.12, 0.62, 0.05, 0.1, 1.75]
    // Feet strike at 0 and half way, fly in between.
    p.air = flight * (1 - double) / 2
    p.squash = bounce * double
    p.Spine = [lean, 0.16 * wave, 0.05 * wave]
    p.Head = [-lean * 0.7, -0.12 * wave, 0]
    // The knee drives higher in front than the leg trails behind.
    const leg = (swing: number) => swing * (swing < 0 ? 1.2 : 0.9) - lean * 0.45
    p.LeftThigh = [leg(a * wave), 0, 0]
    p.RightThigh = [leg(-a * wave), 0, 0]
    p.LeftShin = [Math.max(0, -Math.sin(t * Math.PI * 2 + 0.65)) * a * 1.7 + 0.12, 0, 0]
    p.RightShin = [Math.max(0, Math.sin(t * Math.PI * 2 + 0.65)) * a * 1.7 + 0.12, 0, 0]
    p.LeftArm = [-a * 1.1 * wave, 0, -0.2 - a * 0.12]
    p.RightArm = [a * 1.1 * wave, 0, 0.2 + a * 0.12]
    p.LeftForearm = [-elbow + 0.35 * wave, 0, 0]
    p.RightForearm = [-elbow - 0.35 * wave, 0, 0]
  } else if (name === 'kick' || name === 'pass') {
    // Wind up, snap through the ball at 0.25 s, follow through, recover.
    const s = t * duration, size = name === 'kick' ? 1 : 0.6
    const curve = (wind: number, hit: number, follow: number) => size * keys(s, [[0, 0], [0.14, wind], [0.25, hit], [0.34, follow], [duration, 0]])
    p.RightThigh = [curve(1.5, -0.65, -2.1), name === 'pass' ? curve(-0.4, -1.1, -1.2) : 0, 0]
    p.RightShin = [curve(2.3, 0.2, 0.05), 0, 0]
    p.LeftThigh = [curve(-0.35, -0.25, 0.1), 0, curve(-0.15, -0.2, -0.1)]
    p.LeftShin = [curve(0.55, 0.45, 0.2), 0, 0]
    p.Spine = [curve(0.32, 0.08, -0.4), curve(0.75, -0.1, -0.75), curve(0.05, -0.25, -0.18)]
    p.Head = [curve(0.1, 0.3, 0.1), curve(-0.4, 0.05, 0.4), 0]
    p.LeftArm = [curve(-1.2, -0.6, 0.6), 0, -0.2 + curve(-1.4, -1.3, -0.9)]
    p.RightArm = [curve(0.95, 0.25, -1), 0, 0.2 + curve(0.7, 1.1, 1.1)]
    p.LeftForearm = p.RightForearm = [curve(-0.5, -0.4, -0.3), 0, 0]
    p.squash = curve(0.1, -0.04, -0.09)
    p.air = Math.max(0, curve(-0.05, 0, 0.06))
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
