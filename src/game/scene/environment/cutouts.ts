import { atlas, CUT, INK, stroke, type Ctx, type Rect } from './paint'

export const SIZE = 1024

/** Everything with a ragged or pierced edge: painted on clear ground and cut out by the alpha test. */
export const CELLS = {
  crown: [0, 0, 256, 256],
  crownDark: [256, 0, 256, 256],
  crownLight: [512, 0, 256, 256],
  bougainvillea: [768, 0, 256, 256],
  bush: [0, 256, 256, 224],
  frond: [256, 256, 384, 192],
  banana: [640, 256, 192, 320],
  hanging: [832, 256, 192, 320],
  railing: [0, 480, 640, 128],
  railingBars: [0, 608, 640, 128],
  laundry: [0, 736, 640, 160],
  awnGreen: [0, 896, 256, 128],
  awnCoral: [256, 896, 256, 128],
  awnTeal: [512, 896, 256, 128],
  awnBlue: [768, 896, 256, 128],
  awnOrange: [768, 736, 256, 128],
  tuft: [640, 736, 128, 80],
  flowers: [640, 816, 128, 80],
} satisfies Record<string, Rect>

export type CutName = keyof typeof CELLS

function leaf(ctx: Ctx, x: number, y: number, length: number, angle: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y, length, length * 0.52, angle, 0, Math.PI * 2)
  ctx.fill()
}

/** A clump of leaves lit from the upper left: an ink rim, then shade, half light and sun, each smaller. */
function clump(ctx: Ctx, next: () => number, [x, y, w, h]: Rect, [dark, mid, light]: string[], size = 13) {
  const cx = x + w / 2, cy = y + h / 2, rx = w / 2 - size * 2, ry = h / 2 - size * 2
  const spots: Array<[number, number, number, number]> = []
  for (let i = 0; i < 230; i++) {
    const a = next() * Math.PI * 2, far = i < 70 ? 0.88 + next() * 0.14 : Math.sqrt(next()) * 0.86
    spots.push([cx + Math.cos(a) * far * rx, cy + Math.sin(a) * far * ry, size * (0.75 + next() * 0.6), a + next() - 0.5])
  }
  for (const [px, py, s, a] of spots) leaf(ctx, px, py, s + 3, a, INK)
  for (const [px, py, s, a] of spots) leaf(ctx, px, py, s, a, dark)
  for (const [px, py, s, a] of spots) {
    if ((px - cx) / rx * 0.5 + (py - cy) / ry < 0.3 + next() * 0.2) leaf(ctx, px - 3, py - 4, s * 0.8, a, mid)
  }
  for (const [px, py, s, a] of spots) {
    if ((px - cx) / rx * 0.6 + (py - cy) / ry < -0.45 + next() * 0.2 && next() < 0.7) leaf(ctx, px - 5, py - 6, s * 0.62, a, light)
  }
}

type Point = [number, number]
const curve = (from: Point, bend: Point, to: Point) => (t: number) => [0, 1].map(i => (1 - t) ** 2 * from[i] + 2 * t * (1 - t) * bend[i] + t * t * to[i]) as Point

/** A palm frond: separate pointed leaflets hanging from both sides of a curved rib. */
function frond(ctx: Ctx, next: () => number, from: Point, bend: Point, to: Point) {
  const at = curve(from, bend, to)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 17; i++) {
      const t = 0.04 + i / 18, [ax, ay] = at(t), [bx, by] = at(t + 0.035)
      const reach = 78 * Math.sin(Math.PI * (0.12 + t * 0.82)) * (0.85 + next() * 0.3)
      const tipX = bx + (to[0] > from[0] ? 1 : -1) * reach * 0.45, tipY = by + side * reach * 0.8 + reach * 0.25
      ctx.fillStyle = side < 0 ? '#5DA443' : '#2F7A3E'
      ctx.strokeStyle = INK
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(ax, ay)
      ctx.quadraticCurveTo((ax + tipX) / 2 - 4, (ay + tipY) / 2 + side * 16, tipX, tipY)
      ctx.quadraticCurveTo((bx + tipX) / 2 + 9, (by + tipY) / 2 - side * 4, bx + 5, by)
      ctx.stroke()
      ctx.fill()
    }
  }
  stroke(ctx, next, [...from, ...at(0.35), ...at(0.7), ...to], 7, '#C2D06A', 1)
}

