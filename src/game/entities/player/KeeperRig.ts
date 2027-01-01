import type { KeeperMotion } from '../../systems/KeeperMotion'
import { MathUtils, Quaternion, Vector3 } from 'three'
import { BODY, KEEPER_GLOVE, buildPlayer, type KeeperGloveStyle } from './PlayerRig'
import { createFace } from './Face'
import { PLAYER_ASSET_CONFIG, PLAYER_POSE_CONFIG } from '../../core/AssetConfig'

const scale = PLAYER_ASSET_CONFIG.scale
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
// Contact proxies follow the shared field skeleton: these fractions place the same body parts as the old rig.
const body = BODY.field
const gloveY = KEEPER_GLOVE.y
const gloveZ = KEEPER_GLOVE.z
const forearmY = -body.elbow * (0.07 / 0.24)
const thighY = -body.knee * 0.6
const shinY = -body.sole * (0.09 / 0.35)
const footY = -(body.sole - 0.075)

export function createKeeper(gloveStyle: KeeperGloveStyle = 'coral') {
  const root = buildPlayer('goalkeeper', 1, undefined, gloveStyle)
  root.scale.setScalar(scale)
  const joint = (name: string) => root.getObjectByName(name)!
  const hips = joint('Hips')
  hips.position.y = 0
  const spine = joint('Spine')
  const head = joint('Head')
  const sides = ['Left', 'Right'].map((side, i) => ({
    sign: i ? 1 : -1, clavicle: joint(side + 'Clavicle'), arm: joint(side + 'Arm'), elbow: joint(side + 'Forearm'), wrist: joint(side + 'Wrist'),
    thigh: joint(side + 'Thigh'), knee: joint(side + 'Shin'), hand: new Vector3(), roll: 0,
  }))
  const center = new Vector3()
  const bodyQuaternion = new Quaternion()
  const proxies = sides.flatMap(side => [
    { part: 'glove', radius: 0.125, at: side.hand, joint: side.elbow, y: gloveY, z: gloveZ },
    { part: 'forearm', radius: 0.068, at: new Vector3(), joint: side.elbow, y: forearmY, z: 0 },
    { part: 'leg', radius: 0.095, at: new Vector3(), joint: side.thigh, y: thighY, z: 0 },
    { part: 'leg', radius: 0.085, at: new Vector3(), joint: side.knee, y: shinY, z: 0 },
    { part: 'foot', radius: 0.108, at: new Vector3(), joint: side.knee, y: footY, z: 0.075 },
  ])
  proxies.push({ part: 'chest', radius: 0.225, at: new Vector3(), joint: spine, y: 0.17, z: 0.025 })
  /** Rest the lowest body part on the ground without moving the pelvis above its saved height. */
  function pose(m: KeeperMotion, x: number) {
    const goal = Math.sign(x)
    root.position.set(x - goal * (m.advance ?? 0), (m.y ?? 0.84) * scale, goal * (m.z ?? 0))
    root.rotation.set(0, -goal * Math.PI / 2 + (m.yaw ?? 0), 0, 'XYZ')

    hips.position.set(0, 0, 0)
    hips.rotation.set(0, 0, 0)
    spine.rotation.set(0, 0, 0)
    head.rotation.set(0, 0, 0)
    for (const s of sides) {
      s.arm.rotation.set(0, 0, 0)
      s.clavicle.rotation.set(0, 0, 0)
      s.elbow.rotation.set(0, 0, 0)
      s.wrist.rotation.set(0, 0, 0)
      s.roll = 0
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
    const bank = m.bank ?? 0
    const pitch = m.pitch ?? 0
    const breath = m.breath ?? 0
    const arc = m.arc ?? 0
    const landBlend = m.landBlend ?? 0
    const recoverBlend = m.recoverBlend ?? 0
    const anticipate = m.anticipate ?? 0
    const locked = m.locked ?? false
    const fwdVel = m.forward ?? 0
    const latVel = m.lateral ?? 0
    // Sideways footwork: lean and widen into a shuffle instead of gliding stiffly.
    const slide = Math.max(-1, Math.min(1, latVel / 3))

    // Ready stance and shuffle base: bent knees, weight forward, gloves out.
    hips.rotation.z = -roll
    hips.rotation.x = -pitch * 0.08
    hips.rotation.y = bank * 0.06
    const lean = Math.max(0, forward) * 0.1 + Math.max(0, pitch) * 0.06
    spine.rotation.x = 0.11 + 0.10 * ready + 0.17 * prep + lean
    spine.rotation.y = -yaw * 0.12 + bank * 0.05
    spine.rotation.z = -roll * 0.26 - slide * 0.06 - bank * 0.13
    head.rotation.x = -0.05 - 0.10 * ready - 0.08 * prep + high * 0.15
    head.rotation.y = yaw * 0.25 + (locked ? 0 : Math.sin(progress * Math.PI * 2) * 0.04)
    head.rotation.z = roll * 0.55 + slide * 0.05 + bank * 0.05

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

    // Alternating footwork with planted push, knee lift and counter-swinging arms.
    const fwdAmt = Math.min(1, Math.abs(fwdVel) / 2.1)
    if (fwdAmt > 0.001) {
      const fwdDir = fwdVel < 0 ? -1 : 1
      for (const s of sides) {
        const sign = s.sign
        const step = sign * stride
        // Replace the straight directional swing with a clean forward/back stride.
        s.thigh.rotation.x -= step * (0.25 + 0.25 * ready) + sign * forward * stride * 0.46
        s.knee.rotation.x -= Math.max(0, step) * (0.28 + 0.5 * Math.max(0, forward)) - Math.max(0, -step) * 0.08
        const phase = step * fwdDir
        const swing = Math.max(0, phase) * fwdAmt
        const push = Math.max(0, -phase) * fwdAmt
        s.arm.rotation.x -= sign * stride * fwdDir * 0.44 * fwdAmt
        s.thigh.rotation.x += (0.35 * phase + 0.15 * swing) * fwdAmt
        s.knee.rotation.x += (0.85 * swing + 0.10 * push) * fwdAmt
        s.thigh.rotation.z += sign * 0.04 * push
      }
    }
    // A low side-shuffle: alternating side steps, leading knee lift and weight transfer.
    const latAmt = Math.min(1, Math.abs(latVel) / 2.8)
    if (latAmt > 0.001) {
      const side = latVel < 0 ? -1 : 1
      for (const s of sides) {
        const sign = s.sign
        const leading = sign === side ? 1 : 0
        const phase = sign * stride * side
        const lift = Math.max(0, phase) * latAmt
        const press = Math.max(0, -phase) * latAmt
        s.thigh.rotation.z += sign * ((0.11 + 0.13 * leading) * latAmt + 0.10 * lift)
        s.knee.rotation.x += (0.12 + 0.15 * leading) * latAmt + 1.05 * lift + 0.12 * press
        s.thigh.rotation.x += -0.38 * lift + 0.06 * press
        s.arm.rotation.z += sign * (0.09 * latAmt + 0.06 * lift)
        s.arm.rotation.x += -sign * 0.12 * lift
        s.elbow.rotation.x += -0.10 * lift
      }
    }
    // Wide split-step coil while waiting for a committed save.
    if (prep > 0.001) {
      for (const s of sides) {
        s.thigh.rotation.z += s.sign * 0.10 * prep
        s.knee.rotation.x += 0.10 * prep
        s.arm.rotation.z += s.sign * 0.12 * prep
      }
    }
    if (anticipate > 0.001) {
      spine.rotation.x += 0.10 * anticipate
      head.rotation.x -= 0.06 * anticipate
      for (const s of sides) {
        s.knee.rotation.x += 0.26 * anticipate
        s.thigh.rotation.x -= 0.10 * anticipate
        s.arm.rotation.z += s.sign * 0.10 * anticipate
      }
    }
    // Subtle breathing and ready sway so the set stance never freezes.
    if (breath !== 0 && (state === 'READY' || state === 'TRACKING' || state === 'POSITIONING')) {
      spine.rotation.x += 0.018 * breath
      head.rotation.x -= 0.012 * breath
      for (const s of sides) {
        s.arm.rotation.x += 0.024 * breath
        s.knee.rotation.x += 0.03 * breath
      }
    }

    // Closing down a dribble or reaching low for a gather. The longer field limbs need a deeper
    // fold to bring the gloves to turf level without lifting the boots off it.
    if (scoop > 0.001) {
      const w = Math.min(1, scoop)
      spine.rotation.x = lerp(spine.rotation.x, 1.45, w)
      spine.rotation.z = lerp(spine.rotation.z, 0, w)
      head.rotation.x = lerp(head.rotation.x, -0.28, w)
      for (const s of sides) {
        const sign = s.sign
        s.arm.rotation.x = lerp(s.arm.rotation.x, -1.72, w * 0.92)
        s.arm.rotation.z = lerp(s.arm.rotation.z, sign * 0.20, w * 0.85)
        s.elbow.rotation.x = lerp(s.elbow.rotation.x, -0.08, w * 0.85)
        s.thigh.rotation.x = lerp(s.thigh.rotation.x, -1.08, w * 0.80)
        s.thigh.rotation.z = lerp(s.thigh.rotation.z, sign * 0.28, w * 0.7)
        s.knee.rotation.x = lerp(s.knee.rotation.x, 1.86, w * 0.80)
      }
    }

    // A split-step coil while the keeper waits for the committed push-off.
    if (anticipate > 0.001) {
      for (const s of sides) {
        s.knee.rotation.x += 0.12 * anticipate
        s.arm.rotation.x -= 0.10 * anticipate
      }
    }

    // Reach drives every save pose; at contact reach is 1, so the collider/interception pose is unchanged.
    const w = reach
    const arcPose = arc * w
    const windClamped = Math.min(1, Math.max(0, wind))
    const followClamped = Math.min(1, Math.max(0, follow))
    // Delayed follow-through arc and a bounded-slope wind-up arc for kick deliveries (leg only, so the held-ball
    // hand midpoint and release origin are untouched). Arm deliveries keep the exact baseline wind-up path.
    const windArc = Math.sin(Math.PI * windClamped)
    const kickArc = Math.min(1, Math.min(windClamped, 1 - windClamped) * 2.1)
    const followArc = Math.sin(Math.PI * followClamped)
    const outcome = m.outcome
    const confirmed = outcome === 'catch' || outcome === 'spill' ? 1 : 0
    const caught = outcome === 'catch' ? 1 : 0
    const side = aim < 0 ? -1 : 1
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
        // Going overhead, a real arm rolls about its own length by about 180 degrees so the palm turns
        // outward toward the ball. The forearm carries that roll (wrist twist, Y first), keeping the
        // shoulder swing and the glove's physical palm anchor unchanged.
        s.roll = Math.PI * MathUtils.smoothstep(w, 0.08, 0.92)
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
        s.roll = Math.PI * MathUtils.smoothstep(w, 0.08, 0.92)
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

    // Pelvis/hip lead, lead-arm whip, off-arm balance and scissor legs through the dive. `arcPose` is 0 at
    // commit and contact, so the interception pose is unchanged while the flight arc reads much stronger.
    if (dive && arcPose > 0.001) {
      spine.rotation.z += -roll * 0.16 * arcPose
      spine.rotation.x += -0.10 * arcPose
      head.rotation.z += roll * 0.10 * arcPose
      head.rotation.x += 0.06 * arcPose
      for (const s of sides) {
        const isLead = s.sign === lead
        s.arm.rotation.x += (isLead ? -0.14 : 0.36) * arcPose
        s.elbow.rotation.x += (isLead ? 0.10 : -0.46) * arcPose
        s.thigh.rotation.x += (isLead ? -0.20 : 0.30) * arcPose
        s.knee.rotation.x += (isLead ? 0.16 : -0.18) * arcPose
        s.thigh.rotation.z += -aim * (isLead ? 0.07 : -0.11) * arcPose
      }
    }
    if (jumpCatch && arcPose > 0.001) {
      // Jump catch: tuck the knees mid-air, arch the chest and throw the off arm for balance.
      spine.rotation.x += -0.10 * arcPose
      head.rotation.x += 0.07 * arcPose
      head.rotation.z -= lead * 0.05 * arcPose
      for (const s of sides) {
        s.thigh.rotation.x += -0.20 * arcPose
        s.knee.rotation.x += 0.30 * arcPose
        s.arm.rotation.x += (s.sign === lead ? -0.10 : 0.20) * arcPose
        s.elbow.rotation.x += (s.sign === lead ? -0.04 : -0.22) * arcPose
      }
    }
    // Cushioned landing: absorb with bent knees, arms and chest before the recovery push.
    // Physics-bearing limb pose stays baseline; the non-collider head sells the side landing and cushioning.
    if (landBlend > 0.001) {
      spine.rotation.x += (0.20 + 0.10 * caught) * landBlend
      head.rotation.x -= (0.12 + (confirmed ? 0.05 : 0)) * landBlend
      if (dive) {
        head.rotation.z -= side * 0.08 * landBlend
        if (caught) {
          // Roll onto the catching side while the dead ball is cradled.
          spine.rotation.z += side * 0.12 * landBlend
          hips.rotation.z += side * 0.06 * landBlend
          head.rotation.z -= side * 0.05 * landBlend
        }
      }
      for (const s of sides) {
        s.knee.rotation.x += (0.28 + 0.17 * caught) * landBlend
        s.thigh.rotation.x -= (0.08 + 0.04 * caught) * landBlend
        s.arm.rotation.x -= (0.22 + 0.14 * caught) * landBlend
        s.elbow.rotation.x -= (0.12 + 0.34 * caught) * landBlend
        // A clean catch is cradled in: gloves draw toward the chest while the ball is dead.
        s.arm.rotation.z -= s.sign * 0.10 * caught * landBlend
      }
    }

    // Loose-ball carry and distribution (baseline collider pose; head settles onto the held ball).
    const gather = carry > 0 ? Math.min(1, carry) : 0
    if (gather > 0.001) {
      spine.rotation.x = lerp(spine.rotation.x, 0.14, gather)
      head.rotation.x = lerp(head.rotation.x, 0.02, gather)
      if (confirmed) head.rotation.x += 0.05 * gather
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
    if (recoverBlend > 0.001) {
      const lastDive = (action ?? '').includes('dive')
      spine.rotation.x += 0.16 * recoverBlend
      head.rotation.x -= 0.10 * recoverBlend
      if (lastDive) {
        // Roll up from the side; a caught ball stays cradled while the chest unwinds.
        head.rotation.z += side * 0.10 * recoverBlend
        if (caught) {
          spine.rotation.z += side * 0.08 * recoverBlend
          hips.rotation.z += side * 0.04 * recoverBlend
          head.rotation.z -= side * 0.04 * recoverBlend
        }
      }
      for (const s of sides) {
        s.arm.rotation.x += (0.24 + 0.12 * caught) * recoverBlend
        s.elbow.rotation.x -= (0.14 + 0.30 * caught) * recoverBlend
        s.thigh.rotation.x -= (0.10 + 0.10 * caught) * recoverBlend
        if (caught) s.arm.rotation.z -= s.sign * 0.08 * recoverBlend
      }
    }
    if (wind > 0 || follow > 0) {
      const right = sides[1], left = sides[0]
      // Exact baseline release/follow-through pose (same throwPhase coefficients). Kick wind-ups use a
      // bounded-slope arc on the kicking leg only; arm wind-ups and both-hand releases stay baseline.
      const throwPhase = Math.max(wind, follow)
      spine.rotation.x += (under ? 0.48 : 0.12) * throwPhase
      spine.rotation.y += (under ? -0.16 : 0.30) * followArc
      head.rotation.x += 0.08 * windArc - 0.10 * followArc
      if (kick) {
        right.thigh.rotation.x += kickArc * 0.72 - throwPhase * 1.15
        right.knee.rotation.x *= 1 - throwPhase
        right.thigh.rotation.x += 0.38 * followArc
        right.knee.rotation.x += 0.28 * followArc
        left.thigh.rotation.x -= 0.12 * followArc
        left.knee.rotation.x += 0.10 * followArc
      } else {
        right.arm.rotation.x += (under ? 0.9 : -1.85) * windArc - 1.55 * throwPhase
        right.elbow.rotation.x += 1.28 * throwPhase
        // Post-release only (followArc is 0 at the release frame): the throwing arm sweeps across.
        right.arm.rotation.x += (under ? 0.55 : 0.65) * followArc
        right.arm.rotation.z += (under ? -0.25 : 0.35) * followArc
        right.elbow.rotation.x += 0.55 * followArc
        left.arm.rotation.x -= (under ? 0.30 : 0.35) * followArc
        left.arm.rotation.z -= left.sign * 0.20 * followArc
      }
    }

    // Wrists: soft, delayed follow-through so the gloves flex, reach, cradle and flick instead of
    // staying welded to the forearms. Positive X is extension, which turns the latex palm forward
    // (toward the ball) once the shoulder and elbow have raised the forearm. Render-only: the glove
    // collider proxies keep their fixed palm anchor, so save physics is unchanged.
    const grip = caught ? 1 : 0
    for (const s of sides) {
      const sign = s.sign, isLead = sign === lead
      let rx = 0.32 + 0.26 * ready + 0.16 * prep
      let rz = sign * 0.08
      // Subtle breathing/waiting sway so the set stance never freezes.
      if (breath !== 0) rx += 0.04 * breath + Math.sin(progress * Math.PI * 2 + sign) * 0.035
      // Reaching and catching: extend the wrist so the palm faces the incoming ball, then cup it.
      // Diving and jump-catching arms roll 180 degrees on the forearm (s.roll), so the palm faces
      // outward with only a light wrist extension and the fingers follow the reach.
      if (dive && w > 0) rx = lerp(rx, isLead ? 0.25 : 0.15, w)
      if (catchStand && w > 0) rx = lerp(rx, 1.2 + 0.15 * grip, w)
      if (lowCatch && w > 0) rx = lerp(rx, 1.05 + 0.15 * grip, w)
      if (jumpCatch && w > 0) rx = lerp(rx, 0.25 + 0.1 * grip, w)
      if (spread && w > 0) rx = lerp(rx, 0.75, w)
      if (parry && w > 0) rx = lerp(rx, isLead ? 1.1 : 0.7, w)
      if (dive && arcPose > 0.001) rx += (isLead ? 0.22 : 0.3) * arcPose
      if (jumpCatch && arcPose > 0.001) rx += 0.18 * arcPose
      if (landBlend > 0.001) rx += (0.18 + 0.22 * grip) * landBlend
      if (recovery > 0) rx -= 0.26 * Math.sin(Math.PI * Math.min(1, recovery))
      if (recoverBlend > 0.001) rx += 0.18 * recoverBlend
      if (gather > 0.001) {
        rx = lerp(rx, 0.55, gather)
        rz = lerp(rz, -sign * 0.26, gather)
      }
      if (!kick && (wind > 0 || follow > 0)) {
        // Throwing arm: cocked back in the wind-up, then snaps down through release.
        rx += (under ? 0.3 : 0.45) * windArc * (s === sides[1] ? 1 : 0.4)
        rx -= (s === sides[1] ? 0.95 : 0.3) * followArc
        rz += (s === sides[1] ? (under ? 0.14 : -0.2) : 0.08) * followArc
      }
      s.wrist.rotation.x = Math.max(-0.8, Math.min(1.6, rx))
      // Axial roll of the glove around the forearm (rotation order YXZ): 180 degrees for dive/jump catches.
      s.wrist.rotation.y = s.roll
      s.wrist.rotation.z = Math.max(-0.35, Math.min(0.35, rz))
    }

    root.updateMatrixWorld(true)
    spine.getWorldQuaternion(bodyQuaternion)
    center.set(0, 0.07, 0.02).applyMatrix4(spine.matrixWorld)
    for (const p of proxies) p.at.set(0, p.y, p.z).applyMatrix4(p.joint.matrixWorld)
    // Small visible shoulder response follows the already-smoothed keeper action values. Apply
    // only after proxy sampling so glove/limb colliders and the held-ball anchor stay unchanged.
    const claviclePose = PLAYER_POSE_CONFIG.clavicle.keeper
    for (const s of sides) {
      s.clavicle.rotation.y = -s.sign * (claviclePose.prepTwist * prep + claviclePose.reachTwist * w + claviclePose.followTwist * follow)
      s.clavicle.rotation.z = s.sign * (claviclePose.readyRoll * ready + claviclePose.prepRoll * prep + claviclePose.reachRoll * w)
    }
    root.updateMatrixWorld(true)
  }
  return { root, pose, center, bodyQuaternion, sides, proxies, face: createFace(root) }
}
