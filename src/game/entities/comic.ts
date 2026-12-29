import * as THREE from 'three'

export const INK = new THREE.Color('#35170F')
const WHITE = new THREE.Color('#ffffff')

/**
 * Flat shapes with an ink edge, in the XY plane. All ink is listed before all fill, so it needs no depth test.
 * Vertex colours are ink or white: a material or instance colour tints the fill and leaves the ink dark.
 */
function inked(ink: THREE.BufferGeometry[], fill: THREE.BufferGeometry[]) {
  const position: number[] = [], color: number[] = []
  for (const [parts, tint] of [[ink, INK], [fill, WHITE]] as const) {
    for (const part of parts) {
      const flat = part.index ? part.toNonIndexed() : part
      position.push(...flat.getAttribute('position').array)
      for (let i = flat.getAttribute('position').count; i > 0; i--) color.push(tint.r, tint.g, tint.b)
    }
  }
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    .setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
}

/** A thin straight tick along `angle`, from radius r0 to a sharp tip at r1. */
function tick(angle: number, r0: number, r1: number, half: number, edge: number) {
  const x = Math.cos(angle), y = Math.sin(angle)
  const at = (r: number, side: number) => [x * r - y * side, y * r + x * side]
  const belly = r0 + (r1 - r0) * 0.25
  const inner = at(r0 - edge, 0), left = at(belly, half + edge), right = at(belly, -half - edge), tip = at(r1 + edge * 3, 0)
  return triangle(inner, right, left, left, right, tip)
}

/** Each tick is [angle, inner radius, outer radius, half width]. */
const ticks = (list: number[][]) => inked(
  list.map(([angle, r0, r1, half]) => tick(angle, r0, r1, half, 0.022)),
  list.map(([angle, r0, r1, half]) => tick(angle, r0, r1, half, 0)),
)

/** A hit: uneven ticks all round an empty middle, so whatever was hit stays visible. Outer radius about 1. */
export function burstGeometry() {
  return ticks([[0.15, 0.66, 1.15, 0.085], [0.8, 0.72, 0.98, 0.06], [1.75, 0.62, 1.25, 0.09], [2.5, 0.74, 1.02, 0.06],
    [3.35, 0.64, 1.1, 0.085], [4.3, 0.7, 0.95, 0.06], [4.85, 0.62, 1.2, 0.085], [5.65, 0.72, 1, 0.07]])
}

/** The spray of a hard shot: a fan of ticks towards -x, so turn +x along the ball's flight. It leans to +angle, away from the head. */
export function sprayGeometry() {
  return ticks([[-0.3, 0.8, 1.2, 0.055], [-0.06, 0.74, 1.6, 0.085], [0.17, 0.9, 1.3, 0.055], [0.38, 0.76, 1.55, 0.08],
    [0.62, 0.86, 1.25, 0.05], [0.82, 0.78, 1.1, 0.045]].map(([angle, ...rest]) => [Math.PI + angle, ...rest]))
}

const triangle = (...points: number[][]) => new THREE.BufferGeometry()
  .setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(([x, y]) => [x, y, 0]), 3))

/** A puff of dust: a few overlapping discs. About radius 1. */
export function puffGeometry() {
  const discs = [[0, 0.1, 0.6], [-0.55, -0.1, 0.42], [0.55, -0.08, 0.45], [0.2, 0.45, 0.4], [-0.3, 0.38, 0.36]]
  const at = (edge: number) => discs.map(([x, y, r]) => new THREE.CircleGeometry(r + edge, 14).translate(x, y, 0))
  return inked(at(0.11), at(0))
}
