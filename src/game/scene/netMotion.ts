import { BALL_CONFIG } from '../core/AssetConfig'

/** Net tuning, in metres and seconds: a pocket around the real ball plus a travelling ripple. */
export const NET_MOTION = {
  /** Strongest ripple displacement along the net normal (metres). */
  maxRipple: 0.42,
  /** How fast the wave front spreads across the net plane (metres per second). */
  waveSpeed: 5.2,
  /** Temporal angular frequency of the ripple (radians per second). */
  waveFrequency: 21,
  /** Exponential decay of the ripple envelope (per second). */
  waveDecay: 3.2,
  /** Spatial decay of the ripple away from the impact spot (per metre). */
  waveSpread: 0.55,
  /** Phase shift per metre away from the impact spot (radians per metre). */
  wavePhaseShift: 2.1,
  /** Gaussian radius of the pocket around the ball on the back net (metres). */
  pocketSigma: 0.38,
  /** Largest pocket bulge along the net normal (metres). */
  pocketMax: 0.72,
  /** Hard clamp on total outward pocket + ripple excursion (metres). */
  maxOutward: 0.88,
  /** Hard clamp on total inward ripple excursion (metres). */
  maxInward: 0.35,
  /** In-plane sway amplitude as a fraction of the normal ripple. */
  planeRatio: 0.36,
} as const

export interface NetMesh {
  /** Rest positions for every vertex (back panel first): x, y, z per vertex. */
  base: Float32Array
  /** Triangle vertex indices (three per triangle). */
  indices: number[]
  /** Number of triangles in `indices`. */
  triangleCount: number
  /** Number of leading vertices that belong to the deformable back panel. */
  backVertexCount: number
  /** Back-panel rest coordinates used to evaluate the ripple field. */
  zPlane: Float32Array
  yPlane: Float32Array
  /** 0 = pinned to the frame, 1 = free panel interior. */
  weight: Float32Array
}

export interface NetBall {
  x: number
  y: number
  z: number
}

export interface NetImpact {
  y: number
  z: number
  speed: number
  delay: number
}

export interface NetMotionInput {
  /** Seconds since the goal result started (paused time excluded). */
  elapsed: number
  side: -1 | 1
  halfLength: number
  goalDepth: number
  halfGoal: number
  backTop: number
  ball: NetBall
  impact?: NetImpact | null
  /** Ball radius for the pocket stretch; defaults to `BALL_CONFIG.radius`. */
  radius?: number
}

const smooth01 = (value: number) => {
  const t = Math.min(1, Math.max(0, value))
  return t * t * (3 - 2 * t)
}

