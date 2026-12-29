import * as THREE from 'three'
import { atlas, box, FACADE, INK, mapRect, soft, stroke, type Ctx, type Rect } from './paint'
import type { SignName } from './signs'
import type { CutName } from './cutouts'

export const GROUND_H = 3.25
export const FLOOR_H = 2.85
export const PARAPET_H = 0.38
export const SIZE = 2048

type Ground = 'gate' | 'shutter' | 'wood' | 'shop' | 'barber' | 'kitchen'
/** One upper floor: two openings, left and right. */
type Opening = 'open' | 'closed' | 'grille' | 'door' | 'vent'

export interface House {
  x: number
  width: number
  floors: number
  color: string
  ground?: Ground
  /** Openings of the upper floors from the first floor up, repeated if the house is taller. */
  upper?: Array<[Opening, Opening]>
  balcony?: boolean
  /** A bougainvillea spills from the balcony. */
  flowers?: boolean
  awning?: CutName
  sign?: SignName
  /** Slides the board along the façade, clear of poles and crowns at the kickoff camera. */
  signX?: number
  signY?: number
  roof?: 'flat' | 'tile' | 'tin'
  /** A raised block in the middle of the parapet. */
  crest?: boolean
  tank?: 'blue' | 'steel'
  /** Water stains, worn plaster and doors come out differently for every seed. */
  seed: number
  depth?: number
}

const yellow = '#F2BC4A', cream = '#F3DFAC', peach = '#EFA87E', mint = '#A8D2B8', lavender = '#C6B4D9', blue = '#9CC3D3'

/** Front row, left to right. Façades at z = -18.4. Yellow leads. */
export const FRONT: House[] = [
  { x: -38.2, width: 5.6, floors: 3, color: yellow, seed: 21, ground: 'shutter', tank: 'blue' },
  { x: -32.9, width: 5.2, floors: 3, color: peach, seed: 12, ground: 'wood', awning: 'awnTeal', tank: 'steel' },
  { x: -27.3, width: 5.6, floors: 3, color: yellow, seed: 3, ground: 'gate', balcony: true, awning: 'awnGreen', tank: 'blue' },
  { x: -21.7, width: 5.4, floors: 2, color: cream, seed: 8, ground: 'shutter', roof: 'tin', upper: [['grille', 'vent']] },
  { x: -16.3, width: 5.2, floors: 3, color: yellow, sign: 'barber', signX: 0.6, seed: 5, ground: 'barber', balcony: true, flowers: true, awning: 'awnCoral', tank: 'blue', upper: [['open', 'grille'], ['door', 'open']] },
  { x: -11.0, width: 5.2, floors: 3, color: mint, seed: 9, ground: 'gate', awning: 'awnTeal', roof: 'tile', upper: [['open', 'open'], ['grille', 'closed']] },
  { x: -5.75, width: 5.2, floors: 3, color: yellow, seed: 2, ground: 'gate', awning: 'awnGreen', crest: true, tank: 'blue', upper: [['grille', 'grille'], ['closed', 'vent']] },
  { x: -0.45, width: 5.2, floors: 4, color: peach, sign: 'grocery', signY: 3.45, seed: 6, ground: 'shop', balcony: true, tank: 'steel', upper: [['vent', 'open'], ['door', 'closed']] },
  { x: 4.95, width: 5.2, floors: 3, color: yellow, sign: 'tea', signX: 1.2, signY: 4.05, seed: 4, ground: 'wood', awning: 'awnBlue', crest: true, upper: [['closed', 'open'], ['grille', 'open']] },
  { x: 10.15, width: 5.0, floors: 3, color: lavender, seed: 7, ground: 'gate', balcony: true, flowers: true, roof: 'tile', upper: [['open', 'vent'], ['door', 'grille']] },
  { x: 15.45, width: 5.2, floors: 3, color: yellow, sign: 'pho', signX: -0.25, seed: 11, ground: 'kitchen', awning: 'awnCoral', roof: 'tin', upper: [['open', 'closed'], ['grille', 'grille']] },
  { x: 20.75, width: 5.2, floors: 3, color: mint, seed: 14, ground: 'shutter', balcony: true, awning: 'awnTeal', sign: 'repair', signX: -1.3, tank: 'blue' },
  { x: 26.1, width: 5.2, floors: 2, color: blue, seed: 16, ground: 'wood', awning: 'awnTeal', roof: 'tile' },
  { x: 31.6, width: 5.4, floors: 4, color: yellow, seed: 18, ground: 'gate', balcony: true, tank: 'blue' },
  { x: 37.1, width: 5.6, floors: 3, color: yellow, seed: 22, ground: 'shutter', tank: 'steel' },
]

