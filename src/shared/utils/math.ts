import type { Vec2 } from '../types/game'

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function clampToPitch(position: Vec2, halfLength: number, halfWidth: number, radius: number): void {
  position.x = clamp(position.x, -halfLength + radius, halfLength - radius)
  position.z = clamp(position.z, -halfWidth + radius, halfWidth - radius)
}

export function normalize2D(x: number, z: number): Vec2 {
  const length = Math.hypot(x, z)
  if (length < 1e-5) return { x: 0, z: 0 }
  return { x: x / length, z: z / length }
}

export function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z)
}

/** The value that `share` of the list does not exceed. A share of 0.5 is the median. */
export function percentile(values: number[], share: number): number {
  const sorted = values.toSorted((a, b) => a - b)
  return sorted[Math.ceil(share * sorted.length) - 1]
}
