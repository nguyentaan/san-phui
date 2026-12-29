import { MathUtils, Vector3 } from 'three'
import type { RapierRigidBody } from '@react-three/rapier'
import { gameRuntime as game } from '../core/GameRuntime'
import type { FieldBounds } from '../core/FieldBounds'
import { inArea } from './Restarts'
import type { KeeperMotion } from './KeeperMotion'
import { keeperAttributes, profile, saveConfig } from './KeeperConfig'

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
  if (!glove && !secured) return 'block'
  const v = body.linvel()
  const speed = Math.max(Math.hypot(v.x, v.y, v.z), incoming.length())
  const skill = motion?.skill ?? 1
  const ratings = motion?.ratings ?? keeperAttributes
  const balance = 1 - Math.abs(motion?.roll ?? 0) * 0.14
  const alignment = MathUtils.clamp(1.3 - separation * 0.55, 0.62, 1)
  const direction = Math.abs(incoming.z + team * (motion?.lateral ?? 0))
  const limit = saveConfig.catchMaxSpeed * (0.72 + ratings.handling / 100 * 0.56) * balance * alignment *
    (1.05 - profile(skill).error * 0.45) - Math.min(1.2, direction * 0.12) - Math.max(0, p.y - 1.35)
  const catchable = active !== 'parry' && active !== 'spreadBlock' && speed < limit &&
    (speed < 4 || separation < 0.62 || cleanHands)
  if (motion) motion.catchable = catchable
  if (catchable) return 'catch'
  if (active === 'spreadBlock' && !glove) return 'block'
  if (speed < limit + 1 && active !== 'parry') return 'spill'
  if (!glove || incoming.x * team >= -1 || v.x * team < -1) return 'block'
  // Redirect a real outward rebound. Preserve its side unless it is central.
  const sign = Math.sign(Math.abs(v.z) > 1 ? v.z : p.z || team * (motion?.view.lane ?? 0) || team)
  const forceParry = active === 'parry'
  const energy = Math.min(speed * (forceParry ? 0.86 : 0.78), Math.hypot(v.x, v.y, v.z) + (forceParry ? 2.4 : 0.7))
  const sideways = Math.min(0.77, Math.abs(v.z) / Math.max(1, energy) + 0.28)
  const lift = forceParry ? MathUtils.clamp(v.y / Math.max(1, energy) + 0.16, -0.25, 0.45)
    : MathUtils.clamp(v.y / Math.max(1, energy), -0.32, 0.32)
  body.setLinvel({
    x: team * energy * Math.sqrt(Math.max(0, 1 - sideways ** 2 - lift ** 2)),
    y: energy * lift,
    z: sign * energy * sideways,
  }, true)
  return 'parry'
}