/** Back row, paler and simpler: haze. */
export const BACK: House[] = ['#A9C6D6', '#CDC0DC', '#EFD9A4', '#B5D3C6', '#D3C3DA', '#EFC9AE'].map((color, i) => ({
  x: [-29.5, -17, -4.2, 8.7, 21.5, 33.8][i],
  width: i === 2 || i === 3 ? 12 : 11.5,
  floors: [5, 4, 5, 4, 5, 4][i],
  depth: 5.6,
  color,
  seed: 31 + i,
  tank: i % 2 ? 'blue' : 'steel',
  crest: i % 3 === 0,
}))

export const houseHeight = (h: House) => GROUND_H + (h.floors - 1) * FLOOR_H + ((h.roof ?? 'flat') === 'flat' ? PARAPET_H : 0)

// ── Where everything sits in the atlas ────────────────────────────────────────
const CELL_W = 256, ROW_H = 600
/** Front façades fill two rows of eight, the back row a third one; spare pieces run along the bottom. */
export const frontRect = (house: House): Rect => {
  const i = FRONT.indexOf(house)
  return [(i % 8) * CELL_W, Math.floor(i / 8) * ROW_H, CELL_W, Math.round(houseHeight(house) * 46)]
}
export const backRect = (house: House): Rect => [BACK.indexOf(house) * 340, 2 * ROW_H, 340, Math.round(houseHeight(house) * 22)]

const SIDE_COLORS = [yellow, cream, peach, mint, lavender, blue, ...BACK.map(h => h.color)]
/** Plain plaster of the same colour, for gable walls and crests. */
export const sideRect = (color: string): Rect => [SIDE_COLORS.indexOf(color) * 96, 1550, 96, 320]
export const SWATCH = {
  tile: [0, 1880, 256, 168],
  tin: [260, 1880, 256, 168],
  concrete: [520, 1880, 64, 64],
  ac: [590, 1880, 128, 90],
  cafe: [1160, 1550, 520, 300],
  steel: [590, 1976, 64, 64],
  blue: [660, 1976, 64, 64],
  slab: [730, 1880, 64, 64],
} satisfies Record<string, Rect>

/** A box dressed from the façade atlas: one rectangle for the front, one for the top, one for the rest. */
export function paintedBox(front: Rect, side: Rect = front, top: Rect = SWATCH.concrete) {
  const geometry = new THREE.BoxGeometry(1, 1, 1)
  // Four corners per face, in the order +x, -x, +y, -y, +z, -z.
  ;[side, side, top, side, front, side].forEach((rect, face) => mapRect(geometry, rect, SIZE, face * 4, 4))
  return geometry
}

/** `ctx` draws in metres with y up, from the bottom left of the rectangle. */
function inMetres(ctx: Ctx, [x, y, w, h]: Rect, width: number, height: number, draw: () => void) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.setTransform(w / width, 0, 0, -h / height, x, y + h)
  draw()
  ctx.restore()
}

const WARM = '120,56,30', SHADE = '74,42,110', LIGHT = '255,246,214', DAMP = '104,104,82'

/** Plaster: broad soft brush patches, dry strokes and a damp foot. */
function plaster(ctx: Ctx, next: () => number, color: string, w: number, h: number, strength = 1) {
  ctx.fillStyle = color
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < w * h * 0.55; i++) {
    soft(ctx, next() * w, next() * h, 0.4 + next() * 1.3, 0.3 + next() * 0.9, next() < 0.5 ? LIGHT : next() < 0.7 ? WARM : DAMP, (0.1 + next() * 0.2) * strength)
  }
  ctx.lineCap = 'round'
  for (let i = 0; i < w * h * 5; i++) {
    const x = next() * w, y = next() * h
    ctx.strokeStyle = `rgba(${next() < 0.55 ? LIGHT : WARM},${(0.05 + next() * 0.1) * strength})`
    ctx.lineWidth = 0.03 + next() * 0.07
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 0.12 + next() * 0.45, y + (next() - 0.3) * 0.14)
    ctx.stroke()
  }
  soft(ctx, w / 2, 0, w * 0.8, 1.1, DAMP, 0.55 * strength)
  for (let i = 0; i < w * 3; i++) soft(ctx, next() * w, 0, 0.14 + next() * 0.3, 0.25 + next() * 0.6, DAMP, 0.45 * strength)
}

