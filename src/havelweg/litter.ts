import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { clamp, seeded } from '../world/path'

// A 3.2 m tile at 160 texels per metre. Store the shadow, warm leaf,
// midrib and cool needles separately, so the substrate still shows through.
export function forestLitter() {
  const size = 512
  const pixels = new Uint8Array(4 * size * size)
  const random = seeded(19111931)
  function cover(x: number, y: number, layer: number, value: number) {
    const i = 4 * ((y & 511) * 512 + (x & 511)) + layer
    pixels[i] = Math.max(pixels[i], Math.round(clamp(value, 0, 1) * 255))
  }
  // Oak leaves vary in lobe size and are folded along the central vein.
  for (let n = 0; n < 250; n++) {
    const x = random() * size,
      y = random() * size,
      t = 6.28 * random()
    const c = Math.cos(t),
      s = Math.sin(t),
      a = 3.8 + random() * 7.2,
      b = a * (0.42 + 0.3 * random())
    const tint = 0.36 + 0.64 * random(),
      leaves = 3 + Math.floor(random() * 4)
    for (let j = Math.floor(y - a - 1); j <= y + a + 1; j++)
      for (let i = Math.floor(x - a - 1); i <= x + a + 1; i++) {
        const u = ((i - x) * c + (j - y) * s) / a,
          v = (-(i - x) * s + (j - y) * c) / b
        if (Math.abs(u) > 1) continue
        const rim =
          Math.sqrt(1 - u * u) * (0.73 + 0.19 * Math.cos(u * leaves * Math.PI + v * 0.63) + 0.12 * u)
        const opacity = clamp(0.53 + (rim - Math.abs(v)) * b, 0, 1)
        if (!opacity) continue
        const vein = Math.max(0, 1 - Math.abs(v * b * 1.6))
        cover(i + 1, j - 1, 0, opacity * (0.55 + 0.28 * (1 - u * u)))
        cover(i, j, 1, opacity)
        cover(i, j, 2, opacity * tint * (0.7 + 0.13 * v + 0.16 * vein + random() * 0.15))
        if (u < -0.7) cover(i, j, 3, 0.18 * vein)
      }
  }
  // Paired pine needles radiate from a shared base. Quantise coverage
  // only at the end so very thin lines do not wink in and out on the bike.
  for (let i = 0; i < 3500; i++) {
    const t = 6.28 * random(),
      x = random() * size,
      y = random() * size
    for (let j = 0; j < 2; j++) {
      const angle = t + j * (0.08 + random() * 0.45)
      const dx = Math.cos(angle),
        dy = Math.sin(angle)
      const length = 3 + random() * 10,
        tint = 0.35 + 0.55 * random()
      for (let d = 0; d < length; d += 0.65) {
        const px = x + d * dx,
          py = y + d * dy,
          ix = Math.floor(px),
          iy = Math.floor(py)
        const hx = px - ix,
          hy = py - iy
        cover(ix, iy, 3, tint * (1 - hx) * (1 - hy))
        cover(ix + 1, iy, 3, tint * hx * (1 - hy))
        cover(ix, iy + 1, 3, tint * (1 - hx) * hy)
        cover(ix + 1, iy + 1, 3, tint * hx * hy)
      }
    }
  }
  const map = new DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}
