import type { Vec2 } from '../../shared/types/game'
import { DEFAULT_PITCH, SET_PIECE_CONFIG } from '../core/GameConfig'
import { PENALTY_RADIUS, type FieldBounds } from '../core/FieldBounds'

export type Restart = Vec2 & {
  team: number
  kind: 'kickoff' | 'line' | 'corner' | 'clearance' | 'keeper' | 'indirect'
  /** Why the referee stopped play, when it was not simply the ball going out. */
  reason?: 'twice' | 'direct' | 'area'
}

/** 1v1 and 2v2 kickoffs drop the ball over the centre spot instead of passing it to a taker. */
export const CENTRE_DROP = {
  /** Height of the dropped ball above the centre spot, in metres. */
  height: 4,
  /** Distance of each outfield player from the centre spot at the drop, in metres. */
  gap: 2.5,
} as const

export function centreDropFor(r: Restart | null | undefined, alone: boolean) {
  return !!r && alone && r.kind === 'kickoff'
}

// Test the whole ball and use the first crossed edge near a corner.
export function boundaryRestart(a: Vec2, b: Vec2, field: FieldBounds, radius: number, last: number): Restart | null {
  const { halfLength: l, halfWidth: w } = field
  // A centre drop has no last touch yet; keep the restart team valid rather than zero.
  if (!last) last = 1
  if (Math.abs(b.x) <= l + radius && Math.abs(b.z) <= w + radius) return null
  const sx = Math.sign(b.x), sz = Math.sign(b.z)
  const tx = Math.abs(b.x) > l + radius && sx*a.x <= l + radius && sx*(b.x-a.x)>0 ? (sx*(l+radius)-a.x)/(b.x-a.x) : Infinity
  const tz = Math.abs(b.z) > w + radius && sz*a.z <= w + radius && sz*(b.z-a.z)>0 ? (sz*(w+radius)-a.z)/(b.z-a.z) : Infinity
  if (Math.min(tx,tz) > 1 || Math.min(tx,tz) < 0) return null
  if (tz <= tx) return { kind:'line', team:-last, x:Math.max(-l,Math.min(l,a.x+(b.x-a.x)*tz)), z:sz*w }
  if (last === -sx) return { kind:'corner', team:sx, x:sx*l, z:(sz || 1)*w }
  return { kind:'clearance', team:-sx, x:sx*(l-1.9), z:0 }
}

export function kickoffAfter(result: string): Restart {
  return { kind: 'kickoff', team: result === 'goal' ? -1 : 1, x: 0, z: 0 }
}

export function restartAngle(r: Restart, direction: Vec2) {
  let x = direction.x, z = direction.z
  // House rule: open backwards by default, with free directional input.
  if (r.kind === 'kickoff') return x || z ? Math.atan2(x,z) : Math.atan2(-r.team,-0.45)
  if ((r.kind==='line'||r.kind==='indirect') && (x||z)) return Math.atan2(x,z)
  if (r.kind === 'line' || r.kind === 'corner') {
    z = -Math.sign(r.z)*Math.max(0.32,Math.abs(z))
    if (r.kind === 'corner') x = -Math.sign(r.x)*Math.max(0.32,Math.abs(x))
  } else x = r.team*Math.max(0.4,Math.abs(x))
  return Math.atan2(x,z)
}

/** A stationary outfield taker faces the ball, with the ball between the taker and the target.
 * Only during a dead ball may this pose use the small runoff outside the painted lines.
 * Keeper-held releases and the house-rule kickoff retain their own positioning. */
export function groundRestart(r: Restart, hasKeepers: boolean) {
  return r.kind === 'line' || r.kind === 'corner' || (!hasKeepers && r.kind === 'clearance')
}

export function restartTakerPose(r: Restart, angle: number): Vec2 & { facing: number } {
  const gap = SET_PIECE_CONFIG.stanceGap
  return { x: r.x - Math.sin(angle) * gap, z: r.z - Math.cos(angle) * gap, facing: angle }
}

export function indirect(at: Vec2, team: number, field: FieldBounds, post = DEFAULT_PITCH.goalWidth / 2): Restart {
  const x = Math.max(-field.halfLength, Math.min(field.halfLength,at.x))
  const z = Math.max(-field.halfWidth, Math.min(field.halfWidth,at.z))
  // Project onto the six-metre arc around the nearest post.
  const side = Math.sign(x)
  const dx = field.halfLength - Math.abs(x)
  const dz = Math.max(0,Math.abs(z)-post)
  const d = Math.hypot(dx,dz)
  if (d>=PENALTY_RADIUS) return {x,z,team,kind:'indirect'}
  return {kind:'indirect', team, x:side*(field.halfLength-(d ? PENALTY_RADIUS*dx/d : PENALTY_RADIUS)),
    z:dz ? Math.sign(z)*(post+PENALTY_RADIUS*dz/d) : z}
}

export function inArea(p:Vec2,defending:number,field:FieldBounds,post = DEFAULT_PITCH.goalWidth / 2) {
  return Math.hypot(field.halfLength+defending*p.x, Math.max(0,Math.abs(p.z)-post)) < PENALTY_RADIUS
}

export function keeperRestart(r:Restart) {
  return r.kind==='keeper'||(r.kind==='clearance')
}

export function canScoreDirect(restart: Restart | null | undefined, goal: number) {
  return !restart || ((restart.kind==='corner' || restart.kind==='kickoff') && restart.team===goal)
}