/** A patch where the plaster has fallen off and old brick shows. */
function worn(ctx: Ctx, next: () => number, x: number, y: number, r: number) {
  const points: number[] = []
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, far = r * (0.5 + next() * 0.7)
    points.push(x + Math.cos(a) * far * 1.3, y + Math.sin(a) * far * 0.8)
  }
  ctx.save()
  ctx.beginPath()
  for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
  ctx.closePath()
  ctx.fillStyle = '#D8B998'
  ctx.fill()
  ctx.clip()
  for (let row = -4; row < 4; row++) {
    for (let col = -4; col < 4; col++) {
      ctx.fillStyle = next() < 0.5 ? '#C27A5C' : '#B9694F'
      ctx.fillRect(x + col * 0.24 + (row & 1) * 0.12, y + row * 0.11, 0.21, 0.08)
    }
  }
  ctx.restore()
  stroke(ctx, next, points, 0.03, 'rgba(110,60,40,0.75)', 0.03, true)
}

/** A rain stain running down from a sill or ledge. */
function drip(ctx: Ctx, next: () => number, x: number, y: number, width: number) {
  for (let i = 0; i < 7; i++) {
    const px = x + (next() - 0.5) * width, length = 0.25 + next() * 0.7
    const g = ctx.createLinearGradient(0, y, 0, y - length)
    g.addColorStop(0, `rgba(${DAMP},0.4)`)
    g.addColorStop(1, `rgba(${DAMP},0)`)
    ctx.fillStyle = g
    ctx.fillRect(px, y - length, 0.04 + next() * 0.09, length)
  }
}

/** The painted shade a ledge throws on the wall below it. */
function shadeUnder(ctx: Ctx, x: number, y: number, w: number, depth: number) {
  const g = ctx.createLinearGradient(0, y, 0, y - depth)
  g.addColorStop(0, `rgba(${SHADE},0.5)`)
  g.addColorStop(1, `rgba(${SHADE},0.06)`)
  ctx.fillStyle = g
  ctx.fillRect(x, y - depth, w, depth)
}

function glass(ctx: Ctx, next: () => number, x: number, y: number, w: number, h: number) {
  const lit = next() < 0.4
  const g = ctx.createLinearGradient(x, y, x + w * 0.4, y + h)
  g.addColorStop(0, lit ? '#D9924F' : '#3F6275')
  g.addColorStop(1, lit ? '#F6D08A' : '#86B4C0')
  box(ctx, next, x, y, w, h, g as unknown as string)
  // A slant of sky in the pane, or a curtain drawn to one side.
  if (next() < 0.5) {
    ctx.fillStyle = 'rgba(255,255,255,0.28)'
    ctx.beginPath()
    ctx.moveTo(x, y + h * 0.35)
    ctx.lineTo(x + w * 0.55, y + h)
    ctx.lineTo(x + w * 0.8, y + h)
    ctx.lineTo(x, y + h * 0.12)
    ctx.fill()
  } else {
    ctx.fillStyle = next() < 0.5 ? '#F1D9C4' : '#BFD8C4'
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + w * 0.55, y + h * 0.45, x + w * 0.4, y + h)
    ctx.lineTo(x, y + h)
    ctx.fill()
  }
}

/** A green louvred shutter leaf. */
function shutter(ctx: Ctx, next: () => number, x: number, y: number, w: number, h: number, color: string) {
  box(ctx, next, x, y, w, h, color, 0.04)
  for (let sy = y + 0.13; sy < y + h - 0.08; sy += 0.115) {
    box(ctx, next, x + 0.07, sy, w - 0.14, 0.04, 'rgba(10,50,40,0.55)')
    box(ctx, next, x + 0.07, sy + 0.04, w - 0.14, 0.022, 'rgba(230,255,235,0.3)')
  }
  stroke(ctx, next, [x + 0.05, y + h / 2, x + w - 0.05, y + h / 2], 0.05, color)
}