const clampValue = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Procedural ribbon-quad net covering back, roof and sides (local +X points outward from the goal line). */
export function buildNetMesh(width: number, height: number, depth: number): NetMesh {
  const half = width / 2
  const backTop = height * 0.9
  const stepsZ = Math.max(8, Math.min(24, Math.round(width / 0.2)))
  const stepsY = Math.max(5, Math.min(12, Math.round(backTop / 0.19)))
  const stepsX = Math.max(4, Math.round(depth / 0.25))
  const halfStrand = Math.min(0.026, Math.max(0.012, (width / stepsZ) * 0.11)) / 2

  const base: number[] = []
  const zPlane: number[] = []
  const yPlane: number[] = []
  const weight: number[] = []
  const indices: number[] = []

  // The back panel is pinned to the frame at its edges and free in the middle.
  const pin = (y: number, z: number) => Math.min(
    smooth01((half - Math.abs(z)) / 0.16),
    smooth01(y / 0.1),
    smooth01((backTop - y) / 0.1),
  )
  type Point = readonly [number, number, number]
  const quad = (p0: Point, p1: Point, p2: Point, p3: Point, deformable: boolean) => {
    const start = base.length / 3
    for (const p of [p0, p1, p2, p3]) {
      base.push(p[0], p[1], p[2])
      zPlane.push(deformable ? p[2] : 0)
      yPlane.push(deformable ? p[1] : 0)
      weight.push(deformable ? pin(p[1], p[2]) : 0)
    }
    indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3)
  }

  // Back panel: x = depth, strands along Z and Y, split at every crossing so only the pocket moves.
  for (let j = 0; j <= stepsY; j++) {
    const y = (backTop * j) / stepsY
    for (let i = 0; i < stepsZ; i++) {
      const z0 = -half + (width * i) / stepsZ
      const z1 = -half + (width * (i + 1)) / stepsZ
      quad(
        [depth, y + halfStrand, z0],
        [depth, y - halfStrand, z0],
        [depth, y + halfStrand, z1],
        [depth, y - halfStrand, z1],
        true,
      )
    }
  }
  for (let i = 0; i <= stepsZ; i++) {
    const z = -half + (width * i) / stepsZ
    for (let j = 0; j < stepsY; j++) {
      const y0 = (backTop * j) / stepsY
      const y1 = (backTop * (j + 1)) / stepsY
      quad(
        [depth, y0, z + halfStrand],
        [depth, y0, z - halfStrand],
        [depth, y1, z + halfStrand],
        [depth, y1, z - halfStrand],
        true,
      )
    }
  }
  const backVertexCount = base.length / 3

  // Roof from the front crossbar down to the back top bar; kept rigid and attached to the pinned edges.
  const slopeX = depth
  const slopeY = backTop - height
  const slopeLength = Math.hypot(slopeX, slopeY)
  const normalX = -slopeY / slopeLength
  const normalY = slopeX / slopeLength
  const roofPoint = (t: number, z: number): Point => [slopeX * t, height + slopeY * t, z]
  for (let i = 0; i <= stepsX; i++) {
    const t = i / stepsX
    for (let k = 0; k < stepsZ; k++) {
      const z0 = -half + (width * k) / stepsZ
      const z1 = -half + (width * (k + 1)) / stepsZ
      const a = roofPoint(t, z0)
      const b = roofPoint(t, z1)
      quad(
        [a[0] + normalX * halfStrand, a[1] + normalY * halfStrand, z0],
        [a[0] - normalX * halfStrand, a[1] - normalY * halfStrand, z0],
        [b[0] + normalX * halfStrand, b[1] + normalY * halfStrand, z1],
        [b[0] - normalX * halfStrand, b[1] - normalY * halfStrand, z1],
        false,
      )
    }
  }
  for (let k = 0; k <= stepsZ; k++) {
    const z = -half + (width * k) / stepsZ
    for (let i = 0; i < stepsX; i++) {
      const a = roofPoint(i / stepsX, z)
      const b = roofPoint((i + 1) / stepsX, z)
      quad(
        [a[0], a[1], z + halfStrand],
        [a[0], a[1], z - halfStrand],
        [b[0], b[1], z + halfStrand],
        [b[0], b[1], z - halfStrand],
        false,
      )
    }
  }

  // Sides at z = +-half: vertical strands and slanted strands from the front post to the back post.
  for (const zSide of [-half, half]) {
    for (let i = 0; i <= stepsX; i++) {
      const t = i / stepsX
      const x = slopeX * t
      const top = height + slopeY * t
      for (let j = 0; j < stepsY; j++) {
        const y0 = (top * j) / stepsY
        const y1 = (top * (j + 1)) / stepsY
        quad(
          [x + halfStrand, y0, zSide],
          [x - halfStrand, y0, zSide],
          [x + halfStrand, y1, zSide],
          [x - halfStrand, y1, zSide],
          false,
        )
      }
    }
    for (let j = 0; j <= stepsY; j++) {
      const f = j / stepsY
      for (let i = 0; i < stepsX; i++) {
        const t0 = i / stepsX
        const t1 = (i + 1) / stepsX
        const a: Point = [slopeX * t0, f * (height + slopeY * t0), zSide]
        const b: Point = [slopeX * t1, f * (height + slopeY * t1), zSide]
        quad(
          [a[0] + normalX * halfStrand, a[1] + normalY * halfStrand, zSide],
          [a[0] - normalX * halfStrand, a[1] - normalY * halfStrand, zSide],
          [b[0] + normalX * halfStrand, b[1] + normalY * halfStrand, zSide],
          [b[0] - normalX * halfStrand, b[1] - normalY * halfStrand, zSide],
          false,
        )
      }
    }
  }

  return {
    base: new Float32Array(base),
    indices,
    triangleCount: indices.length / 3,
    backVertexCount,
    zPlane: new Float32Array(zPlane.slice(0, backVertexCount)),
    yPlane: new Float32Array(yPlane.slice(0, backVertexCount)),
    weight: new Float32Array(weight.slice(0, backVertexCount)),
  }
}

