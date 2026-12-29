import { CanvasTexture, SRGBColorSpace } from 'three'

const WIDTH = 1024
const HEIGHT = 640

/** Repeatable random numbers, so the paint looks the same every time. */
export function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

function paint(draw: (ctx: CanvasRenderingContext2D, next: () => number) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  draw(canvas.getContext('2d')!, random(723))
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** Hand-painted grass: soft mowing stripes, broad patches and short blade strokes. */
export function createTurf() {
  return paint((ctx, next) => {
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 ? '#68B537' : '#519E31'
      ctx.fillRect(i * WIDTH / 10, 0, WIDTH / 10 + 1, HEIGHT)
    }
    const stroke = (colors: string[], count: number, length: number, thick: number, alpha: number) => {
      ctx.globalAlpha = alpha
      ctx.lineCap = 'round'
      for (let i = 0; i < count; i++) {
        const x = next() * WIDTH, y = next() * HEIGHT, angle = -1.2 + next() * 0.8
        const size = length * (0.5 + next())
        ctx.strokeStyle = colors[Math.floor(next() * colors.length)]
        ctx.lineWidth = thick * (0.5 + next())
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.quadraticCurveTo(x + Math.cos(angle) * size * 0.5 + 3, y + Math.sin(angle) * size * 0.5, x + Math.cos(angle) * size, y + Math.sin(angle) * size)
        ctx.stroke()
      }
    }
    stroke(['#8FCB3F', '#3C8C34', '#B4D24A', '#2F8049'], 420, 46, 24, 0.13)
    stroke(['#A9DB4C', '#2F7A2E', '#CBE05C'], 3200, 9, 3, 0.3)
  })
}

/**
 * Shade of leaf canopies, multiplied over the turf: white is sun, violet is shade.
 * The crowns hang over the corners and the far side; the middle stays clear.
 */
export function createDapples() {
  return paint((ctx, next) => {
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, WIDTH, HEIGHT)
    const leaf = (x: number, y: number, size: number) => {
      ctx.beginPath()
      ctx.ellipse(x, y, size, size * 0.55, next() * Math.PI, 0, Math.PI * 2)
      ctx.fill()
    }
    // x, y, reach in pixels; y = 0 is the far touchline.
    const crowns = [[80, 60, 190], [255, -5, 140], [790, 0, 165], [950, 100, 160], [40, 540, 150], [985, 590, 185]]
    for (const [cx, cy, reach] of crowns) {
      // A dense heart and a ragged rim of single leaves.
      ctx.fillStyle = '#9AA2E4'
      for (let i = 0; i < 150; i++) {
        const angle = next() * Math.PI * 2, far = Math.sqrt(next()) * reach
        leaf(cx + Math.cos(angle) * far, cy + Math.sin(angle) * far * 0.8, far > reach * 0.7 ? 11 + next() * 8 : 20 + next() * 16)
      }
      ctx.fillStyle = '#FFFFFF'
      for (let i = 0; i < 38; i++) {
        const angle = next() * Math.PI * 2, far = Math.sqrt(next()) * reach
        leaf(cx + Math.cos(angle) * far, cy + Math.sin(angle) * far * 0.8, 5 + next() * 8)
      }
    }
  })
}