/** A banana leaf: one broad blade with a torn edge, a pale rib and side veins. */
function banana(ctx: Ctx, next: () => number, [x, y, w, h]: Rect) {
  const at = curve([x + w / 2, y + h - 6], [x + w * 0.34, y + h * 0.45], [x + w * 0.62, y + 8])
  const edge = (side: number) => Array.from({ length: 13 }, (_, i): Point => {
    const t = i / 12, [px, py] = at(t)
    const reach = w * 0.4 * Math.sin(Math.PI * Math.min(0.97, 0.1 + t * 0.9)) * (i % 3 === 2 ? 0.78 : 1)
    return [px + side * reach, py + (i % 3 === 2 ? 12 : 0)]
  })
  for (const [side, color] of [[-1, '#72B348'], [1, '#4C9440']] as const) {
    const rim = edge(side)
    ctx.fillStyle = color
    ctx.strokeStyle = INK
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.moveTo(...at(0))
    for (const point of rim) ctx.lineTo(...point)
    for (let i = 10; i >= 0; i--) ctx.lineTo(...at(i / 10))
    ctx.stroke()
    ctx.fill()
    for (let i = 2; i < 11; i += 2) stroke(ctx, next, [...at(i / 12 - 0.06), rim[i][0] - side * 9, rim[i][1]], 3.5, 'rgba(25,80,40,0.5)', 2)
  }
  stroke(ctx, next, [...at(0), ...at(0.35), ...at(0.7), ...at(0.97)], 8, '#CFDC78', 1)
}

function iron(ctx: Ctx, next: () => number, [x, y, w, h]: Rect, flowers: boolean) {
  const color = '#34524C'
  stroke(ctx, next, [x + 6, y + 10, x + w - 6, y + 10], 13, color, 2)
  stroke(ctx, next, [x + 6, y + h - 9, x + w - 6, y + h - 9], 11, color, 2)
  const bays = flowers ? 8 : 16, bay = (w - 16) / bays
  for (let i = 0; i <= bays; i++) {
    const px = x + 8 + i * bay
    stroke(ctx, next, [px, y + 10, px, y + h - 9], 9, color, 1.5)
    if (!flowers || i === bays) continue
    const cx = px + bay / 2, cy = y + h / 2
    ctx.strokeStyle = color
    ctx.lineWidth = 6
    for (let p = 0; p < 4; p++) {
      ctx.beginPath()
      ctx.ellipse(cx + Math.cos(p * Math.PI / 2) * 18, cy + Math.sin(p * Math.PI / 2) * 20, 18, 12, p * Math.PI / 2, 0, Math.PI * 2)
      ctx.stroke()
    }
    stroke(ctx, next, [cx, y + 10, cx, cy - 36], 6, color, 1)
    stroke(ctx, next, [cx, cy + 36, cx, y + h - 9], 6, color, 1)
  }
}

/** Clothes on a line: shirts, shorts and a towel in washed-out colours. */
function laundry(ctx: Ctx, next: () => number, [x, y, w]: Rect) {
  stroke(ctx, next, [x + 4, y + 12, x + w / 2, y + 22, x + w - 4, y + 12], 5, '#4A3A38', 1)
  const colors = ['#F2EADB', '#F1B7A4', '#9FCBC4', '#F6D98C', '#C9B7DD', '#A9C4E4']
  let px = x + 16
  for (let i = 0; px < x + w - 110; i++) {
    const color = colors[(i * 5 + 1) % colors.length], top = y + 16 + Math.sin((px - x) / w * Math.PI) * 8
    const shape = i % 3 === 0 ? [0, 0, 24, -2, 66, -2, 90, 0, 112, 34, 88, 50, 74, 34, 76, 118, 16, 120, 16, 34, 2, 50, -20, 34]
      : i % 3 === 1 ? [0, 0, 78, 0, 90, 92, 52, 96, 40, 40, 28, 96, -8, 92]
        : [0, 0, 70, 0, 74, 126, -2, 130]
    ctx.fillStyle = color
    ctx.beginPath()
    for (let k = 0; k < shape.length; k += 2) ctx.lineTo(px + 14 + shape[k], top + shape[k + 1])
    ctx.closePath()
    ctx.fill()
    stroke(ctx, next, shape.map((v, k) => v + (k % 2 ? top : px + 14)), 4.5, INK, 1.5, true)
    stroke(ctx, next, [px + 40, top + 20, px + 34, top + 70], 8, 'rgba(90,60,110,0.22)', 6)
    px += i % 3 === 0 ? 156 : 120
  }
}

/** Striped awning cloth with a scalloped lower edge. */
function awning(ctx: Ctx, next: () => number, [x, y, w, h]: Rect, color: string) {
  const stripes = 8, sw = w / stripes
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? '#F4E8CF' : color
    ctx.beginPath()
    ctx.moveTo(x + i * sw, y)
    ctx.lineTo(x + (i + 1) * sw, y)
    ctx.lineTo(x + (i + 1) * sw, y + h * 0.7)
    ctx.quadraticCurveTo(x + (i + 0.5) * sw, y + h * 1.2, x + i * sw, y + h * 0.7)
    ctx.fill()
    stroke(ctx, next, [x + i * sw + 1, y + h * 0.7, x + (i + 0.5) * sw, y + h * 0.93, x + (i + 1) * sw - 1, y + h * 0.7], 4, INK, 1)
  }
  ctx.fillStyle = 'rgba(80,40,90,0.2)'
  ctx.fillRect(x, y + h * 0.55, w, h * 0.12)
  stroke(ctx, next, [x, y + 3, x + w, y + 3], 6, INK, 1)
}

