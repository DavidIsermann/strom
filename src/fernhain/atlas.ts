import { DataTexture, LinearFilter, LinearMipmapLinearFilter } from 'three'
import { releaseAfterUpload } from '../terrain/upload'
import { seeded } from '../world/path'

const side = 512
const tile = side / 4

/** Bake crown lobes, branch gaps and lower storeys in sixteen small profiles.
 * RG encode the outward slope, B the light reaching the leaves, A coverage.
 * Empty texels stay zero, so filtering preserves all three channels at edges. */
export function canopyAtlas() {
  const rand = seeded(99128)
  const pixels = new Uint8Array(side * side * 4)
  for (let id = 0; id < 16; id++) {
    const pine = (id & 1) !== 0
    const dense = (id & 2) !== 0
    const count = [1, 2, 4, 7][id >> 2]
    const ox = (id % 4) * tile
    const oy = (id >> 2) * tile

    // A rough ellipsoid in projection. Adjacent small sprays inherit part
    // of their parent's normal, making the sunlit shoulders survive mipmaps.
    function lobe(
      x: number,
      y: number,
      rx: number,
      ry: number,
      bend: number,
      sky: number,
      gain: number,
    ) {
      const endX = Math.min(124, x + rx)
      const endY = Math.min(124, y + ry)
      for (let j = Math.max(4, Math.ceil(y - ry)); j <= endY; j++) {
        const v = (j - y) / ry
        for (let i = Math.max(4, Math.ceil(x - rx)); i <= endX; i++) {
          const u = (i - x) / rx
          const d = u * u + v * v
          if (d > 1 || (d > 0.77 && rand() < 0.52)) continue
          const p = 4 * (ox + i + side * (oy + j))
          pixels[p] = 128 + 71 * u + 51 * bend
          pixels[p + 1] = 128 + 69 * v + 51 * sky
          pixels[p + 2] = Math.min(255, gain * (0.69 + 0.22 * v + 0.36 * rand()))
          pixels[p + 3] = 255
        }
      }
    }

    function crown(x: number, y: number, w: number, h: number, light: number) {
      lobe(x, y, w * 0.78, h * 0.78, 0, 0.08, light * 0.65)
      for (let k = 0; k < 60; k++) {
        const a = rand() * Math.PI * 2
        const r = Math.sqrt(rand()) * 0.81
        const u = Math.cos(a) * r,
          v = Math.sin(a) * r
        const size = 0.11 + rand() * 0.23
        lobe(x + u * w, y + v * h, w * size, h * size, u, v, light * (0.86 + 0.39 * v))
      }
    }

    // Frame the tree group with unequal tops and gaps along both sides.
    // The bottom 12 % is a skirt below the sampled ground on sloping banks.
    const spacing = 104 / count
    const highest = Math.floor(rand() * count)
    for (let i = 0; i < count; i++) {
      const x = 12 + (i + 0.5) * spacing + (rand() - 0.5) * spacing * 0.19
      const top = i === highest ? 119 : 85 + rand() * 30
      const radius = Math.min(46, spacing * (0.56 + 0.22 * rand()))
      const base = top * (pine ? 0.64 : 0.48) + (rand() - 0.5) * 12
      const lean = (rand() - 0.5) * spacing * 0.21
      for (let y = 6; y < base + 18; y += 2)
        lobe(x + lean * (1 - y / base), y, Math.max(1.05, radius * 0.047), 3, 0, -0.2, 35)
      if (dense) crown(x, 45, radius, 25, 68)
      for (let branch = 0; branch < 4; branch++) {
        const s = branch / 3
        crown(
          x + radius * (rand() - 0.5) * (1.14 - 0.67 * s),
          base + s * (top - base - 12),
          radius * (0.62 + 0.2 * rand() - 0.09 * s),
          pine ? 9 + rand() * 5 : 12 + rand() * 6,
          116 + 62 * s + rand() * 23,
        )
      }
    }
    const shrubs = dense ? 10 : 4
    for (let i = 0; i < shrubs; i++) {
      const height = dense ? 10 + rand() * 15 : 6 + rand() * 8
      crown(
        10 + ((i + rand()) * 108) / shrubs,
        9 + height * 0.45,
        7 + rand() * 11,
        height,
        48 + rand() * 49,
      )
    }
  }
  const map = new DataTexture(pixels, side, side)
  map.name = 'Fernhain · Kronenrelief'
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  releaseAfterUpload(map)
  return map
}
