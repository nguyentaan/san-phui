import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { TimeOfDay } from '../../../shared/types/game'
import { INK, stroke, type Ctx } from './paint'
import { random } from './Turf'

function texture(width: number, height: number, draw: (ctx: Ctx, next: () => number) => void) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  draw(canvas.getContext('2d')!, random(59))
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

/** One quiet nocturnal cloud with a blue-violet body and soft moonlit crown. */
function cloud(ctx: Ctx, next: () => number, cx: number, base: number, r: number, day: boolean) {
  const puffs = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8 * 2 - 1, size = r * (0.34 + 0.4 * (1 - t * t) + next() * 0.16)
    return [cx + t * r * 1.7, base - size * (0.55 + (1 - t * t) * 0.6 + next() * 0.25), size]
  })
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, ctx.canvas.width, base)
  ctx.clip()
  const tones = day ? [['#B7B2E6', 0, 0, 1], ['#F7DCC4', -0.07, -0.13, 0.9], ['#FFF6E4', -0.16, -0.27, 0.68]] as const : [['#242C4B', 0, 0, 1], ['#343C60', -0.07, -0.13, 0.9], ['#414A6A', -0.16, -0.27, 0.68]] as const
  for (const [color, dx, dy, scale] of tones) {
    ctx.fillStyle = color
    ctx.beginPath()
    for (const [x, y, s] of puffs) {
      ctx.moveTo(x + dx * s + s * scale, y + dy * s)
      ctx.arc(x + dx * s, y + dy * s, s * scale, 0, Math.PI * 2)
    }
    ctx.fill()
  }
  ctx.restore()
}

/** Stars and quiet painted clouds far behind the houses. No extra geometry or frame updates. */
export function Backdrop({ timeOfDay }: { timeOfDay: TimeOfDay }) {
  const day = timeOfDay === 'day'
  const material = useMemo(() => new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, fog: false,
    // 12.8 pixels per metre; the camera's horizon is 70 pixels above the bottom.
    map: texture(2048, 460, (ctx, next) => {
      // Sparse stars in the visible sky band. The deterministic seed avoids flicker.
      for (let i = 0; !day && i < 105; i++) {
        const x = next() * 2048, y = 20 + next() * 310, r = 0.5 + next() * 1.2
        ctx.fillStyle = `rgba(205,220,255,${0.2 + next() * 0.55})`
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fill()
      }
      for (let i = 0; i < 12; i++) cloud(ctx, next, 60 + i * 176 + next() * 70, 352 - next() * 30 - (i % 3) * 12, (day ? 30 + next() * 22 + (i % 2) * 14 : 20 + next() * 15 + (i % 2) * 10), day)
      // Higher ones for upright phones, which see further up.
      for (let i = 0; i < 6; i++) cloud(ctx, next, 150 + i * 350 + next() * 90, 150 + (i % 2) * 60, 26 + next() * 20, day)
    }),
  }), [day])
  return (
    <mesh material={material} position={[0, 18, -70]} renderOrder={-9}>
      <planeGeometry args={[160, 36]} />
    </mesh>
  )
}

/** The painting: the long mass for the top edge above, the corner bough below it. */
const ATLAS = { width: 1792, height: 520 }
/** Where the corner bough starts: a few clear rows below the mass, so mipmaps do not bleed one into the other. */
const CORNER = 264

/** Paints inside its own cell only: leaves that spilled into the other one would float in the sky there. */
function cell(ctx: Ctx, top: number, draw: () => void) {
  ctx.save()
  ctx.translate(0, top)
  ctx.beginPath()
  ctx.rect(0, 0, ATLAS.width, 256)
  ctx.clip()
  draw()
  ctx.restore()
}

/** A branch with leaves: each with a dark rim, one of three greens and a pale rib, so it reads as a leaf. */
function foliage(ctx: Ctx, next: () => number, leaves: number[][], branches: Array<[number, number[]]>) {
  const leaf = (x: number, y: number, size: number, angle: number, color: string) => {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(-size, 0)
    ctx.quadraticCurveTo(-size * 0.2, -size * 0.75, size * 1.15, 0)
    ctx.quadraticCurveTo(-size * 0.2, size * 0.75, -size, 0)
    ctx.fill()
    ctx.restore()
  }
  for (const [width, points] of branches) {
    stroke(ctx, next, points, width + 5, INK, 2)
    stroke(ctx, next, points, width, '#8A5A38', 2)
  }
  for (const [x, y, s, a] of leaves) {
    leaf(x, y, s + 3.5, a, '#132E20')
    leaf(x, y, s, a, ['#22553A', '#2C6A3C', '#3D8240', '#5C9E42'][Math.floor(next() * next() * 4)])
    stroke(ctx, next, [x - Math.cos(a) * s * 0.6, y - Math.sin(a) * s * 0.6, x + Math.cos(a) * s * 0.7, y + Math.sin(a) * s * 0.7], 2, 'rgba(190,225,120,0.45)', 1)
  }
}

/** Leaves scattered round a point: x, y, reach. */
const clump = (next: () => number, [x, y, reach]: number[], size: number) => Array.from({ length: Math.round(reach * 0.34) }, () => {
  const a = next() * Math.PI * 2, far = Math.sqrt(next()) * reach
  return [x + Math.cos(a) * far * 1.25, y + Math.sin(a) * far * 0.65, size + next() * 9, 1.57 + (next() - 0.5) * 2.2]
})

