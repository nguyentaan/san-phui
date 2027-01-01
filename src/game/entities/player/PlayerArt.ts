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

/**
 * The front of the head that a face cell covers, in metres around the middle of the head. The face is projected
 * straight from the front, so what is drawn here is what is seen.
 */
export const FACE = { width: 0.33, height: 0.33, bottom: -0.185 }
const INK = '#24100F'

const mix = (from: string, to: string, t: number) => `#${new THREE.Color(from).lerp(new THREE.Color(to), t).getHexString()}`

/** Adult proportions: small almond eyes, relaxed brows and a visible nose bridge. */
function footballFace(c: CanvasRenderingContext2D, expression: Expression, skin: string, eye: string) {
  const shadow = mix(skin, '#754731', 0.22)
  const ink = '#33251F'
  const happy = expression === 'joy', tense = expression === 'effort' || expression === 'focused'
  const upset = expression === 'dismay' || expression === 'pain'
  c.fillStyle = skin
  c.fillRect(0, 0, 256, 256)
  c.lineCap = c.lineJoin = 'round'
  const stroke = (points: number[][], color = ink, width = 3) => {
    c.beginPath()
    c.moveTo(points[0][0], points[0][1])
    for (const point of points.slice(1)) {
      if (point.length === 4) c.quadraticCurveTo(point[0], point[1], point[2], point[3])
      else c.lineTo(point[0], point[1])
    }
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  // Subtle cheek shade, with an open forehead free of painted fringe spikes.
  c.fillStyle = shadow
  c.beginPath()
  c.moveTo(235, 150)
  c.quadraticCurveTo(226, 213, 167, 242)
  c.quadraticCurveTo(214, 205, 235, 150)
  c.fill()
  // Restrained warm cheek tone adds face volume without changing the established eye/mouth identity.
  c.save()
  c.globalAlpha = 0.11
  c.fillStyle = mix(skin, '#D87563', 0.48)
  for (const x of [76, 180]) {
    c.beginPath()
    c.ellipse(x, 166, 17, 6, 0, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()
  for (const side of [-1, 1]) {
    const x = 128 + side * 48, y = 125
    const shut = happy || expression === 'blink' || expression === 'pain'
    if (shut) stroke([[x - 21, y + 1], [x, y + (happy ? -10 : 7), x + 21, y]], ink, 3.5)
    else {
      const h = tense ? 8 : upset ? 13 : 10
      c.beginPath()
      c.moveTo(x - 23, y)
      c.quadraticCurveTo(x, y - h, x + 23, y - 1)
      c.quadraticCurveTo(x, y + h, x - 23, y)
      c.save()
      c.clip()
      c.fillStyle = '#F6EFE3'
      c.fillRect(x - 25, y - 16, 50, 32)
      c.fillStyle = eye
      c.beginPath()
      c.arc(x, y, 9, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = '#201B18'
      c.beginPath()
      c.arc(x, y, 4.5, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = '#FFF7E8'
      c.fillRect(x - 3, y - 4, 2.5, 2.5)
      c.restore()
      stroke([[x - 23, y], [x, y - h, x + 23, y - 1]], ink, 3)
    }
    const inner = tense ? 104 : upset ? 96 : 99
    const outer = tense ? 97 : upset ? 104 : 98
    stroke([[x - side * 22, inner], [x, 94, x + side * 25, outer]], ink, 5)
  }
  stroke([[128, 137], [125, 153, 120, 166], [128, 171, 138, 166]], shadow, 4)
  stroke([[121, 173], [128, 176, 138, 172]], mix(skin, '#563728', 0.5), 2.5)
  if (happy || expression === 'effort' || expression === 'pain') {
    c.fillStyle = '#66372F'
    c.beginPath()
    c.ellipse(128, 204, happy ? 23 : 17, happy ? 12 : 9, 0, 0, Math.PI * 2)
    c.fill()
    stroke([[111, 199], [128, 203, 145, 198]], '#F7EBDB', 5)
  } else stroke(upset ? [[109, 209], [128, 199, 147, 208]] : [[108, 203], [128, 208, 148, 202]], '#724738', 3)
  stroke([[117, 219], [128, 221, 139, 218]], shadow, 2)
}

/**
 * One 256 × 256 face: eyes on the middle row, chin at the bottom edge. `gentle` is the neighbours' softer drawing,
 * without the players' painted shadows.
 */
export function face(c: CanvasRenderingContext2D, expression: Expression, skin: string, eye: string, gentle = false) {
  if (!gentle) return footballFace(c, expression, skin, eye)
  const shade = mix(skin, '#8A2F55', 0.24)
  c.fillStyle = skin
  c.fillRect(0, 0, 256, 256)
  c.lineCap = c.lineJoin = 'round'
  /** `path` is a list of points (x, y) and curves (control x, control y, x, y). */
  const trace = (path: number[][]) => {
    c.beginPath()
    c.moveTo(path[0][0], path[0][1])
    for (const p of path.slice(1)) if (p.length === 2) c.lineTo(p[0], p[1])
    else c.quadraticCurveTo(p[0], p[1], p[2], p[3])
  }
  const fill = (color: string | CanvasGradient, path: number[][]) => {
    trace(path)
    c.closePath()
    c.fillStyle = color
    c.fill()
  }
  const line = (width: number, color: string, path: number[][]) => {
    trace(path)
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    c.fill()
  }
  if (!gentle) {
    // The fringe's shadow across the forehead, cut in points.
    fill(shade, [[0, 0], [256, 0], [256, 112], [226, 86], [208, 92], [184, 66], [162, 84], [140, 62], [124, 98], [110, 66], [88, 80], [70, 62], [46, 90], [28, 80], [0, 112]])
    // Cheek plane and the far side of the jaw.
    fill(shade, [[232, 150], [222, 188, 196, 212], [176, 232, 146, 250], [182, 220], [204, 198, 232, 150]])
  }
  const happy = expression === 'joy', fierce = expression === 'effort', keen = fierce || expression === 'focused'
  for (const s of [-1, 1]) {
    const x = 128 + s * 50, y = 128
    /** A point `out` from the eye's middle towards the temple. */
    const p = (out: number, dy: number) => [x + s * out, y + dy]
    c.save()
    // Drawn a little larger than life, so the eyes still read at the match camera.
    c.translate(x, y)
    c.scale(1.1, 1.22)
    c.translate(-x, -y)
    if (happy) line(9, INK, [p(-27, 6), [x, y - 22, x + s * 30, y + 2]])
    else if (expression === 'blink') {
      line(8, INK, [p(-27, 2), [x, y + 14, x + s * 31, y - 4]])
      line(4, INK, [p(31, -4), p(39, -9)])
    } else if (expression === 'pain') line(9, INK, [p(28, -16), p(-18, 1), p(28, 16)])
    else {
      const dismay = expression === 'dismay'
      const h = (fierce ? 29 : expression === 'focused' ? 33 : dismay ? 44 : 41) * (gentle ? 1.12 : 1)
      // The inner corner drops and the outer one lifts: sharp, and sharper when fierce.
      const inner = fierce ? 0 : dismay ? -h * 0.3 : -h * 0.14, outer = dismay ? -h * 0.2 : -h * 0.52
      const bend = [x - s * 5, y - h * (fierce ? 0.62 : 0.82)]
      const shape = [p(-27, inner), [...bend, ...p(32, outer)], p(21, h * 0.34), [x + s * 4, y + h * 0.66, x - s * 17, y + h * 0.4]]
      c.save()
      trace(shape)
      c.closePath()
      c.clip()
      c.fillStyle = '#FFFDF8'
      c.fillRect(x - 45, y - 45, 90, 90)
      // The shadow of the upper lid on the white.
      fill('#BFC3D8', [p(-32, -45), p(38, -45), p(32, outer + 9), [...[bend[0], bend[1] + 17], ...p(-27, inner + 7)]])
      // A tall iris, dark at the top and lit from below, with two crisp highlights.
      const rx = dismay ? 11 : 15.5, ry = dismay ? 15 : Math.max(19, h * 0.66), cy = y - 1 + (dismay ? 3 : 0), cx = x - s * 2
      oval(cx, cy, rx + 2, ry + 2, INK)
      oval(cx, cy, rx, ry, mix(eye, '#120808', 0.6))
      // Cel bands of light rising from the bottom of the iris.
      oval(cx, cy + ry * 0.3, rx * 0.85, ry * 0.66, eye)
      oval(cx, cy + ry * 0.62, rx * 0.6, ry * 0.3, mix(eye, '#FFC873', 0.65))
      oval(cx, cy - 1, rx * 0.42, ry * 0.46, '#0C0506')
      fill('#FFFFFF', [[cx - 11, cy - h * 0.2], [cx - 2, cy - h * 0.29], [cx - 3, cy - h * 0.04], [cx - 9, cy - h * 0.01]])
      oval(cx + 6, cy + h * 0.22, 3, 3.5, '#FFFFFF')
      c.restore()
      // The heavy upper lash, thickest towards the temple and flicked off the corner.
      fill(INK, [p(-29, inner + 2), p(-27, inner - 3), [bend[0], bend[1] - (gentle ? 6 : 8), ...p(31, outer - (gentle ? 6 : 9))], p(43, outer - 12), p(33, outer + 2), p(28, outer + 5), [bend[0], bend[1] + 6, ...p(-27, inner + 3)]])
      line(3.5, INK, [p(32, outer), p(22, h * 0.3)])
      line(4, INK, [p(20, h * 0.4), [x + s * 8, y + h * 0.62, x - s * 7, y + h * 0.55]])
      line(2.5, mix(skin, '#4A1520', 0.55), [p(-20, inner - 11), [bend[0], bend[1] - 17, ...p(28, outer - 18)]])
    }
    c.restore()
    // Strong slanted brows carry the mood: calm and sure, down hard for effort, up for dismay and pain.
    const [from, to] = fierce ? [106, 69] : expression === 'focused' ? [96, 74] : expression === 'dismay' || expression === 'pain' ? [72, 92] : happy ? [82, 79] : [84, 77]
    const thick = gentle ? 8 : 13, rise = expression === 'dismay' || expression === 'pain' ? 4 : -5
    const mid = [x + s * 10, (from + to) / 2 + rise]
    fill(INK, [[x - s * 30, from - 2], [...[mid[0], mid[1] - thick * 0.55], x + s * 39, to], [mid[0], mid[1] + thick * 0.45, x - s * 27, from + thick - 2]])
    if (keen && !gentle) {
      line(3.5, mix(skin, '#6A1F30', 0.6), [p(20, 30), p(34, 23)])
      line(3, mix(skin, '#6A1F30', 0.6), [p(24, 38), p(33, 33)])
    }
  }
  // A frown line between fierce brows.
  if (fierce && !gentle) line(3.5, INK, [[126, 96], [130, 111]])
  // The nose is only a wedge of shadow and a short stroke.
  fill(shade, [[131, 150], [140, 175], [129, 176]])
  line(3.5, mix(skin, '#4A1520', 0.7), [[121, 178], [130, 177]])
  const lip = mix(skin, '#5A1A28', 0.35)
  const open = (path: number[][], teeth?: number[][]) => {
    fill('#6E1A22', path)
    c.save()
    c.clip()
    if (teeth) fill('#FFF8EE', teeth)
    else oval(128, 232, 26, 16, '#D4606A')
    c.restore()
    line(4.5, INK, [...path, path[0].slice(-2)])
  }
  if (happy) open([[96, 193], [128, 201, 164, 189], [150, 232, 126, 233], [104, 228, 96, 193]], [[90, 180], [170, 180], [170, 201], [128, 210, 90, 204]])
  else if (fierce) {
    // Teeth bared in a shout.
    const teeth = [[101, 195], [128, 201, 157, 191], [150, 217], [128, 212, 107, 218]]
    fill('#FFF8EE', teeth)
    line(3, INK, [[104, 206], [128, 208, 153, 204]])
    for (const x of [118, 130, 142]) line(2, lip, [[x, 199], [x, 214]])
    line(4.5, INK, [...teeth, teeth[0]])
  } else if (expression === 'pain') open([[104, 201], [128, 186, 152, 198], [143, 228], [128, 233, 112, 227]], [[90, 180], [170, 180], [170, 201], [128, 196, 90, 204]])
  else if (expression === 'dismay') {
    open([[114, 208], [129, 195, 144, 206], [129, 214, 114, 208]])
    fill('#9BD8F5', [[222, 66], [236, 90, 226, 99], [212, 102, 222, 66]])
  } else {
    // Restrained: a firm line, lifted at one corner when calm.
    line(4.5, INK, expression === 'focused' ? [[113, 204], [144, 202]] : [[110, 201], [126, 209, 147, 198]])
    line(3, lip, [[120, 216], [137, 215]])
  }
}

export interface Art { number: number; shirt: string; digit: string; skin: string; eye: string }

export function paintAtlas({ number, shirt, digit, skin, eye }: Art) {
  const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT })
  const c = canvas.getContext('2d') as CanvasRenderingContext2D
  EXPRESSIONS.forEach((expression, i) => {
    const [x, y] = RECT.face(i)
    c.setTransform(1, 0, 0, 1, x, y)
    c.save()
    c.beginPath()
    c.rect(0, 0, CELL, CELL)
    c.clip()
    face(c, expression, skin, eye)
    c.restore()
  })
  c.setTransform(1, 0, 0, 1, 0, 0)

  // The shirt, unrolled: the back in the middle, the chest at the two ends (`SHIRT_U` in PlayerRig.ts).
  const [tx, ty, tw, th] = RECT.torso
  c.save()
  c.beginPath()
  c.rect(tx, ty, tw, th)
  c.clip()
  c.fillStyle = shirt
  c.fillRect(tx, ty, tw, th)
  // Big italic number.
  c.translate(tx + tw / 2, ty + th * 0.46)
  c.transform(number > 9 ? 0.74 : 0.9, 0, -0.17, 1, 0, 0)
  c.font = `italic 900 ${number > 9 ? 120 : 134}px Arial Black, Arial`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'miter'
  c.miterLimit = 3
  c.lineWidth = 15
  c.strokeStyle = '#2A1512'
  c.strokeText(String(number), 0, 0, 200)
  c.fillStyle = digit
  c.fillText(String(number), 0, 0, 200)
  c.restore()

  const [bx, by, bw, bh] = [tx + tw - 28, ty + 68, 19, 23]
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
