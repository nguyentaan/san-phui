import * as THREE from 'three'
import { random } from './Turf'

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  draw(ctx, width, height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** B40 chain-link diamond mesh (alpha map). Thin lines keep it from dominating the pitch. */
export function createChainLinkTexture(repeatX: number, repeatY: number): THREE.CanvasTexture {
  const texture = canvasTexture(32, 32, (ctx) => {
    ctx.clearRect(0, 0, 32, 32)
    ctx.strokeStyle = '#B7C3C9'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(0, 16)
    ctx.lineTo(32, 16)
    ctx.moveTo(16, 0)
    ctx.lineTo(16, 32)
    ctx.moveTo(-16, 16)
    ctx.lineTo(16, -16)
    ctx.moveTo(0, 32)
    ctx.lineTo(32, 0)
    ctx.moveTo(16, 48)
    ctx.lineTo(48, 16)
    ctx.moveTo(-16, 16)
    ctx.lineTo(16, 48)
    ctx.moveTo(0, 0)
    ctx.lineTo(32, 32)
    ctx.moveTo(16, 16)
    ctx.lineTo(48, 48)
    ctx.stroke()
  })
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(repeatX, repeatY)
  return texture
}

/** Corrugated metal roofing sheet texture. */
export function createCorrugatedTexture(base: string, shade: string): THREE.CanvasTexture {
  const texture = canvasTexture(64, 64, (ctx) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, 64, 64)
    ctx.fillStyle = shade
    for (let x = 0; x < 64; x += 8) {
      ctx.fillRect(x, 0, 3, 64)
    }
    ctx.fillStyle = 'rgba(255,255,255,0.10)'
    for (let x = 4; x < 64; x += 8) {
      ctx.fillRect(x, 0, 1, 64)
    }
  })
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(2, 2)
  return texture
}

/** The near pavement, 10 m by 5 m: hand-drawn joints, stains and a few fallen leaves. Repeats along the street. */
export function createPavingTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(1024, 512, (ctx, w, h) => {
    const next = random(41)
    const tile = w / 16
    ctx.fillStyle = '#C6AE90'
    ctx.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += tile) {
      for (let x = 0; x < w; x += tile) {
        ctx.fillStyle = ['#CDB597', '#C2A98C', '#D1BA9A', '#BEA68D', '#C9AC93'][Math.floor(next() * 5)]
        ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4)
      }
    }
    const patch = (x: number, y: number, rx: number, ry: number, color: string) => {
      ctx.fillStyle = color
      // Drawn again one width over, so a patch on the seam continues on the other side.
      for (const shift of [-w, 0, w]) {
        ctx.beginPath()
        ctx.ellipse(x + shift, y, rx, ry, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    for (let i = 0; i < 90; i++) patch(next() * w, next() * h, 14 + next() * 60, 8 + next() * 30, next() < 0.5 ? 'rgba(110,80,70,0.09)' : 'rgba(255,238,210,0.12)')
    // Joints, wandering a little.
    ctx.strokeStyle = 'rgba(112,82,68,0.7)'
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    for (let y = 0; y <= h; y += tile) {
      for (let x = 0; x < w; x += tile) {
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.quadraticCurveTo(x + tile / 2, y + (next() - 0.5) * 5, x + tile, y)
        ctx.moveTo(x, y)
        ctx.quadraticCurveTo(x + (next() - 0.5) * 5, y + tile / 2, x, y + tile)
        ctx.stroke()
      }
    }
    for (let i = 0; i < 26; i++) {
      const x = 20 + next() * (w - 40), y = 20 + next() * (h - 40), angle = next() * Math.PI, size = 9 + next() * 6
      ctx.fillStyle = ['#8FA44E', '#C9A24A', '#B9764A'][i % 3]
      ctx.strokeStyle = '#6A4030'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.ellipse(x, y, size, size * 0.45, angle, 0, Math.PI * 2)
      ctx.fill()
      ctx.moveTo(x - Math.cos(angle) * size * 1.4, y - Math.sin(angle) * size * 1.4)
      ctx.lineTo(x + Math.cos(angle) * size * 0.8, y + Math.sin(angle) * size * 0.8)
      ctx.stroke()
    }
  })
  texture.wrapS = THREE.RepeatWrapping
  texture.repeat.set(84 / 10.2, 1)
  return texture
}

/** Painted afternoon sky for the inside of a dome: blue above, peach at the horizon, big soft clouds. */
export function createSkyTexture(): THREE.CanvasTexture {
  return canvasTexture(2048, 1024, (ctx, w, h) => {
    // The horizon is halfway down the canvas; the camera sees only the sky just above it.
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#3F8FE0')
    g.addColorStop(0.36, '#6FBDF2')
    g.addColorStop(0.45, '#BFE3F2')
    g.addColorStop(0.5, '#F9DDB2')
    g.addColorStop(1, '#F6DDB8')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    const puffs = (cx: number, cy: number, r: number, color: string) => {
      ctx.fillStyle = color
      ctx.beginPath()
      for (const [x, y, s] of [[-1.5, 0.25, 0.6], [-0.75, -0.15, 0.9], [0.15, -0.45, 1.1], [1, -0.05, 0.85], [1.7, 0.3, 0.55], [0, 0.3, 1]]) {
        ctx.moveTo(cx + x * r + s * r, cy + y * r)
        ctx.arc(cx + x * r, cy + y * r, s * r, 0, Math.PI * 2)
      }
      ctx.fill()
    }
    for (let i = 0; i < 16; i++) {
      const x = (i + 0.3 * Math.sin(i * 7)) * w / 16
      const y = h * (0.44 - 0.07 * Math.abs(Math.sin(i * 2.3)))
      const r = 24 + 26 * Math.abs(Math.sin(i * 4.1))
      puffs(x, y + r * 0.2, r, '#C9C3EE')
      puffs(x - r * 0.1, y, r * 0.93, '#FFF4E4')
    }
  })
}

/** National flag of Vietnam: red field, yellow five-point star. */
export function createFlagTexture(): THREE.CanvasTexture {
  return canvasTexture(300, 200, (ctx, w, h) => {
    ctx.fillStyle = '#DA251D'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#FFD93B'
    const cx = w / 2
    const cy = h / 2
    ctx.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const rad = i % 2 === 0 ? 62 : 25
      const x = cx + Math.cos(a) * rad
      const y = cy + Math.sin(a) * rad
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.fill()
  })
}
