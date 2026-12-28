import * as THREE from 'three'
import type { PlayerAnimation } from '../../../shared/types/animation'

export const ACTION_DURATION = { kick: 0.65, pass: 0.5, tackle: 0.85, fall: 1.3, celebrate: 1.8 } as const
const joints = ['Hips', 'Spine', 'Head', 'LeftArm', 'RightArm', 'LeftForearm', 'RightForearm', 'LeftThigh', 'RightThigh', 'LeftShin', 'RightShin'] as const
type Joint = typeof joints[number]
type Pose = Partial<Record<Joint, [number, number, number]>>

/** Local joint rotations, not whole-model translation. Compatible with AnimationMixer. */
function pose(name: PlayerAnimation, t: number): Pose {
  const wave = Math.sin(t * Math.PI * 2)
  const pulse = Math.sin(t * Math.PI)
  const p: Pose = { LeftArm: [0, 0, -0.15], RightArm: [0, 0, 0.15] }
  if (name === 'idle') {
    p.Spine = [0.025 * wave, 0, 0]
    p.Head = [0, 0.06 * wave, 0]
    p.LeftForearm = [-0.12, 0, 0]
    p.RightForearm = [-0.12, 0, 0]
  } else if (name === 'walk' || name === 'run' || name === 'sprint') {
    const a = name === 'walk' ? 0.35 : name === 'run' ? 0.65 : 0.95
    p.Spine = [name === 'sprint' ? 0.23 : 0.08, 0.05 * wave, 0]
    p.LeftThigh = [a * wave, 0, 0]
    p.RightThigh = [-a * wave, 0, 0]
    p.LeftShin = [Math.max(0, -Math.sin(t * Math.PI * 2 + 0.65)) * a * 1.5, 0, 0]
    p.RightShin = [Math.max(0, Math.sin(t * Math.PI * 2 + 0.65)) * a * 1.5, 0, 0]
    p.LeftArm = [-a * wave, 0, -0.12]
    p.RightArm = [a * wave, 0, 0.12]
    p.LeftForearm = [-0.5 - a * 0.4, 0, 0]
    p.RightForearm = [-0.5 - a * 0.4, 0, 0]
  } else if (name === 'kick' || name === 'pass') {
    const windup = Math.max(0, 1 - Math.abs(t - 0.25) / 0.25)
    const strike = Math.max(0, Math.min((t - 0.25) * 4, (1 - t) * 2))
    p.RightThigh = [windup * 0.7 - strike * (name === 'kick' ? 1.35 : 0.8), name === 'pass' ? -pulse * 0.5 : 0, 0]
    p.RightShin = [windup + strike * 0.15, 0, 0]
    p.LeftThigh = [-pulse * 0.18, 0, -pulse * 0.14]
    p.LeftShin = [pulse * 0.32, 0, 0]
    p.Spine = [pulse * 0.12, -pulse * 0.22, -pulse * 0.13]
    p.LeftArm = [-pulse * 0.35, 0, -pulse * 0.65]
    p.RightArm = [pulse * 0.45, 0, pulse * 0.45]
  } else if (name === 'tackle') {
    p.Hips = [-pulse * 0.6, 0, pulse * 0.25]
    p.LeftThigh = [-pulse * 1.4, 0, 0]
    p.RightThigh = [-pulse * 0.8, 0, 0]
    p.RightShin = [pulse * 1.7, 0, 0]
    p.LeftArm = [0, 0, -pulse * 1.1]
    p.RightArm = [0, 0, pulse * 1.1]
  } else if (name === 'fall') {
    const down = Math.sin(Math.min(1, t * 2) * Math.PI / 2) * (t > 0.75 ? (1 - t) / 0.25 : 1)
    p.Hips = [-down * 1.5, 0, down * 0.3]
    p.LeftThigh = [-down * 0.4, 0, 0]
    p.RightShin = [down * 0.9, 0, 0]
    p.LeftArm = [-down * 0.8, 0, -down * 0.8]
    p.RightArm = [-down * 0.8, 0, down * 0.8]
  } else {
    p.LeftArm = [-pulse * 0.4, 0, -pulse * 2.7]
    p.RightArm = [-pulse * 0.4, 0, pulse * 2.7]
    p.LeftForearm = [-pulse * 0.8, 0, 0]
    p.RightForearm = [-pulse * 0.8, 0, 0]
    p.Spine = [0, wave * 0.18, 0]
    p.Head = [-pulse * 0.2, 0, 0]
  }
  return p
}

export function createPlayerClips(): Record<PlayerAnimation, THREE.AnimationClip> {
  const durations: Record<PlayerAnimation, number> = { idle: 2.4, walk: 1, run: 0.65, sprint: 0.45, ...ACTION_DURATION }
  return Object.fromEntries(Object.entries(durations).map(([key, duration]) => {
    const name = key as PlayerAnimation
    const tracks: THREE.KeyframeTrack[] = []
    const times = Array.from({ length: 25 }, (_, i) => i * duration / 24)
    for (const joint of joints) {
      const values = times.flatMap((_, i) => {
        const e = pose(name, i / 24)[joint] ?? [0, 0, 0]
        return new THREE.Quaternion().setFromEuler(new THREE.Euler(...e)).toArray()
      })
      tracks.push(new THREE.QuaternionKeyframeTrack(`${joint}.quaternion`, times, values))
    }
    // Hips lowering is secondary motion; limbs still articulate independently.
    tracks.push(new THREE.NumberKeyframeTrack('Hips.position[y]', times, times.map((_, i) => {
      const t = i / 24
      if (name === 'run' || name === 'sprint' || name === 'walk') {
        const rise = name === 'walk' ? 0.017 : name === 'run' ? 0.04 : 0.065
        return 0.63 + rise * (1 - Math.cos(t * Math.PI * 4))
      }
      return 0.63 - (name === 'tackle' ? 0.35 * Math.sin(t * Math.PI) : name === 'fall' ? 0.43 * Math.sin(t * Math.PI) : 0)
    })))
    return [name, new THREE.AnimationClip(name, duration, tracks)]
  })) as Record<PlayerAnimation, THREE.AnimationClip>
}
