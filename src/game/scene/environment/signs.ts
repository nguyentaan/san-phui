import { atlas, cellPlane, INK, SIGN, stroke, type Ctx, type Rect } from './paint'
import { random } from './Turf'

const SIZE = 2048
const FONT = '"Be Vietnam Pro", "Segoe UI", Tahoma, sans-serif'

/** Painted boards at the foot of the far fence: neighbourhood lines, in muted mid tones: quieter than the shirts, darker than the ball. */
export const SLOGANS: Array<[string, string]> = [
  ['ĐÁ XONG TRÀ ĐÁ', '#4F7A62'],
  ['XÓM MÌNH VUI LÀ CHÍNH', '#5B7391'],
  ['CHUYỀN ĐI ĐỪNG NGẠI', '#9A7640'],
  ['THUA THÌ BAO CHÈ', '#7C6A90'],
  ['ĐÁ ĐẸP KHÔNG ĐÁ ĐAU', '#9C6A58'],
  ['NHẸ CHÂN KÍNH CÔ BA', '#557E8C'],
  ['CHIỀU NAY RA SÂN NHÉ', '#6E7F48'],
  ['MẸ GỌI VỀ ĂN CƠM', '#8F6277'],
  ['RA SÂN LÀ VUI', '#6B7A52'],
  ['CHUYỀN NHANH LÊN', '#806650'],
  ['ĐỪNG NGẠI MƯA', '#4F6B78'],
  ['HẾT TRẬN ĐI TRÀ ĐÁ', '#7A5E76'],
]

/** Every sign of the street in one atlas. Shop names are invented. */
const FIXED = {
  banner: [0, 0, 1024, 256],
  tetBanner: [0, 1024, 1024, 256],
  streetBanner: [0, 1280, 1024, 256],
  rice: [0, 1536, 512, 144],
  bakery: [512, 1536, 512, 144],
  grocery: [0, 256, 512, 144],
  barber: [512, 256, 512, 144],
  tea: [0, 400, 512, 144],
  pho: [512, 400, 512, 144],
  repair: [0, 544, 512, 144],
  cafe: [512, 544, 512, 144],
  cart: [0, 688, 416, 116],
  cartPanel: [416, 688, 416, 124],
  menu: [832, 688, 192, 256],
  glass: [0, 816, 448, 208],
  parking: [448, 816, 384, 144],
} satisfies Record<string, Rect>

/** The low boards along the far fence take one column at the right of the atlas. */
const CELLS = {
  ...FIXED,
  ...Object.fromEntries(SLOGANS.map((_, i) => [`board${i}`, [1024, i * 96, 512, 92]])),
} as typeof FIXED & { [name: `board${number}`]: Rect }

export type SignName = keyof typeof CELLS

export const signPlane = (name: SignName) => cellPlane(CELLS[name], SIZE)

type Icon = 'bowl' | 'cup' | 'scissors' | 'wrench' | 'bread' | 'tea' | 'basket' | 'bike'

