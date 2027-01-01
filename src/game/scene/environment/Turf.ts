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

/** A ragged patch, in metres from the centre spot: a lumpy outline with grass-like teeth. */
function patch(ctx: CanvasRenderingContext2D, next: () => number, px: number, pz: number, x: number, z: number, rx: number, rz: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  const lump = next() * 6
  for (let i = 0; i < 64; i++) {
    const a = i / 64 * Math.PI * 2
    const far = 0.82 + 0.14 * Math.sin(a * 3 + lump) + 0.1 * Math.sin(a * 5 - lump * 2) + (i % 2 ? 0.09 * next() : -0.05 * next())
    ctx.lineTo(WIDTH / 2 + (x + Math.cos(a) * rx * far) * px, HEIGHT / 2 + (z + Math.sin(a) * rz * far) * pz)
  }
  ctx.fill()
}

/** Where feet have worn the grass to sand: x, z, half length, half width. Goal mouths, centre spot and the busy paths. */
const WORN = [
  [-18.0, 0, 2.2, 2.9], [18.0, 0, 2.2, 2.9], [0, 0, 1.9, 1.5],
  [-11.0, 0.25, 1.6, 1.0], [11.0, -0.25, 1.6, 1.0], [-6.2, 1.1, 1.8, 0.65], [6.6, -1.0, 1.9, 0.65], [-14.1, -0.6, 1.3, 0.85], [14.3, 0.7, 1.3, 0.85],
  [-7.9, -6.9, 2.4, 0.9], [8.9, 6.7, 2.5, 0.9], [2.3, 4.4, 1.2, 0.65], [-18.2, 9.2, 1.0, 0.75], [18.2, -9.2, 1.0, 0.75],
]

/** Hand-painted grass of a much used pitch: mowing stripes, sun patches, sandy wear, short blades and tufts. */
export function createTurf(halfLength: number, halfWidth: number) {
  const px = WIDTH / (halfLength * 2), pz = HEIGHT / (halfWidth * 2)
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
      ctx.globalAlpha = 1
    }
    stroke(['#8FCB3F', '#3C8C34', '#B4D24A', '#2F8049'], 420, 46, 24, 0.13)
    // Sun on the grass in crisp patches.
    ctx.globalAlpha = 0.65
    for (const [x, z, rx, rz] of [[-11.5, -3.9, 6, 3], [-3.6, 5.7, 6.5, 2.8], [6.9, -4.7, 6.2, 2.8], [14.4, 4.2, 4.8, 3.2], [-16.2, 6.8, 3.6, 2.4], [2.2, 0.7, 4.4, 2.4]]) {
      patch(ctx, next, px, pz, x, z, rx, rz, '#B4DC45')
    }
    ctx.globalAlpha = 1
    for (const [x, z, rx, rz] of WORN) {
      ctx.globalAlpha = 0.7
      patch(ctx, next, px, pz, x, z, rx * 1.22, rz * 1.28, '#A9B844')
      ctx.globalAlpha = 0.9
      patch(ctx, next, px, pz, x, z, rx, rz, '#AD884A')
      ctx.globalAlpha = 0.8
      patch(ctx, next, px, pz, x - rx * 0.1, z - rz * 0.1, rx * 0.6, rz * 0.55, '#B89455')
      // Grit and footmarks.
      ctx.globalAlpha = 0.5
      for (let i = 0; i < rx * rz * 14; i++) {
        patch(ctx, next, px, pz, x + (next() - 0.5) * rx * 1.3, z + (next() - 0.5) * rz * 1.3, 0.04 + next() * 0.07, 0.03 + next() * 0.04, next() < 0.6 ? '#846638' : '#CFAE6C')
      }
    }
    ctx.globalAlpha = 1
    stroke(['#A9DB4C', '#2F7A2E', '#CBE05C'], 2600, 9, 3, 0.3)
    // Uneven tufts that have held on, thickest round the worn places.
    ctx.lineCap = 'round'
    for (let i = 0; i < 320; i++) {
      const worn = WORN[i % WORN.length], a = next() * Math.PI * 2
      const x = i < 190 ? WIDTH / 2 + (worn[0] + Math.cos(a) * worn[2] * (0.8 + next() * 0.4)) * px : next() * WIDTH
      const y = i < 190 ? HEIGHT / 2 + (worn[1] + Math.sin(a) * worn[3] * (0.8 + next() * 0.4)) * pz : next() * HEIGHT
      for (let b = -2; b <= 2; b++) {
        ctx.strokeStyle = b % 2 ? '#7FBF3A' : '#3E8A30'
        ctx.lineWidth = 2.2
        ctx.beginPath()
        const tall = 9 - Math.abs(b) * 2 + next() * 4
        ctx.moveTo(x + b * 1.5, y)
        ctx.quadraticCurveTo(x + b * 2, y - tall * 0.8, x + b * 4 + next() * 3, y - tall)
        ctx.stroke()
      }
    }
  })
}

/**
 * Shade of leaf canopies, multiplied over the turf: white is sun, violet is shade.
 * Dense under the crowns at the corners and far side; lighter, clean shapes further in.
 */
export function createDapples(halfLength: number, halfWidth: number) {
  const px = WIDTH / (halfLength * 2), pz = HEIGHT / (halfWidth * 2)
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
      ctx.fillStyle = '#A2AAE8'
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
    // Further in, the shade of high crowns: a few large clean shapes, lighter, with loose leaves round them.
    ctx.fillStyle = '#C3CAF2'
    for (const [x, z, rx, rz] of [[-8.6, 3.0, 4.3, 1.85], [9.8, 2.0, 4.0, 2.1], [-3.7, -6.4, 3.7, 1.6], [2.0, 8.1, 5.5, 1.85]]) {
      patch(ctx, next, px, pz, x, z, rx, rz, '#C3CAF2')
    }
  })
}


/** Fresh, striped emerald artificial turf for the compact market venue. No tree-shadow overlay. */
export function createMarketTurf() {
  return paint((ctx, next) => {
    for (let i=0;i<12;i++) {
      ctx.fillStyle=i%2 ? '#389D73' : '#2F8769'
      ctx.fillRect(i*WIDTH/12,0,WIDTH/12+1,HEIGHT)
    }
    for(let i=0;i<5600;i++) {
      ctx.fillStyle=next()<.5?'#a9dba029':'#164b4430'
      const x=next()*WIDTH,y=next()*HEIGHT
      ctx.fillRect(x,y,1+next()*4,.6+next()*1.8)
    }
    // Fine seams between rolls, and very slight wear at either goal.
    ctx.fillStyle='#c2dfbb24'
    for(let i=1;i<12;i++)ctx.fillRect(i*WIDTH/12,0,1.3,HEIGHT)
    for(const x of [0,WIDTH]){
      const g=ctx.createRadialGradient(x,HEIGHT/2,0,x,HEIGHT/2,HEIGHT*.25)
      g.addColorStop(0,'#bdab7138');g.addColorStop(1,'#bdab7100')
      ctx.fillStyle=g;ctx.fillRect(x-HEIGHT*.25,HEIGHT*.25,HEIGHT*.5,HEIGHT*.5)
    }
  })
}
