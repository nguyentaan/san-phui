import * as THREE from 'three'

/**
 * One small painted atlas per player: seven faces, the shirt number, the badge and a white patch for everything
 * that is coloured by its vertices. Original art, drawn in code.
 */
export const EXPRESSIONS = ['neutral', 'focused', 'effort', 'joy', 'dismay', 'pain', 'blink'] as const
export type Expression = typeof EXPRESSIONS[number]

const WIDTH = 1024, HEIGHT = 512, CELL = 256
/** Pixel rectangles [x, y, width, height] in the atlas. */
export const RECT = {
  face: (i: number) => [(i % 4) * CELL, Math.floor(i / 4) * CELL, CELL, CELL],
  torso: [768, 256, 256, 240],
  white: [880, 502, 32, 8],
}

/** Moves a part's 0..1 texture coordinates into a rectangle of the atlas. */
export function mapTo(uv: THREE.BufferAttribute, [x, y, w, h]: number[]) {
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / WIDTH, 1 - (y + (1 - uv.getY(i)) * h) / HEIGHT)
}

/** The face patch is wider than tall in metres, so faces are drawn on a 256 × 165 sheet and stretched into a square cell. */
export const FACE_HEIGHT = 165
const INK = '#2A1512'

export function face(c: CanvasRenderingContext2D, expression: Expression, skin: string, eye: string) {
  c.fillStyle = skin
  c.fillRect(0, 0, 256, FACE_HEIGHT)
  c.lineCap = c.lineJoin = 'round'
  const line = (width: number, color: string, points: number[]) => {
    c.strokeStyle = color
    c.lineWidth = width
    c.beginPath()
    c.moveTo(points[0], points[1])
    if (points.length === 6) c.quadraticCurveTo(points[2], points[3], points[4], points[5])
    else for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
    c.stroke()
  }
  const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    c.fill()
  }
  const happy = expression === 'joy'
  for (const s of [-1, 1]) {
    const x = 128 + s * 62
    oval(x + s * 16, 108, 19, 9, happy ? 'rgba(236,70,70,0.5)' : 'rgba(236,84,70,0.3)')
    if (happy) line(10, INK, [x - 23, 80, x, 46, x + 23, 80])
    else if (expression === 'blink') line(8, INK, [x - 24, 72, x, 86, x + 24, 72])
    else if (expression === 'pain') line(9, INK, [x + s * 22, 56, x - s * 16, 73, x + s * 22, 90])
    else {
      c.save()
      c.translate(x, 74)
      c.scale(1.32, 1.3)
      c.translate(-x, -74)
      const open = expression === 'effort' ? 0.7 : expression === 'focused' ? 0.84 : 1
      const ry = 29 * open, y = 72 + 29 - ry - (expression === 'dismay' ? -3 : 0)
      oval(x, y, 24, ry, '#FFFDF6')
      // Iris, pupil and two highlights keep the eye alive at any size.
      const look = expression === 'dismay' ? 7 : 2
      oval(x - s * 3, y + look, 19, Math.min(ry - 1, 26), eye)
      oval(x - s * 3, y + look + 2, 12, Math.min(ry - 5, 17), '#160C0B')
      oval(x - s * 3 - 7, y + look - 8 * open, 7, 8 * open, '#FFFFFF')
      oval(x - s * 3 + 8, y + look + 10 * open, 3.5, 3.5, '#FFFFFF')
      line(11, INK, [x - 26, y - ry * 0.55, x, y - ry * 1.28, x + 26, y - ry * 0.55])
      line(5, INK, [x + s * 25, y - ry * 0.6, x + s * 32, y - ry * 0.8])
      c.restore()
    }
    // Thick dark brows carry the mood: inner end down for effort, up for dismay and pain.
    const [inner, outer] = expression === 'effort' ? [46, 20] : expression === 'focused' ? [37, 27] : expression === 'dismay' || expression === 'pain' ? [18, 36] : happy ? [18, 22] : [28, 28]
    // Raised clear of the big eyes.
    line(15, INK, [x - s * 27, inner - 9, x, (inner + outer) / 2 - 15, x + s * 30, outer - 9])
  }
  line(4, 'rgba(120,52,32,0.75)', [131, 99, 136, 107, 127, 109])
  // Drawn a little larger than life, so it shows from the side.
  c.translate(128, 130)
  c.scale(1.25, 1.2)
  c.translate(-128, -130)
  const mouth = (top: number[], bottom: number[], teeth: boolean) => {
    c.fillStyle = '#7A1F24'
    c.beginPath()
    c.moveTo(top[0], top[1])
    c.quadraticCurveTo(top[2], top[3], top[4], top[5])
    c.quadraticCurveTo(bottom[0], bottom[1], top[0], top[1])
    c.fill()
    if (teeth) line(7, '#FFF8EC', [top[0] + 8, top[1] + 4, top[2], top[3] + 3, top[4] - 8, top[5] + 4])
    line(4.5, INK, top)
    line(4.5, INK, [top[4], top[5], bottom[0], bottom[1], top[0], top[1]])
  }
  if (happy) mouth([92, 120, 128, 128, 164, 120], [128, 184], true)
  else if (expression === 'effort') {
    c.fillStyle = '#FFF8EC'
    c.beginPath()
    c.ellipse(128, 135, 27, 14, 0, 0, Math.PI * 2)
    c.fill()
    line(4, INK, [103, 135, 153, 135])
    for (const x of [117, 128, 139]) line(3, INK, [x, 124, x, 146])
    c.strokeStyle = INK
    c.lineWidth = 4.5
    c.beginPath()
    c.ellipse(128, 135, 27, 14, 0, 0, Math.PI * 2)
    c.stroke()
  } else if (expression === 'pain') mouth([98, 142, 128, 110, 158, 142], [128, 172], true)
  else if (expression === 'dismay') {
    mouth([106, 141, 128, 122, 150, 141], [128, 137], false)
    oval(214, 58, 8, 13, '#9BD8F5')
  } else if (expression === 'focused') line(6, INK, [112, 133, 144, 131])
  else line(6, INK, [108, 127, 128, 143, 148, 127])
}