/** Little paintings, drawn around 0,0 in a box of about 100 units. */
function icon(c: Ctx, next: () => number, kind: Icon, x: number, y: number, size: number, color: string) {
  c.save()
  c.translate(x, y)
  c.scale(size / 100, size / 100)
  const line = (points: number[], width = 7, ink = color, close = false) => stroke(c, next, points, width, ink, 1.5, close)
  const fill = (points: number[], paint: string) => {
    c.fillStyle = paint
    c.beginPath()
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
    c.fill()
    line(points, 5, INK, true)
  }
  const ring = (px: number, py: number, r: number) => {
    c.strokeStyle = color
    c.lineWidth = 9
    c.beginPath()
    c.arc(px, py, r, 0, Math.PI * 2)
    c.stroke()
  }
  if (kind === 'bowl') {
    fill([-45, 0, 45, 0, 36, 26, 16, 40, -16, 40, -36, 26], '#F6F1E2')
    line([-38, 14, 0, 20, 38, 14], 6, '#3F6FA8')
    line([4, -4, 46, -44])
    line([18, -2, 52, -32])
    for (const s of [-20, 0]) line([s, -10, s - 9, -22, s + 2, -32, s - 5, -44], 5)
  } else if (kind === 'cup') {
    fill([-32, -8, 30, -8, 24, 38, -26, 38], '#F6F1E2')
    line([30, 0, 46, 4, 40, 22, 26, 22])
    fill([-24, -24, 22, -24, 24, -10, -26, -10], '#B9C0C5')
    fill([-12, -36, 10, -36, 14, -26, -16, -26], '#B9C0C5')
    line([-42, 44, 40, 44])
  } else if (kind === 'scissors') {
    line([-26, 26, 34, -40], 10)
    line([26, 26, -34, -40], 10)
    ring(-30, 34, 13)
    ring(30, 34, 13)
  } else if (kind === 'wrench') {
    line([-26, 28, 18, -16], 17)
    ring(28, -26, 15)
    ring(-32, 34, 11)
  } else if (kind === 'bread') {
    fill([-48, 6, -34, -18, 0, -26, 34, -18, 48, 6, 28, 22, -28, 22], '#E5A04E')
    for (const s of [-22, 2, 26]) line([s - 8, -16, s + 4, -4], 6, '#FBE0A8')
  } else if (kind === 'tea') {
    fill([-26, -22, 26, -22, 18, 42, -18, 42], '#EFC9A0')
    line([4, -26, 20, -48], 9)
    c.fillStyle = INK
    for (const [px, py] of [[-9, 30], [5, 32], [-2, 20], [11, 22]]) {
      c.beginPath()
      c.arc(px, py, 5, 0, Math.PI * 2)
      c.fill()
    }
  } else if (kind === 'basket') {
    line([-24, -6, -14, -34, 14, -34, 24, -6], 7)
    fill([-42, -6, 42, -6, 30, 36, -30, 36], '#D9A45C')
    for (const s of [-16, 4, 24]) line([s - 4, -2, s - 8, 32], 4, INK)
  } else {
    ring(-28, 18, 20)
    ring(30, 18, 20)
    line([-28, 18, -8, -12, 18, -12, 30, 18], 9)
    line([14, -12, 8, -32, 24, -32], 8)
  }
  c.restore()
}

/** Lettering with an edge and a dropped shadow, shrunk to fit. Small letters get a thinner edge, or their marks fill in. */
function words(c: Ctx, text: string, x: number, y: number, size: number, max: number, color: string, edge = INK) {
  c.font = `800 ${size}px ${FONT}`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  const width = c.measureText(text).width
  c.save()
  c.translate(x, y)
  c.scale(Math.min(1, max / width), 1)
  c.fillStyle = 'rgba(40,14,30,0.4)'
  c.fillText(text, size * 0.05, size * 0.07)
  c.strokeStyle = edge
  c.lineWidth = size * (size > 60 ? 0.08 : 0.05)
  c.strokeText(text, 0, 0)
  c.fillStyle = color
  c.fillText(text, 0, 0)
  c.restore()
}

/** A painted board: brush-marked ground inside an uneven edge. */
function board(c: Ctx, next: () => number, [x, y, w, h]: Rect, ground: string, trim: string) {
  c.fillStyle = trim
  c.fillRect(x, y, w, h)
  c.fillStyle = ground
  c.fillRect(x + 8, y + 8, w - 16, h - 16)
  for (let i = 0; i < w * h / 700; i++) {
    const px = x + 14 + next() * (w - 70), py = y + 12 + next() * (h - 24)
    stroke(c, next, [px, py, px + 18 + next() * 36, py + (next() - 0.5) * 6], 3 + next() * 7, next() < 0.5 ? 'rgba(255,240,205,0.11)' : 'rgba(60,20,40,0.09)', 3)
  }
  stroke(c, next, [x + 13, y + 13, x + w - 13, y + 13, x + w - 13, y + h - 13, x + 13, y + h - 13], 4, trim, 4, true)
  stroke(c, next, [x + 3, y + 3, x + w - 3, y + 3, x + w - 3, y + h - 3, x + 3, y + h - 3], 5, INK, 3, true)
}

/** A shop board: a small painting at the left and one line, as big as it fits: it must read from across the pitch. */
function shop(c: Ctx, next: () => number, cell: Rect, ground: string, trim: string, text: string, color: string, drawing: Icon) {
  const [x, y, w, h] = cell
  board(c, next, cell, ground, trim)
  icon(c, next, drawing, x + 62, y + h / 2, 76, '#FFF3D6')
  words(c, text, x + 108 + (w - 124) / 2, y + h * 0.58, 92, w - 132, color)
}

