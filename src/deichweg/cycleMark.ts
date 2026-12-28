import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat } from 'three'

// Paint stencil in drawing units. Wheel rings, two frame triangles, a hand bar,
// a top tube and one forward chevron. One channel, no font or external image.
export function cycleMark() {
  const size = 192
  const pixels = new Uint8Array(size ** 2)
  function stroke(x: number, y: number, a: number, b: number, width: number, radius = 0) {
    const dx = a - x,
      dy = b - y
    const radiusMax = width + radius + 1
    const bottom = Math.max(0, Math.floor(Math.min(y, b) - radiusMax))
    const top = Math.min(size, Math.ceil(Math.max(y, b) + radiusMax))
    const left = Math.max(0, Math.floor(Math.min(x, a) - radiusMax))
    const right = Math.min(size, Math.ceil(Math.max(x, a) + radiusMax))
    for (let j = bottom; j < top; j++)
      for (let i = left; i < right; i++) {
        const fx = i + 0.5 - x,
          fy = j + 0.5 - y
        const t = Math.max(0, Math.min(1, (fx * dx + fy * dy) / (dx * dx + dy * dy || 1)))
        const d = Math.abs(Math.hypot(fx - t * dx, fy - t * dy) - radius)
        const coverage = Math.min(1, Math.max(0, width + 0.5 - d))
        pixels[j * size + i] = Math.max(pixels[j * size + i], Math.round(255 * coverage))
      }
  }
  for (const x of [44, 148]) stroke(x, 44, x, 44, 3.8, 31)
  stroke(44, 44, 93, 44, 3.5)
  stroke(93, 44, 78, 88, 3.5)
  stroke(68, 88, 86, 88, 4.2)
  stroke(44, 44, 82, 76, 3.6)
  stroke(82, 76, 134, 76, 3.5)
  stroke(93, 44, 134, 76, 3.5)
  stroke(148, 44, 125, 99, 3.6)
  stroke(125, 99, 144, 99, 3.5)
  stroke(93, 44, 93, 44, 4.8, 6)
  stroke(56, 139, 96, 173, 7)
  stroke(96, 173, 136, 139, 7)
  const map = new DataTexture(pixels, size, size, RedFormat)
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}
