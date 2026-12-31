import { CAMERA_CONFIG, DEFAULT_PITCH as BASE_PITCH } from '../core/GameConfig'
import { getFieldBounds } from '../core/FieldBounds'

/** Seconds of close-up net/ball impact before the hero celebration framing. */
export const GOAL_CAMERA_IMPACT_DURATION = 0.8
/** Tail of the result used to blend back to the broadcast camera. */
export const GOAL_CAMERA_RETURN_DURATION = 0.45

const FOV = CAMERA_CONFIG.fov
const BASE_BOUNDS = getFieldBounds(BASE_PITCH)
const DEFAULT_PITCH = {
  halfLength: BASE_BOUNDS.halfLength, halfWidth: BASE_BOUNDS.halfWidth,
  goalWidth: BASE_PITCH.goalWidth, goalHeight: BASE_PITCH.goalHeight, goalDepth: BASE_PITCH.goalDepth,
}

/** Impact close-up distances measured back from the goal line (metres); stays on the pitch side. */
const IMPACT_DISTANCE = { start: 2.75, push: 1.4 }
/** Side offset of the impact camera from the ball (metres), growing away from the goal-side keeper. */
const IMPACT_OFFSET = { start: 0.72, push: 0.42, max: 2.6 }
/** Perpendicular clearance kept between the keeper and the camera-to-impact sightline (metres). */
const IMPACT_KEEPER_CLEARANCE = 0.85
/** How close to the defended goal a keeper still counts as blocking the impact shot. */
const IMPACT_KEEPER_RANGE = 4.5

/**
 * Smallest lateral camera offset (on the away-from-keeper side) that keeps the keeper at least
 * `clearance` metres from the camera-to-target sightline in the XZ plane, capped at `maxOffset`.
 * `along` is camera-to-target depth, `keeperAhead` is keeper-to-target depth, `aside` is the
 * keeper's sideways distance from the ball before any camera offset.
 *
 * Clearance at offset o is (along * aside + keeperAhead * o) / sqrt(along^2 + o^2).
 * - `keeperAhead > clearance` (A > 0): clearance rises monotonically, so there is one positive
 *   root and it is the smallest valid offset.
 * - `keeperAhead < clearance` (A < 0): clearance rises then falls, peaking at
 *   sqrt(aside^2 + keeperAhead^2). Valid offsets form an interval between two positive roots, so
 *   pick the smaller root: `(-B + sqrt(disc)) / (2A)` is the low root because A is negative.
 */
function keeperClearOffset(along: number, keeperAhead: number, aside: number, clearance: number, maxOffset: number) {
  if (aside >= clearance) return 0
  // Sightline clearance with offset o: (along * aside + keeperAhead * o) / sqrt(along^2 + o^2).
  const A = keeperAhead * keeperAhead - clearance * clearance
  const B = 2 * along * keeperAhead * aside
  const D = along * along * (aside * aside - clearance * clearance)
  if (A > 1e-9) {
    const root = (-B + Math.sqrt(Math.max(0, B * B - 4 * A * D))) / (2 * A)
    return clamp(root, 0, maxOffset)
  }
  if (A >= -1e-9) {
    return B > 1e-9 ? clamp(-D / B, 0, maxOffset) : maxOffset
  }
  // Keeper close in depth: clearance rises then falls. The peak is sqrt(aside^2 + keeperAhead^2).
  if (Math.hypot(aside, keeperAhead) < clearance) return maxOffset
  const root = (-B + Math.sqrt(Math.max(0, B * B - 4 * A * D))) / (2 * A)
  return clamp(root, 0, maxOffset)
}

export interface GoalCameraPoint { x: number; z: number }
export interface GoalCameraVec { x: number; y: number; z: number }

export interface GoalCameraScorer {
  team: number
  number: number
  ownGoal: boolean
}

export interface GoalCameraScene {
  elapsed: number
  duration: number
  /** +1 is the +X goal (red scores), -1 is the -X goal (blue scores). */
  goalSide: 1 | -1
  scorer?: GoalCameraScorer | null
  controlledNumber?: number
  playerPosition?: GoalCameraPoint
  fieldPlayers?: readonly { x: number; z: number; side: number; number?: number }[]
  keepers?: readonly { team: number; x: number; z: number }[]
  ballPosition?: { x: number; y?: number; z: number }
  netImpact?: { y: number; z: number; speed: number; delay: number } | null
  pitch?: Partial<typeof DEFAULT_PITCH>
  reducedMotion?: boolean
  fov?: number
}