function paint(c: Ctx, next: () => number) {
  const [, , bw, bh] = CELLS.banner
  board(c, next, CELLS.banner, '#35558C', '#F4E3BC')
  words(c, 'SÂN BÓNG MINI', 420, 62, 66, 680, '#FFF6E0')
  words(c, 'SÀI GÒN', 420, 188, 112, 680, '#F9CB55')
  c.fillStyle = '#FBF5E6'
  c.strokeStyle = INK
  c.lineWidth = 7
  c.beginPath()
  c.arc(bw - 150, bh / 2, 72, 0, Math.PI * 2)
  c.fill()
  c.stroke()
  c.fillStyle = '#27324E'
  for (let i = -1; i < 5; i++) {
    const a = -Math.PI / 2 + i * Math.PI * 2 / 5, r = i < 0 ? 0 : 50
    c.beginPath()
    for (let k = 0; k < 5; k++) {
      const b = a + k * Math.PI * 2 / 5
      c.lineTo(bw - 150 + Math.cos(a) * r + Math.cos(b) * (i < 0 ? 25 : 15), bh / 2 + Math.sin(a) * r + Math.sin(b) * (i < 0 ? 25 : 15))
    }
    c.fill()
    if (i >= 0) stroke(c, next, [bw - 150 + Math.cos(a) * 24, bh / 2 + Math.sin(a) * 24, bw - 150 + Math.cos(a) * 50, bh / 2 + Math.sin(a) * 50], 5, '#27324E')
  }

  shop(c, next, CELLS.grocery, '#3F6F9E', '#F4E3BC', 'TẠP HÓA', '#FFE08A', 'basket')
  shop(c, next, CELLS.barber, '#EFE0BC', '#A8564A', 'HỚT TÓC', '#C25B45', 'scissors')
  icon(c, next, 'scissors', CELLS.barber[0] + 62, CELLS.barber[1] + 72, 76, '#3F5A80')
  shop(c, next, CELLS.tea, '#3F7F6F', '#F4E3BC', 'TRÀ SỮA', '#FFE3DA', 'tea')
  shop(c, next, CELLS.pho, '#94483E', '#F2C869', 'PHỞ BÒ', '#FFE08A', 'bowl')
  shop(c, next, CELLS.repair, '#D9A54A', '#3E4A6B', 'SỬA XE', '#FFF6E0', 'wrench')
  shop(c, next, CELLS.cafe, '#6B4534', '#F1DDB0', 'CÀ PHÊ', '#FFD98A', 'cup')
  shop(c, next, CELLS.cart, '#B5574A', '#F6D77E', 'CÔ TƯ', '#FFE08A', 'bread')

  const [px, py, pw] = CELLS.cartPanel
  board(c, next, CELLS.cartPanel, '#F0DCA8', '#4E8C7E')
  words(c, 'BÁNH MÌ', px + pw / 2 - 45, py + 70, 80, 280, '#B04A38', '#FFF6E0')
  icon(c, next, 'bread', px + pw - 56, py + 66, 76, INK)

  // The glass case: loaves, a pan of meatballs and greens behind a pane.
  const [gx, gy, gw, gh] = CELLS.glass
  c.fillStyle = '#9CCBD0'
  c.fillRect(gx, gy, gw, gh)
  for (let i = 0; i < 7; i++) icon(c, next, 'bread', gx + 58 + (i % 4) * 96 + (i > 3 ? 44 : 0), gy + (i > 3 ? 98 : 62), 100, INK)
  for (let i = 0; i < 60; i++) {
    c.fillStyle = ['#5F9E4A', '#E0673F', '#F1C94E', '#A8623C'][i % 4]
    c.beginPath()
    c.ellipse(gx + 24 + next() * (gw - 48), gy + 158 + next() * 40, 13, 9, next() * 3, 0, Math.PI * 2)
    c.fill()
  }
  for (const y of [132, 208]) stroke(c, next, [gx + 6, gy + y, gx + gw - 6, gy + y], 9, '#D8E2E4', 1)
  stroke(c, next, [gx + 30, gy + 150, gx + 150, gy + 22], 20, 'rgba(255,255,255,0.45)', 1)
  stroke(c, next, [gx + 80, gy + 160, gx + 170, gy + 66], 8, 'rgba(255,255,255,0.45)', 1)
  for (const x of [5, gw / 2, gw - 5]) stroke(c, next, [gx + x, gy + 4, gx + x, gy + gh - 4], 10, '#E8EEEE', 1)
  stroke(c, next, [gx + 4, gy + 5, gx + gw - 4, gy + 5, gx + gw - 4, gy + gh - 5, gx + 4, gy + gh - 5], 8, INK, 1, true)

  const [kx, ky, kw, kh] = CELLS.parking
  board(c, next, CELLS.parking, '#F3E7C8', '#B9564A')
  words(c, 'GIỮ XE', kx + kw / 2 + 40, ky + kh / 2, 72, 240, '#C25B45', '#FFF6E0')
  icon(c, next, 'bike', kx + 62, ky + kh / 2, 82, '#3E4A6B')

  SLOGANS.forEach(([text, ground], i) => {
    const cell = CELLS[`board${i}`], [x, y, w, h] = cell
    board(c, next, cell, ground, '#E9D8B0')
    words(c, text, x + w / 2, y + h * 0.56, 50, w - 40, '#FFF3D6')
  })

  const [mx, my, mw] = CELLS.menu
  board(c, next, CELLS.menu, '#33494A', '#B58A58')
  words(c, 'THỰC ĐƠN', mx + mw / 2, my + 36, 30, mw - 36, '#FFD564')
  ;['Cà phê sữa đá', 'Bạc xỉu', 'Trà đá', 'Nước mía', 'Sữa chua'].forEach((row, i) => words(c, row, mx + mw / 2, my + 78 + i * 30, 21, mw - 40, i % 2 ? '#F8D7C0' : '#F4EEDC', '#23292B'))
  icon(c, next, 'cup', mx + mw / 2, my + 224, 40, '#F4EEDC')

  board(c, next, CELLS.tetBanner, '#A33831', '#EAC368')
  words(c, 'CHÚC MỪNG NĂM MỚI', 512, 1084, 56, 845, '#FFF2C9')
  words(c, 'TẾT ĐINH MÙI 2027', 512, 1203, 95, 870, '#FFD66D')

  // Separate venue's lettering lives in unused atlas space; previous cells remain untouched.
  board(c, next, CELLS.streetBanner, '#32615B', '#E7BB77')
  words(c, 'SÂN BÓNG MINI', 512, 1342, 58, 870, '#FFF2C9')
  words(c, 'HẺM SÀI GÒN', 512, 1458, 103, 890, '#FFD66D')
  shop(c, next, CELLS.rice, '#9C563C', '#EBC67F', 'CƠM TẤM', '#FFF6E0', 'bowl')
  shop(c, next, CELLS.bakery, '#54736D', '#F2D8A1', 'BÁNH MÌ', '#FFF6E0', 'bread')
}