/** A twig from a branch to a tip, with leaves in pairs along it. */
function twig(ctx: Ctx, next: () => number, [x, y, tx, ty]: number[], leaves: number[][]) {
  stroke(ctx, next, [x, y, (x + tx) / 2 + 14, (y + ty) / 2, tx, ty], 5, INK, 2)
  for (let t = 0.3; t <= 1.01; t += 0.175) {
    const px = (1 - t) * x + t * tx + 14 * Math.sin(Math.PI * t), py = (1 - t) * y + t * ty
    for (const side of t > 0.95 ? [0] : [-1, 1]) leaves.push([px + side * 17, py + 6, 17 + next() * 7, 1.57 - side * (0.7 + next() * 0.4)])
  }
}

/**
 * The mass along the top: one long branch from the right, a fringe over the whole width, and hanging clumps that leave
 * gaps of sky. Heavy right of the middle, thin under the title in the middle, joined to the corners at both ends.
 */
function canopy(ctx: Ctx, next: () => number) {
  const fringe = Array.from({ length: 30 }, (_, i) => [i * 62, -10 + next() * 12, 30 + next() * 12])
  const hanging = [
    [40, 60, 56], [330, 62, 40],
    [1100, 75, 52], [1240, 60, 62], [1370, 110, 46], [1520, 50, 54], [1750, 70, 60],
  ]
  const leaves = [...fringe, ...hanging].flatMap(spot => clump(next, spot, 15))
  for (const spot of [[300, 30, 330, 180], [520, 35, 505, 112], [930, 40, 895, 140], [1180, 70, 1160, 210], [1420, 65, 1450, 214], [1610, 50, 1585, 170]]) {
    twig(ctx, next, spot, leaves)
  }
  // The ends are in mid air on a wide screen, so no leaf or branch may be cut off there.
  for (const leaf of leaves) leaf[0] = Math.min(ATLAS.width - 36, Math.max(36, leaf[0]))
  foliage(ctx, next, leaves, [
    [17, [1750, 30, 1520, 62, 1250, 52, 1010, 62, 780, 26]],
    [10, [1420, 56, 1340, 108, 1215, 140]],
    [9, [44, 44, 190, 58, 390, 62, 560, 30]],
  ])
}

/** The bough of a corner, painted from the upper left: a thick canopy and twigs hanging from it. */
function bough(ctx: Ctx, next: () => number) {
  const leaves = [[20, 10, 80], [105, 0, 70], [190, -6, 56], [270, -4, 40], [340, -8, 30], [20, 80, 46]].flatMap(spot => clump(next, spot, 16))
  for (const spot of [[60, 40, 30, 214], [105, 40, 128, 178], [180, 25, 205, 120], [262, 15, 300, 92], [350, 0, 405, 52], [20, 90, 70, 180]]) twig(ctx, next, spot, leaves)
  foliage(ctx, next, leaves, [[9, [0, 22, 120, 34, 260, 14, 380, -4]]])
}

/**
 * Width and height in half screen heights; `x` is the screen edge or a place along the top, from -1 to 1;
 * `cell` is the painting's left, top, width and height in the atlas.
 */
const BOUGHS = [
  { x: 0.03, width: 2.1, height: 0.3, mirror: false, cell: [0, 0, 1792, 256] },
  { x: -1, width: 0.76, height: 0.3, mirror: false, cell: [0, CORNER, 512, 256] },
  { x: 1, width: 0.66, height: 0.28, mirror: true, cell: [0, CORNER, 512, 256] },
]

/**
 * Leaves of near-side trees framing the top of the picture. They are placed on the screen, not in the street, so they
 * stay within the top 15% (0.3 of the two half heights) at every camera position and never cover the pitch.
 */
export function Boughs() {
  const { geometry, material, uniforms: initial } = useMemo(() => {
    const geometry = new THREE.BufferGeometry()
    const position: number[] = [], uv: number[] = [], hang: number[] = [], index: number[] = []
    BOUGHS.forEach(({ x, width, height, mirror, cell: [left, top, w, h] }, i) => {
      const from = x === 1 ? -width : x === -1 ? 0 : -width / 2
      // The third component is the anchor along the top edge.
      for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        position.push(from + u * width, (v - 1) * height, x)
        hang.push(1 - v)
        uv.push((left + (mirror ? 1 - u : u) * w) / ATLAS.width, 1 - (top + (1 - v) * h) / ATLAS.height)
      }
      index.push(...[0, 1, 2, 2, 1, 3].map(k => i * 4 + k))
    })
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geometry.setAttribute('hang', new THREE.Float32BufferAttribute(hang, 1))
    geometry.setIndex(index)
    const uniforms = { aspect: { value: 1.6 }, time: { value: 0 } }
    const material = new THREE.MeshBasicMaterial({ map: texture(ATLAS.width, ATLAS.height, (ctx, next) => {
      cell(ctx, 0, () => canopy(ctx, next))
      cell(ctx, CORNER, () => bough(ctx, next))
    }), alphaTest: 0.5, transparent: true, depthTest: false, depthWrite: false, fog: false })
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms)
      // Narrow screens get smaller boughs. Only the hanging tips sway.
      shader.vertexShader = 'uniform float aspect;\nuniform float time;\nattribute float hang;\n' + shader.vertexShader.replace('#include <project_vertex>', `
        float fit = min(1.0, aspect * 0.9);
        float sway = sin(time * 0.9 + position.z * 3.0) * 0.008 * hang;
        gl_Position = vec4(position.z + (position.x * fit + sway) / aspect, 1.0 + position.y * fit, 0.0, 1.0);`)
    }
    return { geometry, material, uniforms }
  }, [])
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const uniforms = useRef(initial)
  useFrame(({ size, clock }) => {
    uniforms.current.aspect.value = size.width / size.height
    if (!still) uniforms.current.time.value = clock.elapsedTime
  })
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={10} />
}