export interface Art { number: number; shirt: string; digit: string; skin: string; eye: string }

export function paintAtlas({ number, shirt, digit, skin, eye }: Art) {
  const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT })
  const c = canvas.getContext('2d') as CanvasRenderingContext2D
  EXPRESSIONS.forEach((expression, i) => {
    const [x, y] = RECT.face(i)
    c.setTransform(1, 0, 0, CELL / FACE_HEIGHT, x, y)
    face(c, expression, skin, eye)
  })
  c.setTransform(1, 0, 0, 1, 0, 0)

  // The shirt, unrolled: the back in the middle, the chest at the two ends (`SHIRT_U` in PlayerRig.ts).
  const [tx, ty, tw, th] = RECT.torso
  c.fillStyle = shirt
  c.fillRect(tx, ty, tw, th)
  c.save()
  // Texels are not square on the shirt: 125 across the number's 0.31 m, 570 down each metre.
  c.translate(tx + tw / 2, ty + th * 0.47)
  c.scale(0.7, 1)
  c.font = `900 ${number > 9 ? 132 : 150}px Arial Black, Arial`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.lineWidth = 14
  c.strokeStyle = '#2A1512'
  c.strokeText(String(number), 0, 0, 230)
  c.fillStyle = digit
  c.fillText(String(number), 0, 0, 230)
  c.restore()

  const [bx, by, bw, bh] = [tx + tw - 29, ty + 58, 26, 31]
  c.fillStyle = '#FFDC45'
  c.fillRect(bx - 3, by - 3, bw + 6, bh + 6)
  c.fillStyle = '#E52229'
  c.fillRect(bx, by, bw, bh)
  c.fillStyle = '#FFDC45'
  c.beginPath()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.17 : 0.4
    c.lineTo(bx + bw / 2 + bw * r * Math.sin(i * Math.PI / 5), by + bh / 2 - bh * r * Math.cos(i * Math.PI / 5))
  }
  c.fill()

  c.fillStyle = '#FFFFFF'
  c.fillRect(RECT.white[0] - 16, RECT.white[1] - 6, RECT.white[2] + 32, RECT.white[3] + 10)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}
