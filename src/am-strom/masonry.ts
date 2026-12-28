import { CanvasTexture, SRGBColorSpace } from 'three'
import { seeded } from '../world/path'

// Block UVs are given in 1024ths on both axes. Keep the untextured
// fittings on the white patch at (32,32) and the large flags above the wall.
export const flags = [128, 10, 880, 88] as const
export const masonry = [8, 124, 1008, 888] as const

/** Hand-set greywacke, a pale band of mineral deposits and wet lower courses.
 * One 18 m run, with staggered cuts and different row heights. */
export function stoneMap() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const g = canvas.getContext('2d')!
  const random = seeded(6965)
  g.fillStyle = '#fff'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.fillStyle = '#716759'
  g.fillRect(120, 0, 904, 54)
  for (let i = 0; i < 10; i++) {
    g.fillStyle = ['#d3c8b7', '#c4bcb0', '#cfc6ba', '#c9bcac'][i % 4]
    g.fillRect(129 + i * 88, 1, 86, 52)
    g.fillStyle = '#f1eadf'
    g.fillRect(129 + i * 88, 2, 1.5, 50)
  }

  g.fillStyle = '#423f38'
  g.fillRect(0, 56, 1024, 456)
  for (let y = 56; y < 512;) {
    const h = Math.round(12 + random() * 12)
    for (let x = -random() * 40; x < 1024;) {
      const w = Math.round(h * (1.17 + 1.68 * random()))
      const value = 81 + Math.floor(52 * random())
      const warm = Math.floor(22 * random()) - 6
      g.fillStyle = 'rgb(' + (value + warm) + ',' + value + ',' + (value - 5 - warm) + ')'
      g.beginPath()
      g.moveTo(x + 1, y + 3)
      g.lineTo(x + 2 + random() * 4, y + 1)
      g.lineTo(x + w - 3, y + 1)
      g.lineTo(x + w - 0.5, y + 1 + random() * 4)
      g.lineTo(x + w - 1, y + h - 3)
      g.lineTo(x + w - 5, y + h - 0.5)
      g.lineTo(x + 1, y + h - 0.8 - random() * 1.5)
      g.closePath()
      g.fill()
      g.fillStyle = 'rgba(249,231,201,.33)'
      g.fillRect(x + 4, y + 1, w - 9, 1 + random())
      g.fillStyle = 'rgba(37,34,32,.39)'
      g.fillRect(x + 2, y + h - 2, w - 5, 1.5)
      x += w
    }
    y += h
  }

  // Broken lime marks and narrow vertical run-off need to survive the
  // mip chain. Correlate the coarse and fine noise along the waterline.
  const pixels = g.getImageData(0, 0, 1024, 512)
  const data = pixels.data
  const wash = Float32Array.from({ length: 1024 }, () => random() - 0.5)
  const grit = Float32Array.from({ length: 256 * 128 }, () => random() - 0.5)
  for (let y = 0; y < 512; y++) {
    for (let x = y < 56 ? 120 : 0; x < 1024; x++) {
      const i = (y * 1024 + x) * 4
      let grain = (random() - 0.5) * 39
      if (y >= 56) {
        const chips = grit[(x >> 2) + (y >> 2) * 256]
        const stain = wash[x >> 5] * 0.5 + wash[x >> 2] * 0.32 + wash[x] * 0.18
        const line = y + 27 * stain + 13 * chips
        const bloom = Math.max(0, 1 - Math.abs(line - 360) / 21)
        const wet = Math.min(1, Math.max(0, (line - 410) / 62))
        grain += chips * 24 + stain * 47 + bloom * (42 + chips * 81) - wet * 47
        grain -= Math.max(0, 93 - y)
        if (line > 369 && line < 423) grain += 9
        data[i] -= wet * 12
        data[i + 2] -= wet * 7
      }
      for (let k = 0; k < 3; k++) data[i + k] += grain
    }
  }
  g.putImageData(pixels, 0, 0)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}
