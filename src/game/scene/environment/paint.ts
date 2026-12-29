import * as THREE from 'three'
import { toon } from '../toon'
import { random } from './Turf'

/**
 * The three painted atlases of the neighbourhood: façades (lit), cut-outs with holes (leaves, iron, cloth)
 * and hand-lettered signs. `createEnvAssets` paints them; every prop shares these three materials.
 */
export const FACADE = toon({})
export const CUT = new THREE.MeshBasicMaterial({ alphaTest: 0.5, side: THREE.DoubleSide })
export const SIGN = new THREE.MeshBasicMaterial()

export type Rect = readonly [x: number, y: number, width: number, height: number]
export type Ctx = CanvasRenderingContext2D
export const INK = '#4A2318'

export function atlas(size: number, draw: (ctx: Ctx, next: () => number) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  draw(canvas.getContext('2d')!, random(97))
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** Moves a geometry's 0..1 texture coordinates (of some of its corners) into a pixel rectangle of an atlas. */
export function mapRect(geometry: THREE.BufferGeometry, [x, y, w, h]: Rect, size: number, from = 0, count = Infinity) {
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute
  // Two texels in from the edges, so neighbouring cells do not bleed in.
  for (let i = from; i < Math.min(uv.count, from + count); i++) {
    uv.setXY(i, (x + 2 + uv.getX(i) * (w - 4)) / size, 1 - (y + 2 + (1 - uv.getY(i)) * (h - 4)) / size)
  }
  return geometry
}

/** A unit plane that shows one rectangle of an atlas, made once per rectangle. */
export function cellPlane(rect: Rect, size: number) {
  const key = `${rect} ${size}`
  let plane = planes.get(key)
  if (!plane) planes.set(key, plane = mapRect(new THREE.PlaneGeometry(1, 1), rect, size))
  return plane
}
const planes = new Map<string, THREE.BufferGeometry>()

/** A hand-drawn line: the same path, wandering a little. */
export function stroke(ctx: Ctx, next: () => number, points: number[], width: number, color: string, wander = width * 0.5, close = false) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(points[0], points[1])
  const n = points.length / 2 + (close ? 1 : 0)
  for (let i = 1; i < n; i++) {
    const a = ((i - 1) * 2) % points.length, b = (i * 2) % points.length
    ctx.quadraticCurveTo(
      (points[a] + points[b]) / 2 + (next() - 0.5) * wander * 3, (points[a + 1] + points[b + 1]) / 2 + (next() - 0.5) * wander * 3,
      points[b], points[b + 1],
    )
  }
  ctx.stroke()
}

/** A filled rectangle with a hand-drawn outline. */
export function box(ctx: Ctx, next: () => number, x: number, y: number, w: number, h: number, fill: string, line = 0, color = INK) {
  ctx.fillStyle = fill
  ctx.fillRect(x, y, w, h)
  if (line) stroke(ctx, next, [x, y, x + w, y, x + w, y + h, x, y + h], line, color, line * 0.6, true)
}

/** A soft round patch of paint. */
export function soft(ctx: Ctx, x: number, y: number, rx: number, ry: number, rgb: string, alpha: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(rx, ry)
  const g = ctx.createRadialGradient(0, 0, 0.15, 0, 0, 1)
  g.addColorStop(0, `rgba(${rgb},${alpha})`)
  g.addColorStop(1, `rgba(${rgb},0)`)
  ctx.fillStyle = g
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}
