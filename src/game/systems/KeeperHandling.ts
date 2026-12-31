import { MathUtils, Vector3 } from 'three'
import type { RapierRigidBody } from '@react-three/rapier'
import { gameRuntime as game } from '../core/GameRuntime'
import type { FieldBounds } from '../core/FieldBounds'
import { inArea } from './Restarts'
import type { KeeperMotion } from './KeeperMotion'
import { catchSpeedLimit, keeperAttributes, profile, saveConfig } from './KeeperConfig'

export type Outcome = 'catch' | 'parry' | 'block' | 'foot' | 'spill'

/** Called only by a ball contact from Rapier, after the goal-line check. */
export function resolveContact(body: RapierRigidBody, part: string, team: number, bounds: FieldBounds,
  incoming: Vector3, motion: KeeperMotion | null): Outcome {
  if (part === 'foot' || part === 'leg') {
    // Push a challenged dribble away with the boot instead of letting it squeeze between bodies.
    if (part === 'foot' && motion?.view.opponent && incoming.x * team < 0) {
      const v = body.linvel()
      const side = Math.sign(body.translation().z || v.z || 1)
      body.setLinvel({ x: team * Math.max(4, team * v.x), y: Math.max(0.7, v.y), z: side * Math.max(3, Math.abs(v.z)) }, true)
    }
    return 'foot'
  }
  const p = body.translation()
  if (!inArea(p, team, bounds) || Math.abs(p.x) >= bounds.halfLength) return 'block'
  const hands = team > 0 ? game.homeHands : game.awayHands
  const separation = hands.distanceTo(p)
  const active = motion?.selectedAction ?? null
  const glove = part === 'glove'
  const cleanHands = active === 'standingCatch' || active === 'lowCatch' || active === 'jumpCatch'
  const secured = part === 'chest' && cleanHands && separation < 0.4
  // A keeper committed to a catch covers the ball with gloves, forearms, chest or torso.
  // Shoulder/body contact in that commitment must catch or clear, never spill weakly goalward.
  const cleanBody = cleanHands && (part === 'chest' || part === 'forearm' || part === 'keeper')
  if (!glove && !secured && !cleanBody) return 'block'
  const v = body.linvel()
  const speed = Math.max(Math.hypot(v.x, v.y, v.z), incoming.length())
  const skill = motion?.skill ?? 1
  const ratings = motion?.ratings ?? keeperAttributes
  const balance = 1 - Math.abs(motion?.roll ?? 0) * 0.14
  // Same balance term the save choice used, so a committed catch meets the threshold it was chosen with.
  const cleanBalance = MathUtils.clamp(1 - Math.abs(motion?.roll ?? 0) * 0.12 -
    Math.abs(motion?.yaw ?? 0) * 0.12 - (motion?.fatigue ?? 0) * 0.12, 0.72, 1)
  const alignment = MathUtils.clamp(1.3 - separation * 0.55, 0.62, 1)
  const direction = Math.abs(incoming.z + team * (motion?.lateral ?? 0))
  // A committed catch uses the same threshold the predictor used to choose it. Dive and
  // opportunist glove contacts keep the stricter contact-time handling limit.
  const limit = cleanHands ? catchSpeedLimit(ratings, cleanBalance)
    : saveConfig.catchMaxSpeed * (0.72 + ratings.handling / 100 * 0.56) * balance * alignment *
      (1.05 - profile(skill).error * 0.45) - Math.min(1.2, direction * 0.12) - Math.max(0, p.y - 1.35)
  const closeEnough = glove || secured ||
    (cleanHands && separation < 0.55 && (part === 'forearm' || part === 'chest'))
  const catchable = active !== 'parry' && active !== 'spreadBlock' && speed < limit && closeEnough &&
    (cleanHands || speed < 4 || separation < 0.62)
  if (motion) motion.catchable = catchable
  if (catchable) return 'catch'
  if (active === 'spreadBlock' && !glove) return 'block'
  // Only a ball travelling toward this goal (before or after the contact) needs a clearance;
  // side/outward contacts stay blocks.
  if (incoming.x * team >= -1 && v.x * team >= -1) return 'block'
  const parry = active === 'parry'
  // Base the clearance on the faster of the incoming and contact speeds so a weak Rapier
  // rebound cannot turn a committed save into a soft spill back toward the net.
  const energy = speed * (parry ? 0.86 : 0.78)
  const sign = Math.sign(Math.abs(v.z) > 1 ? v.z : p.z || team * (motion?.view.lane ?? 0) || team)
  const sideways = Math.min(0.72, Math.abs(v.z) / Math.max(1, energy) + 0.28)
  const lift = parry
    ? MathUtils.clamp(v.y / Math.max(1, energy) + 0.16, -0.25, 0.45)
    : cleanHands ? MathUtils.clamp(v.y / Math.max(1, energy) + 0.1, -0.25, 0.42)
    : MathUtils.clamp(v.y / Math.max(1, energy), -0.32, 0.32)
  const outward = Math.sqrt(Math.max(0.2, 1 - sideways ** 2 - lift ** 2))
  body.setLinvel({
    x: team * energy * outward,
    y: energy * lift,
    z: sign * energy * sideways,
  }, true)
  return active === 'spreadBlock' ? 'block' : 'parry'
}
