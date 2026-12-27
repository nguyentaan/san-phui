import * as THREE from 'three'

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

const VIET_FONT = '"Be Vietnam Pro", "Segoe UI", Tahoma, sans-serif'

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

/** Alternating striped cloth for awnings and parasols. */
export function createStripedTexture(colorA: string, colorB: string, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const texture = canvasTexture(64, 64, (ctx) => {
    ctx.fillStyle = colorA
    ctx.fillRect(0, 0, 64, 64)
    ctx.fillStyle = colorB
    ctx.fillRect(0, 0, 32, 64)
  })
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(repeatX, repeatY)
  return texture
}

/** Corrugated metal roofing sheet (ti-tôn) texture. */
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

/** Generic Vietnamese sign board (single or two-line). */
export function createSignTexture(
  lines: string[],
  background: string,
  colors: string[],
  options: { width?: number; height?: number; fontSizes?: number[]; border?: string; borderWidth?: number } = {},
): THREE.CanvasTexture {
  const width = options.width ?? 512
  const height = options.height ?? 128
  const border = options.border
  const borderWidth = options.borderWidth ?? 5
  return canvasTexture(width, height, (ctx) => {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, width, height)
    if (border) {
      ctx.strokeStyle = border
      ctx.lineWidth = borderWidth
      ctx.strokeRect(borderWidth, borderWidth, width - borderWidth * 2, height - borderWidth * 2)
    }
    const sizes = options.fontSizes ?? lines.map(() => Math.floor(height * 0.5))
    const totalHeight = sizes.reduce((a, b) => a + b, 0)
    let cursor = (height - totalHeight) / 2
    lines.forEach((line, i) => {
      const size = sizes[i]
      ctx.fillStyle = colors[i] ?? colors[0]
      ctx.font = `900 ${size}px ${VIET_FONT}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      ctx.fillText(line, width / 2, cursor + size * 0.04)
      cursor += size
    })
  })
}

/** Main far-side venue banner: "SÂN BÓNG MINI SÀI GÒN" with a football on the right. */
export function createBannerTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, 256, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, h)
    gradient.addColorStop(0, '#25499F')
    gradient.addColorStop(1, '#17327D')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#F2E8D5'
    ctx.lineWidth = 6
    ctx.strokeRect(8, 8, w -16, h - 16)

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#F6EEDC'
    ctx.font = `900 74px ${VIET_FONT}`
    ctx.fillText('SÂN BÓNG MINI', 420, 82)
    ctx.fillStyle = '#F6C445'
    ctx.font = `900 96px ${VIET_FONT}`
    ctx.fillText('SÀI GÒN', 420, 178)

    // Stylised football
    const cx = 856
    const cy = 128
    const r = 74
    ctx.fillStyle = '#F6F1E7'
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#16213A'
    ctx.lineWidth = 6
    ctx.stroke()
    ctx.fillStyle = '#16213A'
    // centre pentagon
    const pent = (px: number, py: number, rad: number, rot: number) => {
      ctx.beginPath()
      for (let i = 0; i < 5; i++) {
        const a = rot + (i * Math.PI * 2) / 5
        const x = px + Math.cos(a) * rad
        const y = py + Math.sin(a) * rad
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
      ctx.fill()
    }
    pent(cx, cy, 24, -Math.PI / 2)
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5
      pent(cx + Math.cos(a) * 50, cy + Math.sin(a) * 50, 14, a + Math.PI / 2)
      ctx.strokeStyle = '#16213A'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24)
      ctx.lineTo(cx + Math.cos(a) * 50, cy + Math.sin(a) * 50)
      ctx.stroke()
    }
    // deco lines on left
    ctx.strokeStyle = 'rgba(242,232,213,0.5)'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(34, 200)
    ctx.lineTo(150, 200)
    ctx.stroke()
  })
}

export function createMenuBoardTexture(): THREE.CanvasTexture {
  return canvasTexture(160, 224, (ctx, w, h) => {
    ctx.fillStyle = '#23292B'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#9A7B52'
    ctx.lineWidth = 8
    ctx.strokeRect(4, 4, w - 8, h - 8)
    ctx.fillStyle = '#F2E8D5'
    ctx.font = `900 26px ${VIET_FONT}`
    ctx.textAlign = 'center'
    ctx.fillText('MENU', w / 2, 42)
    const rows = ['CÀ PHÊ SỮA', 'TRÀ ĐÀO', 'NƯỚC MÍA', 'STING', 'SODA']
    ctx.font = `bold 15px ${VIET_FONT}`
    rows.forEach((row, i) => {
      ctx.fillStyle = i % 2 === 0 ? '#F2C14E' : '#F2E8D5'
      ctx.fillText(row, w / 2, 82 + i * 28)
    })
  })
}

/** Deep navy Saigon night-sky gradient mapped onto a large inverted sky dome. */
export function createSkyTexture(): THREE.CanvasTexture {
  return canvasTexture(16, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#040916')
    g.addColorStop(0.4, '#09152C')
    g.addColorStop(0.62, '#102146')
    g.addColorStop(0.8, '#1D3463')
    g.addColorStop(0.9, '#2A457A')
    g.addColorStop(1, '#1B2C50')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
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
