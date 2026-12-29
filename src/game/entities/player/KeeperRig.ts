import type { KeeperMotion } from '../../systems/KeeperMotion'
import { Quaternion, Vector3 } from 'three'
import { buildPlayer } from './PlayerRig'
import { createFace } from './Face'
import { PLAYER_ASSET_CONFIG } from '../../core/AssetConfig'

const scale = PLAYER_ASSET_CONFIG.scale
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function createKeeper() {
  const root = buildPlayer('goalkeeper', 1)
  root.scale.setScalar(scale)
  const joint = (name: string) => root.getObjectByName(name)!
  const hips = joint('Hips')
  hips.position.y = 0
  const spine = joint('Spine')
  const head = joint('Head')
  const sides = ['Left', 'Right'].map((side, i) => ({
    sign: i ? 1 : -1, arm: joint(side + 'Arm'), elbow: joint(side + 'Forearm'),
    thigh: joint(side + 'Thigh'), knee: joint(side + 'Shin'), hand: new Vector3(),
  }))
  const center = new Vector3()
  const bodyQuaternion = new Quaternion()
  const proxies = sides.flatMap(side => [
    { part: 'glove', radius: 0.125, at: side.hand, joint: side.elbow, y: -0.205, z: 0.015 },
    { part: 'forearm', radius: 0.068, at: new Vector3(), joint: side.elbow, y: -0.07, z: 0 },
    { part: 'leg', radius: 0.095, at: new Vector3(), joint: side.thigh, y: -0.15, z: 0 },
    { part: 'leg', radius: 0.085, at: new Vector3(), joint: side.knee, y: -0.09, z: 0 },
    { part: 'foot', radius: 0.108, at: new Vector3(), joint: side.knee, y: -0.275, z: 0.075 },
  ])
  proxies.push({ part: 'chest', radius: 0.225, at: new Vector3(), joint: spine, y: 0.17, z: 0.025 })
  /** Rest the lowest body part on the ground without moving the pelvis above its saved height. */
  function pose(m: KeeperMotion, x: number) {
    const goal = Math.sign(x)
    root.position.set(x - goal * (m.advance ?? 0), (m.y ?? 0.58) * scale, goal * (m.z ?? 0))
    root.rotation.set(0, -goal * Math.PI / 2 + (m.yaw ?? 0), 0, 'XYZ')

    hips.position.set(0, 0, 0)
    hips.rotation.set(0, 0, 0)
    spine.rotation.set(0, 0, 0)
    head.rotation.set(0, 0, 0)
    for (const s of sides) {
      s.arm.rotation.set(0, 0, 0)
      s.elbow.rotation.set(0, 0, 0)
      s.thigh.rotation.set(0, 0, 0)
      s.knee.rotation.set(0, 0, 0)
    }

    const state = m.state
    const action = m.selectedAction ?? m.lastSaveAction
    const reach = m.reach ?? 0
    const roll = m.roll ?? 0
    const high = m.high ?? 0
    const aim = m.aim ?? 0
    const carry = m.carry ?? 0
    const scoop = m.scoop ?? 0
    const follow = m.follow ?? 0
    const stride = m.stride ?? 0
    const forward = Math.tanh((m.forward ?? 0) * 0.65)
    const yaw = m.yaw ?? 0
    const ready = m.ready ?? 0
    const progress = m.animationProgress ?? 0
    const prep = m.prepBlend ?? (state === 'PREPARE_SAVE' ? progress : 0)
    const recovery = state === 'RECOVERY' ? progress : 0
    const wind = m.windup ?? 0
    const kick = m.delivery === 'punt' || m.delivery === 'ground'
    const under = m.delivery === 'roll' || m.delivery === 'underarm'
    const dive = action === 'diveLowLeft' || action === 'diveLowRight' || action === 'diveHighLeft' || action === 'diveHighRight'
    const lowCatch = action === 'lowCatch'
    const jumpCatch = action === 'jumpCatch'
    const spread = action === 'spreadBlock'
    const parry = action === 'parry'
    const catchStand = action === 'standingCatch'
    const lead = aim < 0 ? -1 : 1

    // Ready stance and shuffle base: bent knees, weight forward, gloves out.
    hips.rotation.z = -roll
    const lean = Math.max(0, forward) * 0.1
    spine.rotation.x = 0.11 + 0.10 * ready + 0.17 * prep + lean
    spine.rotation.y = -yaw * 0.12
    spine.rotation.z = -roll * 0.26
    head.rotation.x = -0.05 - 0.10 * ready - 0.08 * prep + high * 0.15
    head.rotation.y = yaw * 0.25
    head.rotation.z = roll * 0.55

    const crouch = 0.12 + 0.30 * ready + 0.38 * prep + 0.55 * scoop
    for (const s of sides) {
      const sign = s.sign
      const step = sign * stride
      s.thigh.rotation.x = -crouch * 0.72 + step * (0.25 + 0.25 * ready) + sign * forward * stride * 0.46
      s.thigh.rotation.z = sign * (0.10 + 0.08 * ready + 0.08 * prep)
      s.knee.rotation.x = 0.22 + crouch * 1.18 + Math.max(0, step) * (0.28 + 0.5 * Math.max(0, forward)) - Math.max(0, -step) * 0.08
      s.arm.rotation.x = -0.34 - 0.34 * ready - 0.18 * prep + 0.10 * high - sign * forward * stride * 0.32
      s.arm.rotation.z = sign * (0.34 + 0.22 * ready + 0.18 * prep + 0.04 * Math.sin(progress * Math.PI * 2))
      s.elbow.rotation.x = -0.44 - 0.34 * ready - 0.20 * prep
    }

    // Running stride and backpedal use a longer arm swing.
    if (Math.abs(forward) > 0.02) {
      for (const s of sides) {
        const sign = s.sign
        s.arm.rotation.x -= sign * forward * stride * 0.42
        s.thigh.rotation.x -= sign * forward * stride * 0.18
      }
    }

    // Closing down a dribble or reaching low for a gather.
    if (scoop > 0.001) {
      const w = Math.min(1, scoop)
      spine.rotation.x = lerp(spine.rotation.x, 0.94, w)
      spine.rotation.z = lerp(spine.rotation.z, 0, w)
      head.rotation.x = lerp(head.rotation.x, -0.28, w)
      for (const s of sides) {
        const sign = s.sign
        s.arm.rotation.x = lerp(s.arm.rotation.x, -0.96, w * 0.92)
        s.arm.rotation.z = lerp(s.arm.rotation.z, sign * 0.22, w * 0.85)
        s.elbow.rotation.x = lerp(s.elbow.rotation.x, -0.34, w * 0.85)
        s.thigh.rotation.x = lerp(s.thigh.rotation.x, -0.78, w * 0.72)
        s.thigh.rotation.z = lerp(s.thigh.rotation.z, sign * 0.24, w * 0.7)
        s.knee.rotation.x = lerp(s.knee.rotation.x, 1.32, w * 0.75)
      }
    }

    const w = reach
    if (dive && w > 0) {
      // The whole body tilts through the pelvis and spine; the root stays upright.
      // Both arms reach overhead along the tilted torso toward the ball side.
      spine.rotation.x = lerp(spine.rotation.x, -0.10 + 0.22 * (1 - high), w)
      spine.rotation.z = -roll * 0.26 - roll * 0.28 * w
      head.rotation.z = roll * (0.55 + 0.28 * w)
      head.rotation.x = lerp(head.rotation.x, -0.15 - 0.10 * high, w)
      for (const s of sides) {
        const sign = s.sign
        const isLead = sign === lead
        s.arm.rotation.x = lerp(s.arm.rotation.x, isLead ? -2.86 : -2.72, w)
        s.arm.rotation.y = 0
        s.arm.rotation.z = lerp(s.arm.rotation.z, sign * (0.16 + 0.10 * (isLead ? 1 : 0)), w)
        s.elbow.rotation.x = lerp(s.elbow.rotation.x, isLead ? -0.10 : -0.18, w)
        s.thigh.rotation.x = lerp(s.thigh.rotation.x, isLead ? -0.18 : 0.08, w)
        s.thigh.rotation.z = lerp(s.thigh.rotation.z, -aim * (0.55 + 0.25 * (1 - high)) + sign * 0.05, w)
        s.knee.rotation.x = lerp(s.knee.rotation.x, isLead ? 0.26 : 0.44, w)
      }
    } else if (catchStand && w > 0) {
      spine.rotation.x = lerp(spine.rotation.x, 0.16 + 0.10 * high, w)
      head.rotation.x = lerp(head.rotation.x, -0.10 - 0.08 * high, w)
      for (const s of sides) {
        const sign = s.sign
        s.arm.rotation.x = lerp(s.arm.rotation.x, -(1.78 + 0.60 * high), w)
        s.arm.rotation.z = lerp(s.arm.rotation.z, -sign * (0.42 - 0.12 * high), w)
        s.elbow.rotation.x = lerp(s.elbow.rotation.x, -0.42, w)
        s.thigh.rotation.x = lerp(s.thigh.rotation.x, -0.30, w)
        s.knee.rotation.x = lerp(s.knee.rotation.x, 0.58, w)
      }
    } else if (lowCatch && w > 0) {
      spine.rotation.x = lerp(spine.rotation.x, 1.15, w)
      head.rotation.x = lerp(head.rotation.x, -0.44, w)
      for (const s of sides) {
        const sign = s.sign
        s.arm.rotation.x = lerp(s.arm.rotation.x, -1.35, w)
        s.arm.rotation.z = lerp(s.arm.rotation.z, -sign * 0.18, w)
        s.elbow.rotation.x = lerp(s.elbow.rotation.x, -0.10, w)
        s.thigh.rotation.x = lerp(s.thigh.rotation.x, -0.78, w)
        s.thigh.rotation.z = lerp(s.thigh.rotation.z, sign * 0.25, w)
        s.knee.rotation.x = lerp(s.knee.rotation.x, 1.32, w)
      }
    } else if (jumpCatch && w > 0) {
      spine.rotation.x = lerp(spine.rotation.x, -0.14, w)
      head.rotation.x = lerp(head.rotation.x, -0.20, w)
      for (const s of sides) {
        const sign = s.sign
        s.arm.rotation.x = lerp(s.arm.rotation.x, -2.82, w)
        s.arm.rotation.z = lerp(s.arm.rotation.z, -sign * 0.16, w)
        s.elbow.rotation.x = lerp(s.elbow.rotation.x, -0.12, w)
        s.thigh.rotation.x = lerp(s.thigh.rotation.x, -0.34, w)
        s.knee.rotation.x = lerp(s.knee.rotation.x, 0.62, w)
      }
    } else if (spread && w > 0) {
      spine.rotation.x = lerp(spine.rotation.x, 0.30, w)
      head.rotation.x = lerp(head.rotation.x, 0.02, w)
      for (const s of sides) {
        const sign = s.sign
        s.arm.rotation.x = lerp(s.arm.rotation.x, -0.48, w)
        s.arm.rotation.z = lerp(s.arm.rotation.z, sign * 1.24, w)
        s.elbow.rotation.x = lerp(s.elbow.rotation.x, -0.24, w)
        s.thigh.rotation.x = lerp(s.thigh.rotation.x, -0.55, w)
        s.thigh.rotation.z = lerp(s.thigh.rotation.z, sign * 0.55, w)
        s.knee.rotation.x = lerp(s.knee.rotation.x, 1.00, w)
      }
    } else if (parry && w > 0) {
      const low = 1 - high
      spine.rotation.x = lerp(spine.rotation.x, 0.18 + 0.32 * low, w)
      head.rotation.x = lerp(head.rotation.x, -0.08 - 0.18 * low, w)
      for (const s of sides) {
        const sign = s.sign
        if (sign === lead) {
          s.arm.rotation.x = lerp(s.arm.rotation.x, -(0.95 + 1.72 * high), w)
          s.arm.rotation.z = lerp(s.arm.rotation.z, -sign * (0.62 - 0.16 * high), w)
          s.elbow.rotation.x = lerp(s.elbow.rotation.x, -0.10, w)
        } else {
          s.arm.rotation.x = lerp(s.arm.rotation.x, -1.00 - 0.4 * low, w)
          s.arm.rotation.z = lerp(s.arm.rotation.z, -sign * 0.18, w)
          s.elbow.rotation.x = lerp(s.elbow.rotation.x, -0.72, w)
        }
        s.thigh.rotation.x = lerp(s.thigh.rotation.x, -0.72 * low - 0.28, w)
        s.knee.rotation.x = lerp(s.knee.rotation.x, 1.20 * low + 0.45, w)
      }
    }

    // Loose-ball carry and distribution.
    const gather = carry > 0 ? Math.min(1, carry) : 0
    if (gather > 0.001) {
      spine.rotation.x = lerp(spine.rotation.x, 0.14, gather)
      head.rotation.x = lerp(head.rotation.x, 0.02, gather)
      for (const s of sides) {
        const sign = s.sign
        s.arm.rotation.x = lerp(s.arm.rotation.x, -1.16, gather)
        s.arm.rotation.z = lerp(s.arm.rotation.z, -sign * 0.06, gather)
        s.elbow.rotation.x = lerp(s.elbow.rotation.x, -1.02, gather)
      }
    }
    // A tuck during recovery brings the knees under the body and pushes back up.
    if (recovery > 0) {
      const tuck = Math.sin(Math.PI * Math.min(1, recovery))
      spine.rotation.x += 0.34 * tuck
      for (const s of sides) {
        const sign = s.sign
        s.thigh.rotation.x -= 0.42 * tuck
        s.thigh.rotation.z += sign * 0.12 * tuck
        s.knee.rotation.x += 0.78 * tuck
        s.arm.rotation.x += 0.32 * tuck
        s.elbow.rotation.x -= 0.26 * tuck
      }
    }
    if (wind > 0 || follow > 0) {
      const right = sides[1]
      spine.rotation.x += (under ? 0.48 : 0.12) * wind
      if (kick) {
        right.thigh.rotation.x += Math.sin(wind * Math.PI) * 0.72 - Math.max(wind, follow) * 1.15
        right.knee.rotation.x *= 1 - Math.max(wind, follow)
      } else {
        right.arm.rotation.x += (under ? 0.9 : -1.85) * Math.sin(wind * Math.PI) - 1.55 * Math.max(wind, follow)
        right.elbow.rotation.x += 1.28 * wind
      }
    }

    root.updateMatrixWorld(true)
    spine.getWorldQuaternion(bodyQuaternion)
    center.set(0, 0.07, 0.02).applyMatrix4(spine.matrixWorld)
    for (const p of proxies) p.at.set(0, p.y, p.z).applyMatrix4(p.joint.matrixWorld)
  }
  return { root, pose, center, bodyQuaternion, sides, proxies, face: createFace(root) }
}