const TEXT = 'HẺM SÀI GÒN CƠM TẤM CHÚC MỪNG NĂM MỚI TẾT ĐINH MÙI 2027 SÂN BÓNG MINI SÀI GÒN TẠP HÓA HỚT TÓC TRÀ SỮA PHỞ BÒ SỬA XE CÀ PHÊ CÔ TƯ BÁNH MÌ GIỮ XE THỰC ĐƠN cà phê sữa đá bạc xỉu trà nước mía chua ' + SLOGANS.map(([text]) => text).join(' ')

/**
 * Paints the sign atlas at once, then again when the web font arrives: its style sheet loads late (index.html), so on
 * a cold load the first painting uses the fallback font.
 */
export function paintSigns() {
  if (SIGN.map) return
  const texture = SIGN.map = atlas(SIZE, paint)
  const c = (texture.image as HTMLCanvasElement).getContext('2d')!
  let done = false
  const repaint = () => document.fonts.load(`800 40px "Be Vietnam Pro"`, TEXT).then(faces => {
    if (done || !faces.length) return
    done = true
    paint(c, random(97))
    texture.needsUpdate = true
  }, () => {})
  repaint()
  document.querySelector('link[href*="Be+Vietnam+Pro"]')?.addEventListener('load', repaint, { once: true })
}