export interface GoalCameraPose {
  active: boolean
  phase: 'idle' | 'impact' | 'hero'
  position: GoalCameraVec
  target: GoalCameraVec
  zoom: number
  fov: number
  progress: number
  /** 0 = full cinematic pose, 1 = broadcast pose (used to return smoothly). */
  blend: number
  shake: number
  /** Resolved world spot the hero camera frames, plus whether it used the goalmouth fallback. */
  anchor: GoalCameraPoint & { fallback: boolean }
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (t: number) => {
  const u = clamp(t, 0, 1)
  return u * u * (3 - 2 * u)
}
const num = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback
const point = (x: unknown, z: unknown, fallbackX: number, fallbackZ: number): GoalCameraPoint => ({
  x: num(x, fallbackX), z: num(z, fallbackZ),
})

function bounds(scene: GoalCameraScene) {
  const p = scene.pitch ?? {}
  const halfLength = Math.max(4, num(p.halfLength, DEFAULT_PITCH.halfLength))
  const halfWidth = Math.max(3, num(p.halfWidth, DEFAULT_PITCH.halfWidth))
  const goalWidth = Math.max(1, num(p.goalWidth, DEFAULT_PITCH.goalWidth))
  const goalHeight = Math.max(1, num(p.goalHeight, DEFAULT_PITCH.goalHeight))
  const goalDepth = Math.max(0.4, num(p.goalDepth, DEFAULT_PITCH.goalDepth))
  return { halfLength, halfWidth, goalWidth, goalHeight, goalDepth }
}

/** Resolve the celebration focus: human scorer, matching AI/keeper, or the goalmouth/ball fallback. */
export function celebrationSpot(scene: GoalCameraScene): GoalCameraPoint & { fallback: boolean } {
  const p = bounds(scene)
  const side: 1 | -1 = scene.goalSide < 0 ? -1 : 1
  const clampSpot = (x: number, z: number) => ({
    x: clamp(x, -p.halfLength + 0.5, p.halfLength - 0.5),
    z: clamp(z, -p.halfWidth + 0.5, p.halfWidth - 0.5),
  })
  const scorer = scene.scorer
  if (scorer) {
    const team = scorer.team < 0 ? -1 : 1
    const number = Math.abs(num(scorer.number, 0))
    if (team === 1 && number === num(scene.controlledNumber, -99) && scene.playerPosition) {
      const human = point(scene.playerPosition.x, scene.playerPosition.z, 0, 0)
      return { ...clampSpot(human.x, human.z), fallback: false }
    }
    if (number === 1 && scene.keepers) {
      const keeper = scene.keepers.find(k => (k.team < 0 ? -1 : 1) === team)
      if (keeper) {
        const spot = point(keeper.x, keeper.z, 0, 0)
        return { ...clampSpot(spot.x, spot.z), fallback: false }
      }
    }
    const match = (scene.fieldPlayers ?? []).find(player => {
      const s = player.side < 0 ? -1 : 1
      return s === team && Math.abs(num(player.number, 0)) === number
    })
    if (match) {
      const spot = point(match.x, match.z, 0, 0)
      return { ...clampSpot(spot.x, spot.z), fallback: false }
    }
  }
  const ball = scene.ballPosition
  const ballZ = ball ? clamp(num(ball.z, 0), -p.goalWidth / 2, p.goalWidth / 2) : 0
  const z = ball && Number.isFinite(ball.z) ? clamp(ballZ * 0.6, -p.goalWidth / 2, p.goalWidth / 2) : 0
  return { x: side * Math.max(0, p.halfLength - 2.4), z, fallback: true }
}

/**
 * World point the impact close-up frames: the real ball once it is in the goal mouth,
 * otherwise the predicted net impact spot, clamped inside the active goal.
 */
export function impactPoint(scene: GoalCameraScene): GoalCameraVec {
  const p = bounds(scene)
  const side: 1 | -1 = scene.goalSide < 0 ? -1 : 1
  const impact = scene.netImpact
  const ball = scene.ballPosition
  const hasNet = !!impact && Number.isFinite(impact.speed) && impact.speed > 0
  const rawY = hasNet && Number.isFinite(impact!.y) ? impact!.y
    : ball && Number.isFinite(ball.y) ? Number(ball.y) : p.goalHeight * 0.36
  const rawZ = hasNet && Number.isFinite(impact!.z) ? impact!.z
    : ball && Number.isFinite(ball.z) ? ball.z : p.goalWidth / 4
  const netY = clamp(num(rawY, p.goalHeight * 0.36), 0.24, p.goalHeight - 0.12)
  const netZ = clamp(num(rawZ, p.goalWidth / 4), -p.goalWidth / 2 + 0.2, p.goalWidth / 2 - 0.2)
  const bx = num(ball?.x, NaN), by = num(ball?.y, NaN), bz = num(ball?.z, NaN)
  const inGoal = Number.isFinite(bx) && Number.isFinite(by) && Number.isFinite(bz) &&
    side * bx > p.halfLength - 0.35 && Math.abs(bz) <= p.goalWidth / 2 + 0.35 && by <= p.goalHeight + 0.25
  if (inGoal) {
    const along = clamp(side * bx, p.halfLength + 0.1, p.halfLength + p.goalDepth + 0.35)
    return {
      x: side * along,
      y: clamp(by, 0.2, p.goalHeight),
      z: clamp(bz, -p.goalWidth / 2 - 0.2, p.goalWidth / 2 + 0.2),
    }
  }
  return { x: side * (p.halfLength + Math.min(p.goalDepth * 0.35, 0.55)), y: netY, z: netZ }
}

function impactShot(scene: GoalCameraScene, t: number, p: ReturnType<typeof bounds>) {
  const side: 1 | -1 = scene.goalSide < 0 ? -1 : 1
  const impact = scene.netImpact
  const hasNet = !!impact && Number.isFinite(impact.speed) && impact.speed > 0
  // Push in faster than the full beat so the ball is already the focal subject in the first frames.
  const push = smooth(clamp(t / 0.62, 0, 1))
  const point = impactPoint(scene)
  // Pitch-side close-up close to the goal line, tracking the actual ball/impact spot; never behind the net.
  const dist = lerp(IMPACT_DISTANCE.start, IMPACT_DISTANCE.push, push)
  const cameraDepth = p.halfLength - dist
  const cameraX = side * cameraDepth
  const targetDepth = side * point.x
  // The goal on `side` is defended by team -side (-1 for +X, +1 for -X). Frame the ball so the
  // keeper stands to one side of the sightline: pick the side of the ball away from the keeper and
  // add just enough offset to keep the keeper out of the camera-to-impact line.
  const defending = -side
  const keeper = (scene.keepers ?? []).find(k => {
    const team = k.team < 0 ? -1 : 1
    if (team !== defending) return false
    const depth = side * num(k.x, 0)
    return depth > p.halfLength - IMPACT_KEEPER_RANGE && depth < p.halfLength + 0.6
  })
  const keeperZ = keeper ? num(keeper.z, 0) : 0
  const away = point.z - keeperZ
  const dirZ = Math.abs(away) < 1e-9 ? (point.z >= 0 ? 1 : -1) : Math.sign(away)
  let offset = lerp(IMPACT_OFFSET.start, IMPACT_OFFSET.push, push)
  if (keeper) {
    const keeperDepth = side * num(keeper.x, 0)
    const along = targetDepth - cameraDepth
    if (keeperDepth > cameraDepth && keeperDepth < targetDepth && along > 0.001) {
      const needed = keeperClearOffset(along, targetDepth - keeperDepth, Math.abs(away), IMPACT_KEEPER_CLEARANCE, IMPACT_OFFSET.max)
      if (needed > offset) offset = needed
    }
  }
  offset = clamp(offset, 0.3, IMPACT_OFFSET.max)
  const cameraZ = clamp(point.z + dirZ * offset, -p.halfWidth + 1.05, p.halfWidth - 1.05)
  const cameraY = lerp(1.48, 0.92, push)
  const speed = hasNet ? clamp(impact!.speed / 18, 0.25, 1.2) : 0.4
  const shake = 0.075 * Math.exp(-t * 6.2) * (0.55 + speed * 0.55)
  const sx = Math.sin(t * 67) * shake * side
  const sy = Math.sin(t * 73 + 1.1) * shake * 0.7
  const sz = Math.sin(t * 59 + 0.4) * shake * 0.8
  const position = {
    x: clamp(cameraX + sx, -p.halfLength + 0.85, p.halfLength - 0.85),
    y: Math.max(0.72, cameraY + sy),
    z: clamp(cameraZ + sz, -p.halfWidth + 0.9, p.halfWidth - 0.9),
  }
  const target = {
    x: point.x,
    y: clamp(point.y, 0.2, p.goalHeight + 0.1),
    z: point.z,
  }
  const zoom = lerp(1.22, 1.62, push)
  return { position, target, zoom, shake }
}

function heroShot(scene: GoalCameraScene, t: number, p: ReturnType<typeof bounds>, anchor: GoalCameraPoint & { fallback: boolean }) {
  const heroTime = Math.max(0, t - GOAL_CAMERA_IMPACT_DURATION)
  const drift = clamp(heroTime / Math.max(0.5, scene.duration - GOAL_CAMERA_IMPACT_DURATION), 0, 1)
  // Look from the pitch-centre side of the scorer so the backdrop stays inside the pitch/neighbourhood.
  let dx = -anchor.x, dz = -anchor.z
  const length = Math.hypot(dx, dz)
  if (length < 1.4) { dx = 0; dz = 1; } else { dx /= length; dz /= length }
  const distance = lerp(4.15, 3.55, smooth(drift))
  const camera = {
    x: clamp(anchor.x + dx * distance, -p.halfLength + 1.05, p.halfLength - 1.05),
    y: anchor.fallback ? 1.7 : 1.42,
    z: clamp(anchor.z + dz * distance, -p.halfWidth + 1.0, p.halfWidth - 1.0),
  }
  const target = {
    x: anchor.x + dx * 0.12,
    y: anchor.fallback ? 0.75 : 1.04,
    z: anchor.z + dz * 0.12,
  }
  return { position: camera, target, zoom: lerp(1.34, 1.46, smooth(drift)), shake: 0 }
}

function idlePose(fov: number): GoalCameraPose {
  return {
    active: false,
    phase: 'idle',
    position: { x: CAMERA_CONFIG.position.x, y: CAMERA_CONFIG.position.y, z: CAMERA_CONFIG.position.z },
    target: { x: CAMERA_CONFIG.target.x, y: CAMERA_CONFIG.target.y, z: CAMERA_CONFIG.target.z },
    zoom: 1,
    fov,
    progress: 0,
    blend: 1,
    shake: 0,
    anchor: { x: 0, z: 0, fallback: true },
  }
}

/** Pure goal-cinematic camera controller. Reads only its scene snapshot and never writes match state. */
export class GoalCamera {
  sample(scene: GoalCameraScene): GoalCameraPose {
    const fov = clamp(num(scene.fov, FOV), 20, 90)
    const duration = num(scene.duration, 0)
    const elapsed = num(scene.elapsed, 0)
    const anchor = celebrationSpot(scene)
    const progress = duration > 0 ? clamp(elapsed / duration, 0, 1) : 0
    if (scene.reducedMotion || duration <= 0 || elapsed < 0 || elapsed >= duration || !Number.isFinite(elapsed)) {
      return { ...idlePose(fov), anchor, progress }
    }
    const p = bounds(scene)
    const impactEnd = Math.min(GOAL_CAMERA_IMPACT_DURATION, duration)
    const returnStart = Math.max(impactEnd, duration - GOAL_CAMERA_RETURN_DURATION)
    const blend = duration > 0 ? smooth((elapsed - returnStart) / Math.max(0.001, duration - returnStart)) : 1
    let phase: 'impact' | 'hero' = 'impact'
    let position: GoalCameraVec
    let target: GoalCameraVec
    let zoom: number
    let shake = 0
    if (elapsed < impactEnd) {
      const shot = impactShot(scene, elapsed, p)
      position = shot.position
      target = shot.target
      zoom = shot.zoom
      shake = shot.shake
    } else {
      phase = 'hero'
      const settled = heroShot(scene, elapsed, p, anchor)
      // Travel quickly from the impact close-up to the hero framing, then drift gently.
      const atImpact = impactShot(scene, impactEnd, p)
      const move = smooth((elapsed - impactEnd) / Math.min(0.28, Math.max(0.05, duration - impactEnd)))
      position = {
        x: lerp(atImpact.position.x, settled.position.x, move),
        y: lerp(atImpact.position.y, settled.position.y, move),
        z: lerp(atImpact.position.z, settled.position.z, move),
      }
      target = {
        x: lerp(atImpact.target.x, settled.target.x, move),
        y: lerp(atImpact.target.y, settled.target.y, move),
        z: lerp(atImpact.target.z, settled.target.z, move),
      }
      zoom = lerp(atImpact.zoom, settled.zoom, move)
      shake = atImpact.shake * (1 - move)
    }
    // Guarantee finite, grounded, in-scene values even with partial test scenes.
    const safePosition = {
      x: clamp(num(position.x, 0), -p.halfLength + 0.85, p.halfLength - 0.85),
      y: clamp(num(position.y, 1.2), 0.7, 12),
      z: clamp(num(position.z, 0), -p.halfWidth + 0.9, p.halfWidth - 0.9),
    }
    const safeTarget = {
      x: clamp(num(target.x, 0), -(p.halfLength + p.goalDepth + 1), p.halfLength + p.goalDepth + 1),
      y: clamp(num(target.y, 0.5), 0.1, p.goalHeight + 2),
      z: clamp(num(target.z, 0), -(p.halfWidth + 1), p.halfWidth + 1),
    }
    return {
      active: true,
      phase,
      position: safePosition,
      target: safeTarget,
      zoom: clamp(num(zoom, 1.2), 0.8, 2.4),
      fov,
      progress,
      blend: clamp(num(blend, 0), 0, 1),
      shake: Math.max(0, num(shake, 0)),
      anchor,
    }
  }
}