/**
 * Write the deformed net vertex positions into `positions` (same layout as `mesh.base`).
 * Only the leading back-panel vertices are touched; roof and side vertices stay at rest.
 */
export function deformNetMesh(mesh: NetMesh, positions: Float32Array, input: NetMotionInput): void {
  const { side, halfLength, goalDepth, halfGoal, backTop } = input
  const radius = input.radius ?? BALL_CONFIG.radius
  const hit = input.impact
  const ball = input.ball
  const hitZ = clampValue(hit && Number.isFinite(hit.z) ? hit.z : 0, -halfGoal + 0.05, halfGoal - 0.05)
  const hitY = clampValue(hit && Number.isFinite(hit.y) ? hit.y : backTop * 0.4, 0.05, backTop - 0.05)
  const speed = hit && Number.isFinite(hit.speed) ? Math.max(0, hit.speed) : 0
  const delay = hit && Number.isFinite(hit.delay) ? Math.max(0, hit.delay) : 0
  const elapsed = Number.isFinite(input.elapsed) ? input.elapsed : 0
  const t = Math.max(0, elapsed - delay)
  const amplitude = Math.min(NET_MOTION.maxRipple, speed * 0.05)
  const ballX = Number.isFinite(ball.x) ? ball.x : 0
  const stretch = Math.max(0, side * ballX - halfLength - goalDepth + radius)
  const pocket = Math.min(NET_MOTION.pocketMax, stretch)
  const ballZ = clampValue(Number.isFinite(ball.z) ? ball.z : 0, -halfGoal + 0.05, halfGoal - 0.05)
  const ballY = clampValue(Number.isFinite(ball.y) ? ball.y : 0.3, 0.05, backTop - 0.05)
  const { base, zPlane, yPlane, weight, backVertexCount } = mesh
  const pocketFalloff = 1 / (2 * NET_MOTION.pocketSigma * NET_MOTION.pocketSigma)
  for (let i = 0; i < backVertexCount; i++) {
    const w = weight[i]
    const baseIndex = i * 3
    if (w <= 0) {
      positions[baseIndex] = base[baseIndex]
      positions[baseIndex + 1] = base[baseIndex + 1]
      positions[baseIndex + 2] = base[baseIndex + 2]
      continue
    }
    const z = zPlane[i]
    const y = yPlane[i]
    // Bulge: the back net wraps around the real ball while it pushes into the goal.
    let offset = 0
    if (pocket > 0) {
      const bz = z - ballZ
      const by = y - ballY
      offset += pocket * Math.exp(-(bz * bz + by * by) * pocketFalloff)
    }
    // Ripple: a wave front that spreads across the net plane from the predicted impact spot,
    // pushing the net outward and swaying it in-plane so the motion reads from the goal camera.
    let plane = 0
    let rz = 0
    let ry = 0
    if (amplitude > 0 && t > 0) {
      const hz = z - hitZ
      const hy = y - hitY
      const distance = Math.hypot(hz, hy)
      const local = t - distance / NET_MOTION.waveSpeed
      if (local > 0) {
        const envelope = Math.exp(-NET_MOTION.waveDecay * local)
        if (envelope > 0.002) {
          const phase = local * NET_MOTION.waveFrequency - distance * NET_MOTION.wavePhaseShift
          const falloff = Math.exp(-distance * NET_MOTION.waveSpread)
          offset += amplitude * Math.sin(phase) * envelope * falloff
          plane = amplitude * NET_MOTION.planeRatio * Math.cos(phase) * envelope * falloff
          if (distance > 0.02) {
            rz = hz / distance
            ry = hy / distance
          }
        }
      }
    }
    const clamped = Math.min(NET_MOTION.maxOutward, Math.max(-NET_MOTION.maxInward, offset))
    positions[baseIndex] = base[baseIndex] + clamped * w
    positions[baseIndex + 1] = base[baseIndex + 1] + plane * ry * w
    positions[baseIndex + 2] = base[baseIndex + 2] + plane * rz * w
  }
}

/** Restore every back-panel vertex to its rest position (roof and sides are never moved). */
export function resetNetMesh(mesh: NetMesh, positions: Float32Array): void {
  const count = mesh.backVertexCount * 3
  positions.set(mesh.base.subarray(0, count))
}