/** Wrought-iron bars with a small flower in each bay. */
function grille(ctx: Ctx, next: () => number, x: number, y: number, w: number, h: number, color = '#2F4A45') {
  const cols = Math.max(2, Math.round(w / 0.42)), rows = Math.max(2, Math.round(h / 0.6))
  for (let i = 0; i <= cols; i++) stroke(ctx, next, [x + w * i / cols, y, x + w * i / cols, y + h], 0.04, color, 0.008)
  for (let j = 0; j <= rows; j++) stroke(ctx, next, [x, y + h * j / rows, x + w, y + h * j / rows], 0.035, color, 0.008)
  ctx.strokeStyle = color
  ctx.lineWidth = 0.028
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const cx = x + w * (i + 0.5) / cols, cy = y + h * (j + 0.5) / rows
      for (let p = 0; p < 4; p++) {
        ctx.beginPath()
        ctx.ellipse(cx + Math.cos(p * Math.PI / 2) * 0.075, cy + Math.sin(p * Math.PI / 2) * 0.075, 0.075, 0.045, p * Math.PI / 2, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
  }
}

/** Breeze blocks (gạch bông gió): a grid of tiles, each pierced with four petals. */
function vent(ctx: Ctx, next: () => number, x: number, y: number, w: number, h: number) {
  const cols = Math.max(2, Math.round(w / 0.34)), rows = Math.max(2, Math.round(h / 0.34))
  const cw = w / cols, ch = h / rows
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      box(ctx, next, x + i * cw, y + j * ch, cw, ch, next() < 0.5 ? '#EBD9BC' : '#E0CBAA', 0.022, '#8A6A50')
      ctx.fillStyle = '#5A3A3C'
      const cx = x + (i + 0.5) * cw, cy = y + (j + 0.5) * ch
      for (let p = 0; p < 4; p++) {
        const a = Math.PI / 4 + p * Math.PI / 2
        ctx.beginPath()
        ctx.ellipse(cx + Math.cos(a) * cw * 0.2, cy + Math.sin(a) * ch * 0.2, cw * 0.2, ch * 0.11, a, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
}

const SHUTTERS = ['#3F8468', '#356F66', '#4C9074']

/** One opening of an upper floor, centred at x, its floor at y. */
function opening(ctx: Ctx, next: () => number, kind: Opening, x: number, y: number, w: number, green: string) {
  const door = kind === 'door'
  const h = door ? 2.1 : 1.45, sill = y + (door ? 0.2 : 0.85), left = x - w / 2
  if (kind === 'vent') {
    box(ctx, next, left - 0.08, sill - 0.08, w + 0.16, h + 0.16, '#F1E2C2', 0.045)
    vent(ctx, next, left, sill, w, h)
    return
  }
  drip(ctx, next, x, sill - 0.12, w)
  // The plaster surround, the hole and its shaded top.
  box(ctx, next, left - 0.11, sill - 0.06, w + 0.22, h + 0.2, '#F7E9C9', 0.05)
  glass(ctx, next, left, sill, w, h)
  shadeUnder(ctx, left, sill + h, w, 0.28)
  if (kind === 'closed' || door) {
    shutter(ctx, next, left, sill, w / 2, h, green)
    // A balcony door stands half open.
    shutter(ctx, next, x + (door ? w * 0.2 : 0), sill, door ? w * 0.3 : w / 2, h, green)
  } else if (kind === 'open') {
    stroke(ctx, next, [x, sill, x, sill + h], 0.06, '#F7E9C9', 0.006)
    stroke(ctx, next, [left, sill + h * 0.66, left + w, sill + h * 0.66], 0.05, '#F7E9C9', 0.006)
    for (const s of [-1, 1]) {
      const sx = s < 0 ? left - 0.5 : left + w + 0.06
      box(ctx, next, sx + 0.06, sill - 0.08, 0.44, h, `rgba(${SHADE},0.3)`)
      shutter(ctx, next, sx, sill, 0.44, h, green)
    }
  } else grille(ctx, next, left - 0.02, sill - 0.02, w + 0.04, h + 0.04)
  stroke(ctx, next, [left, sill, left, sill + h, left + w, sill + h, left + w, sill], 0.045, INK, 0.012)
  if (!door) {
    shadeUnder(ctx, left - 0.17, sill - 0.1, w + 0.34, 0.16)
    box(ctx, next, left - 0.19, sill - 0.12, w + 0.38, 0.11, '#FBEFD2', 0.035)
  }
}

function meter(ctx: Ctx, next: () => number, x: number, y: number) {
  stroke(ctx, next, [x + 0.15, y + 0.4, x + 0.1, y + 1.7, x + 0.9, y + 2], 0.025, '#3A3034', 0.05)
  stroke(ctx, next, [x + 0.2, y + 0.4, x + 0.45, y + 1.4, x + 0.3, y + 2.3], 0.022, '#3A3034', 0.08)
  box(ctx, next, x, y, 0.36, 0.44, '#C9C7BC', 0.035)
  box(ctx, next, x + 0.06, y + 0.2, 0.24, 0.17, '#F4F1E2', 0.022)
  box(ctx, next, x + 0.09, y + 0.07, 0.18, 0.06, '#6A5E58')
}

/** The blue-and-white house number. Text is drawn upright although the sheet is y-up. */
function plate(ctx: Ctx, next: () => number, x: number, y: number, label: string) {
  box(ctx, next, x, y, 0.6, 0.34, '#2F5E9E', 0.04, '#F3EEDC')
  ctx.save()
  ctx.translate(x + 0.3, y + 0.17)
  // The sheet is stretched by the atlas; undo that for the letters.
  const m = ctx.getTransform()
  ctx.scale(1 / m.a, 1 / m.d)
  ctx.fillStyle = '#FFFFFF'
  ctx.font = `bold ${Math.round(0.2 * Math.abs(m.d))}px Arial, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, 0, 1)
  ctx.restore()
}

/** Jars, tins and bottles standing on a shelf. */
function goods(ctx: Ctx, next: () => number, x: number, y: number, w: number) {
  const colors = ['#D9A441', '#6FA88A', '#C9775A', '#EDE3CC', '#7C9CBF', '#B98BB0']
  for (let px = x + 0.04; px < x + w - 0.2;) {
    const gw = 0.11 + next() * 0.14, gh = 0.14 + next() * 0.24
    box(ctx, next, px, y, gw, gh, colors[Math.floor(next() * colors.length)], 0.018)
    box(ctx, next, px + 0.02, y + gh * 0.3, gw * 0.3, gh * 0.55, 'rgba(255,255,255,0.3)')
    px += gw + 0.03
  }
  box(ctx, next, x, y - 0.07, w, 0.07, '#8A5A38', 0.025)
}

function groundFloor(ctx: Ctx, next: () => number, house: House) {
  const w = house.width, kind = house.ground!
  const open = w * 0.7, left = w * 0.15 + (kind === 'shutter' || kind === 'wood' ? (house.seed % 2 ? 0.3 : -0.3) : 0), h = 2.5
  // A skirting of darker paint or small tiles along the foot.
  box(ctx, next, 0, 0, w, 0.42, house.seed % 2 ? '#B9785C' : '#8E9A8C', 0.035)
  for (let x = 0.2; x < w; x += 0.34) stroke(ctx, next, [x, 0.03, x, 0.39], 0.016, 'rgba(70,35,25,0.45)')
  box(ctx, next, left - 0.14, 0.05, open + 0.28, h + 0.14, '#EBDBB8', 0.05)
  const inside = ctx.createLinearGradient(0, 0, 0, h)
  const warm = kind === 'shop' || kind === 'barber' || kind === 'kitchen'
  inside.addColorStop(0, warm ? '#D99A5C' : '#4C3B40')
  inside.addColorStop(1, warm ? '#8A5440' : '#2C2230')
  box(ctx, next, left, 0.05, open, h, inside as unknown as string, 0.05)
  if (kind === 'gate') {
    // A folding iron gate: uprights and crossed lattice, drawn back a little at one side.
    const end = left + open * 0.84
    for (let x = left + 0.06; x < end; x += 0.27) {
      stroke(ctx, next, [x, 0.08, x, h], 0.05, '#8DA8A0', 0.008)
      if (x + 0.27 < end) for (let y = 0.2; y < h - 0.5; y += 0.56) {
        stroke(ctx, next, [x, y, x + 0.27, y + 0.5], 0.026, '#6E8C86', 0.008)
        stroke(ctx, next, [x + 0.27, y, x, y + 0.5], 0.026, '#6E8C86', 0.008)
      }
    }
    box(ctx, next, end, 0.08, 0.14, h - 0.08, '#8DA8A0', 0.035)
  } else if (kind === 'shutter') {
    const color = house.seed % 3 ? '#9AA7AE' : '#7FA39B'
    box(ctx, next, left, 0.14, open, h - 0.09, color, 0.04)
    for (let y = 0.24; y < h; y += 0.13) stroke(ctx, next, [left + 0.03, y, left + open - 0.03, y], 0.028, 'rgba(50,55,75,0.45)', 0.006)
    for (let i = 0; i < 4; i++) soft(ctx, left + next() * open, next() * h, 0.6, 0.5, next() < 0.5 ? LIGHT : WARM, 0.25)
    box(ctx, next, left + open / 2 - 0.12, 0.24, 0.24, 0.07, '#4C4650')
  } else if (kind === 'wood') {
    const green = SHUTTERS[house.seed % 3]
    for (let i = 0; i < 4; i++) {
      const x = left + i * open / 4
      box(ctx, next, x, 0.08, open / 4, h - 0.04, green, 0.045)
      shutter(ctx, next, x + 0.07, 1.25, open / 4 - 0.14, 1.1, green)
      box(ctx, next, x + 0.1, 0.25, open / 4 - 0.2, 0.8, 'rgba(10,50,40,0.25)', 0.03)
    }
  } else if (kind === 'shop') {
    for (const y of [0.95, 1.5, 2.02]) goods(ctx, next, left + 0.1, y, open - 0.2)
    box(ctx, next, left + 0.15, 0.08, open * 0.55, 0.78, '#B5824F', 0.04)
    for (let i = 1; i < 4; i++) stroke(ctx, next, [left + 0.15 + i * open * 0.137, 0.1, left + 0.15 + i * open * 0.137, 0.84], 0.025, '#7C5232')
    // Snack packets hanging in strips.
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) box(ctx, next, left + open * 0.73 + i * 0.22, 0.5 + j * 0.45, 0.18, 0.32, ['#E5B54C', '#74AE9C', '#D9836A', '#E9E0C8'][(i + j) % 4], 0.016)
  } else if (kind === 'barber') {
    box(ctx, next, left + 0.3, 0.9, open * 0.45, 1.3, '#BFDCE0', 0.08, '#8A5A38')
    stroke(ctx, next, [left + 0.5, 1.3, left + 1.1, 2.05], 0.1, 'rgba(255,255,255,0.55)')
    goods(ctx, next, left + 0.25, 0.82, open * 0.5)
    // The barber's chair.
    box(ctx, next, left + open * 0.66, 0.75, 0.66, 0.95, '#6E3F3A', 0.05)
    box(ctx, next, left + open * 0.62, 0.62, 0.82, 0.22, '#83504A', 0.05)
    box(ctx, next, left + open * 0.72, 0.08, 0.3, 0.55, '#B9BFC2', 0.04)
  } else {
    goods(ctx, next, left + 0.1, 1.85, open - 0.2)
    box(ctx, next, left, 0.05, open, 0.95, '#8FB9AE', 0.05)
    for (let x = left + 0.25; x < left + open; x += 0.32) stroke(ctx, next, [x, 0.08, x, 0.95], 0.016, '#5E8A84')
    box(ctx, next, left + 0.3, 1.0, 0.8, 0.55, '#C3CBCE', 0.045)
    box(ctx, next, left + 0.22, 1.52, 0.96, 0.1, '#DDE2E3', 0.035)
    for (let i = 0; i < 5; i++) soft(ctx, left + 0.7 + (next() - 0.5) * 0.5, 1.8 + i * 0.1, 0.28, 0.24, '255,252,240', 0.5)
  }
  shadeUnder(ctx, left, h + 0.05, open, 0.5)
  const beside = left > 0.8 ? left - 0.72 : left + open + 0.18
  plate(ctx, next, beside, 1.55, ['12/4', '27', '8B', '45/2', '103', '6/1A'][house.seed % 6])
  meter(ctx, next, left > 0.8 ? 0.16 : w - 0.55, 1.75)
  // A step up to the door.
  box(ctx, next, left - 0.3, 0, open + 0.6, 0.14, '#D8C9AC', 0.035)
}

function front(ctx: Ctx, next: () => number, house: House) {
  const w = house.width, h = houseHeight(house), green = SHUTTERS[house.seed % 3]
  plaster(ctx, next, house.color, w, h)
  for (let i = 0; i < 1 + house.seed % 3; i++) {
    const edge = next() < 0.5 ? 0.2 + next() * 0.5 : w - 0.2 - next() * 0.5
    worn(ctx, next, edge, next() < 0.4 ? 0.6 + next() * 0.4 : GROUND_H + next() * (h - GROUND_H), 0.24 + next() * 0.2)
  }
  groundFloor(ctx, next, house)
  const upper = house.upper ?? [['open', 'closed'], ['grille', 'open']]
  const balconyFloor = house.floors >= 3 ? 2 : 1
  for (let floor = 1; floor < house.floors; floor++) {
    const y = GROUND_H + (floor - 1) * FLOOR_H
    // The ledge between floors and its shade.
    shadeUnder(ctx, 0, y - 0.08, w, 0.3)
    box(ctx, next, -0.1, y - 0.1, w + 0.2, 0.2, '#F8EBCB', 0.04)
    drip(ctx, next, next() * w, y - 0.12, 0.8)
    const pair = upper[(floor - 1) % upper.length]
    const onBalcony = house.balcony && floor === balconyFloor
    pair.forEach((kind, i) => opening(ctx, next, onBalcony && i === 0 ? 'door' : kind, w * (i ? 0.73 : 0.27), y, kind === 'vent' ? 0.95 : 1.12, green))
  }
  if ((house.roof ?? 'flat') === 'flat') {
    const top = h - PARAPET_H
    shadeUnder(ctx, 0, top - 0.05, w, 0.26)
    box(ctx, next, -0.1, top - 0.08, w + 0.2, 0.14, '#F8EBCB', 0.035)
    box(ctx, next, -0.1, h - 0.12, w + 0.2, 0.14, '#C98F6B', 0.035)
  } else shadeUnder(ctx, 0, h, w, 0.5)
  stroke(ctx, next, [0.02, 0, 0.02, h], 0.07, INK, 0.012)
  stroke(ctx, next, [w - 0.02, 0, w - 0.02, h], 0.07, INK, 0.012)
  // A drain pipe down one side.
  const pipe = house.seed % 2 ? 0.22 : w - 0.22
  stroke(ctx, next, [pipe, 0.3, pipe, h - 0.2], 0.1, '#8C8490', 0.008)
  stroke(ctx, next, [pipe - 0.025, 0.3, pipe - 0.025, h - 0.2], 0.025, '#C4BCC4', 0.008)
}

function back(ctx: Ctx, next: () => number, house: House) {
  const w = house.width, h = houseHeight(house)
  plaster(ctx, next, house.color, w, h, 0.45)
  const cols = 4, green = house.seed % 2 ? '#86AFA2' : '#8CA9B8'
  for (let floor = 1; floor < house.floors; floor++) {
    const y = GROUND_H + (floor - 1) * FLOOR_H
    box(ctx, next, 0, y - 0.08, w, 0.18, '#EFE4D2')
    for (let i = 0; i < cols; i++) {
      const x = w * (i + 0.5) / cols - 0.7
      if ((i + floor + house.seed) % 5 === 0) continue
      box(ctx, next, x - 0.12, y + 0.76, 1.64, 1.66, '#EFE4D2')
      box(ctx, next, x, y + 0.85, 1.4, 1.45, (i * 3 + floor) % 4 ? '#8E9CC0' : '#D9B78E', 0.06, '#86697A')
      stroke(ctx, next, [x + 0.7, y + 0.87, x + 0.7, y + 2.28], 0.09, '#EFE4D2')
      if ((i + house.seed) % 3 === 0) for (const s of [-0.5, 1.45]) box(ctx, next, x + s, y + 0.85, 0.45, 1.45, green, 0.05, '#86697A')
    }
  }
  stroke(ctx, next, [0, h - 0.2, w, h - 0.2], 0.2, '#B9909A', 0.02)
  stroke(ctx, next, [0.03, 0, 0.03, h], 0.1, '#86697A', 0.02)
}

/** The inside of the café, seen over its counter. */
function cafe(ctx: Ctx, next: () => number, w: number, h: number) {
  const wall = ctx.createLinearGradient(0, 0, 0, h)
  wall.addColorStop(0, '#C9854F')
  wall.addColorStop(1, '#F2C27C')
  box(ctx, next, 0, 0, w, h, wall as unknown as string)
  for (let i = 0; i < 20; i++) soft(ctx, next() * w, next() * h, 0.5, 0.4, next() < 0.5 ? LIGHT : WARM, 0.2)
  vent(ctx, next, 0.15, 1.75, 0.7, 0.7)
  for (const y of [1.25, 1.85]) goods(ctx, next, 1.05, y, w - 1.3)
  // A phin filter on a glass, and a wall clock.
  ctx.fillStyle = '#F6EEDA'
  ctx.beginPath()
  ctx.arc(w - 0.5, 2.4, 0.25, 0, Math.PI * 2)
  ctx.fill()
  stroke(ctx, next, [w - 0.5, 2.55, w - 0.5, 2.4, w - 0.38, 2.34], 0.035, INK, 0.004)
  shadeUnder(ctx, 0, h, w, 0.7)
}

/** Paints the façade atlas once; later calls keep the first one. */
export function paintFacades() {
  FACADE.map ??= atlas(SIZE, (ctx, next) => {
    for (const house of FRONT) inMetres(ctx, frontRect(house), house.width, houseHeight(house), () => front(ctx, next, house))
    for (const house of BACK) inMetres(ctx, backRect(house), house.width, houseHeight(house), () => back(ctx, next, house))
    for (const color of SIDE_COLORS) {
      inMetres(ctx, sideRect(color), 3, 9, () => {
        plaster(ctx, next, color, 3, 9)
        worn(ctx, next, 1 + next(), 1 + next() * 6, 0.35)
        ctx.fillStyle = `rgba(${SHADE},0.12)`
        ctx.fillRect(0, 0, 3, 9)
      })
    }
    inMetres(ctx, SWATCH.tile, 5.6, 3.4, () => {
      box(ctx, next, 0, 0, 5.6, 3.4, '#A8533C')
      for (let y = 3.1; y > -0.4; y -= 0.38) {
        for (let x = (Math.round(y / 0.38) & 1) * -0.15; x < 5.6; x += 0.3) {
          ctx.fillStyle = ['#C66A48', '#B75B40', '#D27C55', '#A8533C', '#8F6A55'][Math.floor(next() * 5)]
          ctx.beginPath()
          ctx.moveTo(x, y + 0.42)
          ctx.quadraticCurveTo(x + 0.02, y - 0.04, x + 0.15, y - 0.02)
          ctx.quadraticCurveTo(x + 0.29, y - 0.04, x + 0.3, y + 0.42)
          ctx.fill()
          stroke(ctx, next, [x, y + 0.2, x + 0.04, y, x + 0.15, y - 0.03, x + 0.27, y, x + 0.3, y + 0.2], 0.03, '#6A3428', 0.01)
        }
      }
      for (let i = 0; i < 14; i++) soft(ctx, next() * 5.6, next() * 3.4, 0.5, 0.3, DAMP, 0.4)
    })
    inMetres(ctx, SWATCH.tin, 5.6, 3.4, () => {
      box(ctx, next, 0, 0, 5.6, 3.4, '#7FA6A0')
      for (let x = 0.05; x < 5.6; x += 0.22) {
        box(ctx, next, x, 0, 0.08, 3.4, '#628A88')
        box(ctx, next, x + 0.12, 0, 0.03, 3.4, '#A9C8BE')
      }
      for (let i = 0; i < 16; i++) soft(ctx, next() * 5.6, next() * 3.4, 0.2 + next() * 0.4, 0.3 + next() * 0.6, '166,86,52', 0.65)
    })
    inMetres(ctx, SWATCH.concrete, 1, 1, () => box(ctx, next, 0, 0, 1, 1, '#A79886'))
    inMetres(ctx, SWATCH.slab, 1, 1, () => box(ctx, next, 0, 0, 1, 1, '#E4D5B8'))
    inMetres(ctx, SWATCH.steel, 1, 1, () => {
      box(ctx, next, 0, 0, 1, 1, '#C3CCD2')
      for (const y of [0.18, 0.5, 0.82]) box(ctx, next, 0, y, 1, 0.07, '#8E9BA8')
    })
    inMetres(ctx, SWATCH.blue, 1, 1, () => {
      box(ctx, next, 0, 0, 1, 1, '#86AFC6')
      for (const y of [0.18, 0.5, 0.82]) box(ctx, next, 0, y, 1, 0.07, '#5F879F')
    })
    inMetres(ctx, SWATCH.ac, 0.6, 0.4, () => {
      box(ctx, next, 0, 0, 0.6, 0.4, '#DEDFDA', 0.03, '#6A6468')
      for (const y of [0.09, 0.15, 0.21, 0.27]) stroke(ctx, next, [0.06, y, 0.4, y], 0.022, '#8A8890', 0.003)
      box(ctx, next, 0.45, 0.07, 0.1, 0.24, '#B9BAB8', 0.016)
    })
    inMetres(ctx, SWATCH.cafe, 4.4, 2.55, () => cafe(ctx, next, 4.4, 2.55))
  })
}
