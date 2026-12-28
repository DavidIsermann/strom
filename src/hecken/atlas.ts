import { DataTexture, LinearFilter, LinearMipmapLinearFilter } from 'three'
import { clamp, seeded } from '../world/path'

// Four growth patterns per row, from a whole bough down to the last few leaves.
// The final row contains a tuft, leaf litter, bare twigs and a continuous bark sample.
const size = 256
const width = 4 * size
export const bark = 15
export const twigs = 14
export const litter = 13

/** One linear texture. RG is a perturbation of the branch normal, B is
 * reflectance, A is coverage. Zero outside the leaf premultiplies the three
 * signals for filtering and keeps the mip chain free of dark fringes. */
export function foliageAtlas() {
  const pixels = new Uint8ClampedArray(width * width * 4)
  for (let tile = 0; tile < 16; tile++) {
    const random = seeded(71713 + tile * 3457)
    const start = ((tile % 4) + Math.floor(tile / 4) * width) * size
    const reed = tile === 12
    const willow = tile % 4 === 3
    const serrated = tile % 4 === 1
    const level = Math.floor(tile / 4)
    if (tile === bark) {
      // Strips of fissured bark wrapping around a cane.
      for (let x = 0; x < size; x++) {
        const groove = 0.6 + random() * 0.33
        for (let y = 0; y < size; y++) {
          const i = 4 * (start + y * width + x)
          const light = groove + Math.sin(x * 0.37 + y * 0.09) * 0.1
          pixels[i] = pixels[i + 1] = 128
          pixels[i + 2] = 185 * light + random() * 55
          pixels[i + 3] = 255
        }
      }
      continue
    }

    // Inverse mapping from the pixel to the midrib of one blade. Each
    // side rolls away independently, with a bright keel and oblique veins.
    function blade(
      x: number,
      y: number,
      dx: number,
      dy: number,
      radius: number,
      value: number,
      stem = false,
    ) {
      const length = Math.hypot(dx, dy)
      const u = dx / length,
        v = dy / length
      const curl = (random() - 0.5) * radius * (stem ? 0 : reed ? 12 : 1.4)
      const tilt = 155 * (random() - 0.5)
      const turn = 168 * (random() - 0.5)
      const margin = radius + Math.abs(curl) + 1
      const x0 = Math.max(6, Math.floor(Math.min(x, x + dx) - margin))
      const x1 = Math.min(size - 7, Math.ceil(Math.max(x, x + dx) + margin))
      const y0 = Math.max(6, Math.floor(Math.min(y, y + dy) - margin))
      const y1 = Math.min(size - 7, Math.ceil(Math.max(y, y + dy) + margin))
      for (let j = y0; j <= y1; j++) {
        for (let k = x0; k <= x1; k++) {
          const t = ((k - x) * u + (j - y) * v) / length
          if (t < 0 || t > 1) continue
          const arc = 4 * t * (1 - t)
          const d = (j - y) * u - (k - x) * v - arc * curl
          const r = d / radius
          const edge = stem
            ? 1 - t * 0.48
            : reed
              ? 1 - t
              : Math.sqrt(arc) * (1.21 - 0.54 * t + (serrated ? 0.17 * (((t * 10) % 1) - 0.5) : 0))
          const coverage = clamp(radius * edge + 0.5 - Math.abs(d), 0, 1)
          if (coverage === 0) continue
          const index = 4 * (start + j * width + k)
          const slope = r * 37 + Math.sign(r) * 26
          const vein =
            !stem && !reed && radius > 2
              ? Math.abs(d) < 0.53
                ? 0.32
                : ((t - Math.abs(r) * 0.39 + 1) * 6) % 1 < 0.1
                  ? 0.1
                  : 0
              : 0
          const light = value * (0.68 + 0.31 * t + vein + random() * 0.14 - 0.16 * r * r)
          const keep = 1 - coverage
          pixels[index] = pixels[index] * keep + (128 + turn - slope * v) * coverage
          pixels[index + 1] = pixels[index + 1] * keep + (113 + tilt + slope * u + 36 * t) * coverage
          pixels[index + 2] = pixels[index + 2] * keep + light * coverage
          pixels[index + 3] = pixels[index + 3] * keep + 255 * coverage
        }
      }
    }

    if (tile === litter) {
      // Small, torn leaves and grit over a darker, mossy substrate.
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const i = 4 * (start + y * width + x)
          pixels[i] = 77 + random() * 102
          pixels[i + 1] = 98 + random() * 65
          pixels[i + 2] = 76 + random() * 104 + 18 * Math.sin(x * 0.31 + Math.sin(y * 0.28) * 2)
          pixels[i + 3] = 255
        }
      for (let j = 0; j < 1250; j++) {
        const a = random() * 6.28,
          length = 3 + random() * 11
        blade(
          random() * size,
          random() * size,
          Math.cos(a) * length,
          Math.sin(a) * length,
          1.1 + random() * 2.2,
          73 + random() * 191,
        )
      }
      // A broken transition where the lawn meets the gravel.
      for (let y = 0; y < 62; y++)
        for (let x = 0; x < size; x++) {
          const i = 4 * (start + x + y * width)
          const alpha = clamp((y + random() * 30 + 7 * Math.sin(x * 0.21) - 28) / 42, 0, 1)
          for (let c = 0; c < 4; c++) pixels[i + c] *= alpha
        }
      continue
    }
    if (reed) {
      for (let i = 0; i < 132; i++) {
        const lean = random() - 0.5
        blade(
          128 + lean * 113 + random() * 59 - 29,
          8,
          92 * lean + random() * 56 - 28,
          (110 + random() * 127) * (1 - Math.abs(lean)),
          0.68 + random() * 1.64,
          75 + random() * 151,
        )
      }
      continue
    }

    // Fan out from a main leader. Smaller sprays have fewer forks and
    // correspondingly more texels per leaf. UV (0.5, 0) is always the joint.
    const count = [30, 13, 5, 17][level]
    const length = [13.5, 22, 37, 0][level]
    const bare = tile === twigs
    const lean = (random() - 0.5) * 39
    blade(128, 6, lean, 215, bare ? 4 : 2.8, 91, true)
    for (let k = 0; k <= count; k++) {
      const side = k % 2 ? -1 : 1
      const t = k / count
      const x = 128 + t * lean * 0.79
      const y = 7 + t * 173
      const dx =
        k === count ? lean * 0.18 : side * (0.62 + 0.38 * random()) * (94 - 42 * t * t - length * 0.42)
      const dy = (k === count ? 48 : (52 + 78 * random()) * (1 - t * 0.67)) - length * 0.38
      blade(x, y, dx, dy, bare ? 1.85 : 1.35, 130, true)
      const pairs = bare ? 3 : [9, 6, 4][level]
      for (let m = 1; m <= 2 * pairs; m++) {
        const q = (m + random() * 0.54) / (2 * pairs + 0.55)
        const angle = Math.atan2(dx, dy) + (m % 2 ? -1 : 1) * (0.39 + random() * 1.67)
        const span = (bare ? 31 : length) * (0.51 + random() * 0.86) * (willow ? 1.22 : 1)
        const radius = bare ? 0.86 : span * (willow ? 0.117 : 0.249) * (0.6 + random() * 0.55)
        blade(
          x + q * dx,
          y + q * dy,
          Math.sin(angle) * span,
          Math.cos(angle) * span,
          radius,
          69 + t * 38 + random() * 139,
          bare,
        )
      }
    }
  }
  const map = new DataTexture(new Uint8Array(pixels.buffer), width, width)
  map.name = 'Feldhecken · Zweige und Gräser'
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}
