import { CanvasTexture, SRGBColorSpace } from 'three'

/** A single mipmapped surface for the stripes, grass grain and floodlit patches. */
export function createTurf() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 640
  const ctx = canvas.getContext('2d')!
  const pixels = ctx.createImageData(canvas.width, canvas.height)
  let seed = 723
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const grain = (seed / 4294967296 - 0.5) * 24
      const u = x / canvas.width, v = y / canvas.height
      const stripe = Math.floor(u * 10) % 2 ? 9 : 0
      const edge = 16 * ((u - 0.5) ** 2 + (v - 0.5) ** 2)
      const lighting = 6 * Math.cos((v - 0.5) * Math.PI) - edge
      const tone = stripe + grain + lighting
      const i = (y * canvas.width + x) * 4
      pixels.data[i] = 34 + tone * 0.7
      pixels.data[i + 1] = 133 + tone
      pixels.data[i + 2] = 78 + tone * 0.6
      pixels.data[i + 3] = 255
    }
  }
  ctx.putImageData(pixels, 0, 0)
  const surface = new CanvasTexture(canvas)
  surface.colorSpace = SRGBColorSpace
  surface.anisotropy = 4
  return surface
}
