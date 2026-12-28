import { DataTexture, LinearFilter, LinearMipmapLinearFilter } from 'three'
import { seeded } from '../world/path'

// Four swathes at 256². Paint analytic blade cross-sections into linear,
// premultiplied RGBA so even the finest tips contribute to the mip chain.
export function grassAtlas() {
  const tile = 256
  const size = tile * 2
  const bytes = new Uint8Array(size * size * 4)
  const random = seeded(9174287)
  for (let variant = 0; variant < 4; variant++) {
    const bx = (variant % 2) * tile
    const by = (variant >> 1) * tile
    const lean = [-24, 8, 18, -9][variant]
    for (let i = 0; i < 118; i++) {
      const centre = 127 + (random() - 0.5) * 219
      // Neighbouring blades part together. Break up the top contour
      // independently of the horizontal bounds of each swathe.
      const wave = Math.sin(centre * 0.073 + variant * 2.45)
      // Faint oat heads remain in the mip chain beyond ribbon distance.
      const oat = (i === 67 && variant !== 1) || (i === 114 && variant >= 2)
      const straw = random() < 0.088 || oat
      const height = (oat ? 208 : 59 + 149 * random()) + 18 * wave
      const rise = lean * 0.35 + 17 * (random() - 0.5)
      const curve = lean * 0.61 + wave * 14 + 63 * (random() - 0.5)
      const width = oat ? 0.76 : 0.91 + random() * (straw ? 0.56 : 1.4)
      const light = 0.62 + random() * 0.61
      const yellow = random()
      const r = straw ? 0.51 : 0.125 + 0.16 * yellow
      const g = straw ? 0.415 : 0.257 + 0.1 * yellow
      const b = straw ? 0.153 : 0.064 + 0.036 * yellow
      for (let j = 0; j < height; j++) {
        const t = j / height
        const x = centre + rise * t + curve * t ** 2.7
        const w = oat
          ? width + (t < 0.82 ? 0 : (1.55 + 0.88 * Math.sin(j * 0.85)) * Math.sin((t - 0.82) * 17.45))
          : width * (1 - 0.94 * t * t)
        const shade = light * (0.12 + 1.11 * t ** 1.22)
        for (let k = Math.floor(x - w); k <= Math.ceil(x + w); k++) {
          const side = k - x
          const edge =
            Math.max(0, Math.min(1, w + 0.5 - Math.abs(side), height - j)) *
            Math.max(0, Math.min(1, (120 - Math.abs(k - 127)) * 0.034))
          if (!edge) continue
          // The folded faces of a leaf have different exposure.
          const value = shade * (side < 0 ? 0.73 : 1.16) * edge * 255
          const p = ((by + 13 + j) * size + bx + k) * 4
          bytes[p] = Math.round(bytes[p] * (1 - edge) + r * value)
          bytes[p + 1] = Math.round(bytes[p + 1] * (1 - edge) + g * value)
          bytes[p + 2] = Math.round(bytes[p + 2] * (1 - edge) + b * value)
          bytes[p + 3] = Math.round(bytes[p + 3] * (1 - edge) + 255 * edge)
        }
      }
    }
  }
  const map = new DataTexture(bytes, size, size)
  map.name = 'Rheinwiesen · Blattbüschel'
  map.generateMipmaps = true
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}