/** A tuft of grass blades from one root, some of them carrying small wild flowers. */
function tuft(ctx: Ctx, next: () => number, [x, y, w, h]: Rect, flowers: boolean) {
  for (let i = 0; i < 22; i++) {
    const lean = (next() - 0.5) * w * 0.8, tall = h * (0.4 + next() * 0.45), root = x + w / 2 + lean * 0.3
    ctx.fillStyle = ['#2F7A34', '#4E9C3C', '#86BC42'][i % 3]
    ctx.beginPath()
    ctx.moveTo(root - 6, y + h - 2)
    ctx.quadraticCurveTo(root + lean * 0.3 - 3, y + h - tall * 0.8, x + w / 2 + lean, y + h - tall)
    ctx.quadraticCurveTo(root + lean * 0.3 + 6, y + h - tall * 0.6, root + 6, y + h - 2)
    ctx.fill()
  }
  if (!flowers) return
  for (let i = 0; i < 6; i++) {
    const px = x + 16 + i * (w - 32) / 5, py = y + 14 + next() * h * 0.4, color = ['#FFF3D6', '#F4A6C0', '#FFD55C', '#C9B4F0'][Math.floor(next() * 4)]
    stroke(ctx, next, [px, y + h - 4, px, py], 3, '#3C7A34', 1)
    for (let p = 0; p < 5; p++) leaf(ctx, px + Math.cos(p * 1.26) * 6, py + Math.sin(p * 1.26) * 6, 6, p * 1.26, color)
    leaf(ctx, px, py, 3.5, 0, '#E08A2C')
  }
}

/** Paints the cut-out atlas once; later calls keep the first one. */
export function paintCutouts() {
  CUT.map ??= atlas(SIZE, (ctx, next) => {
    const green = ['#2E7442', '#4E9C40', '#93C24C']
    clump(ctx, next, CELLS.crown, green)
    clump(ctx, next, CELLS.crownDark, ['#25603F', '#35804A', '#66A548'])
    clump(ctx, next, CELLS.crownLight, ['#41883F', '#74B043', '#B9D25C'])
    clump(ctx, next, CELLS.bougainvillea, ['#A63C74', '#D4578F', '#F092B4'], 11)
    clump(ctx, next, CELLS.bush, green, 15)

    const [fx, fy, fw, fh] = CELLS.frond
    frond(ctx, next, [fx + 6, fy + fh * 0.55], [fx + fw * 0.45, fy - 4], [fx + fw - 24, fy + fh * 0.6])
    banana(ctx, next, CELLS.banana)

    const [hx, hy, hw, hh] = CELLS.hanging
    for (const dx of [-48, 0, 48]) stroke(ctx, next, [hx + hw / 2, hy + 4, hx + hw / 2 + dx, hy + 92], 4, '#6A4A38', 1)
    ctx.fillStyle = '#C9764E'
    ctx.beginPath()
    ctx.moveTo(hx + 36, hy + 90)
    ctx.lineTo(hx + hw - 36, hy + 90)
    ctx.quadraticCurveTo(hx + hw / 2, hy + 178, hx + 36, hy + 90)
    ctx.fill()
    stroke(ctx, next, [hx + 36, hy + 90, hx + hw - 36, hy + 90, hx + hw / 2, hy + 140], 4, INK, 1, true)
    for (let v = 0; v < 6; v++) {
      let px = hx + 44 + v * 21
      const length = 90 + next() * 130
      for (let py = hy + 90; py < Math.min(hy + 90 + length, hy + hh - 10); py += 13) {
        px += (next() - 0.5) * 10
        leaf(ctx, px, py, 14, next() * 3, INK)
        leaf(ctx, px, py, 11, next() * 3, green[1 + (v % 2)])
      }
    }
    for (let i = 0; i < 26; i++) leaf(ctx, hx + 46 + next() * 100, hy + 76 + next() * 26, 14, next() * 3, green[Math.floor(next() * 3)])

    iron(ctx, next, CELLS.railing, true)
    iron(ctx, next, CELLS.railingBars, false)
    laundry(ctx, next, CELLS.laundry)
    awning(ctx, next, CELLS.awnGreen, '#4F9A78')
    awning(ctx, next, CELLS.awnCoral, '#DE8169')
    awning(ctx, next, CELLS.awnTeal, '#5C9C9A')
    awning(ctx, next, CELLS.awnBlue, '#6D97C4')
    awning(ctx, next, CELLS.awnOrange, '#E5A45C')
    tuft(ctx, next, CELLS.tuft, false)
    tuft(ctx, next, CELLS.flowers, true)
  })
}
