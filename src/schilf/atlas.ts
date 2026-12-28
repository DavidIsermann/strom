import { DataTexture, LinearFilter, LinearMipmapLinearFilter } from 'three'
import { releaseAfterUpload } from '../terrain/upload'
import { seeded } from '../world/path'

type Colour = [number, number, number]
const blade: Colour = [60, 85, 23]
const sedge: Colour = [76, 91, 24]
const stalk: Colour = [124, 109, 43]
const plume: Colour = [166, 119, 68]
const bark: Colour = [52, 33, 18]
const silver: Colour = [75, 110, 53]
const leaf: Colour = [35, 68, 23]

/** Linear, premultiplied pigments. The four tall reed silhouettes use two
 * rows each. Shorter herbs and willow sprays occupy the eight lower cells. */
export function atlas() {
  const size = 512
  const pixels = new Uint8ClampedArray(size * size * 4)
  const random = seeded(3009)
  const signed = () => 2 * random() - 1
  let tile = 0

  function dab(x: number, y: number, r: number, colour: Colour, value: number) {
    for (let j = Math.floor(y - r); j <= y + r + 1; j++) {
      if (j < 2 || j >= (tile < 4 ? 253 : 125)) continue
      for (let i = Math.floor(x - r); i <= x + r + 1; i++) {
        if (i < 3 || i >= 125) continue
        const a = Math.min(1, r + 0.5 - Math.sqrt((i - x) ** 2 + (j - y) ** 2))
        if (a <= 0) continue
        const base = 4 * (size * (128 * (tile >> 2) + j) + 128 * (tile % 4) + i)
        for (let c = 0; c < 3; c++) pixels[base + c] += a * (colour[c] * value - pixels[base + c])
        pixels[base + 3] += a * (255 - pixels[base + 3])
      }
    }
  }

  // The pendant end bends down from the arch, the base stays attached.
  function stroke(
    x: number,
    y: number,
    dx: number,
    dy: number,
    arch: number,
    width: number,
    colour: Colour,
    light: number,
    stem = false,
  ) {
    const n = Math.ceil(Math.abs(dx) + Math.abs(dy) + 2 * Math.abs(arch))
    for (let j = 0; j <= n; j++) {
      const t = j / n
      const u = x + t * dx,
        v = y + t * (dy + arch * (1 - t) * 4)
      const r = stem ? width * (1 - t * 0.27) : width * Math.sqrt(4 * t * (1 - t)) * (1.21 - 0.56 * t)
      dab(u, v, r, colour, light * (0.51 + 0.49 * t))
      if (r > 1.15) dab(u - 0.43 * r, v + 0.3 * r, r * 0.39, colour, light * (1.03 + 0.3 * t))
    }
  }

  function reeds() {
    const typha = tile === 2 || tile === 3
    for (let i = 0; i < 10; i++) {
      const x = 25 + random() * 78
      const h = (i < 3 ? 186 : 92) + random() * (i < 3 ? 24 : 76)
      const dx = (x - 64) * 0.28 + 9 * signed()
      const light = 0.63 + random() * 0.52
      stroke(x, 2, dx, h, 0, 1.26, stalk, light, true)
      if (i < 3) {
        const u = x + dx,
          v = h + 2
        if (typha) {
          stroke(u, v, 3, 35, 0, 0.85, stalk, 1, true)
          stroke(u, v, 2, 26, 0, 3.2, bark, light, true)
          stroke(u - 1, v + 1, 2, 24, 0, 1.05, [94, 49, 18], light, true)
        } else {
          const bend = 5 + random() * 11
          stroke(u, v, bend, 32, 4, 0.86, stalk, light, true)
          for (let j = 0; j < 68; j++) {
            const t = random(),
              spread = Math.sqrt(t * (1 - t))
            dab(
              u + bend * t + signed() * 13 * spread,
              v + 34 * t + 3 * signed(),
              0.76 + random(),
              plume,
              light * (0.64 + 0.57 * t),
            )
          }
        }
      }
      for (let j = 0; j < 7; j++) {
        const side = j % 2 ? -1 : 1
        const t = typha ? random() * 0.18 : 0.08 + j * 0.108
        const len = (14 + random() * 21) * (1 - 0.4 * t)
        const colour = random() < 0.14 ? stalk : tile % 2 ? blade : sedge
        stroke(
          x + dx * t,
          2 + h * t,
          side * len,
          typha ? 59 + random() * 94 : 12 + signed() * 16,
          typha ? 17 : 12,
          1.55 + random(),
          colour,
          light * (typha ? 0.87 : 0.46 + 0.78 * t),
        )
      }
    }
  }

  function meadow() {
    const flower = tile > 11,
      dry = tile === 10 || tile === 11
    for (let i = 0; i < 56; i++) {
      const x = 64 + signed() * 42
      const h = (flower ? 25 : 37) + random() * (flower ? 37 : 57)
      const colour = random() < (dry ? 0.49 : 0.08) ? stalk : tile % 2 ? blade : sedge
      stroke(
        x,
        2,
        (x - 64) * 0.43 + signed() * 19,
        h,
        6 + random() * 18,
        1 + random() * 1.14,
        colour,
        0.56 + random() * 0.61,
      )
    }
    if (!flower) return
    for (let i = 0; i < 6; i++) {
      const x = 64 + signed() * 34,
        h = 62 + random() * 33,
        dx = signed() * 14
      stroke(x, 2, dx, h, 0, 1.17, blade, 1, true)
      for (let j = 1; j <= 6; j++) {
        const t = j / 8
        stroke(x + t * dx, 2 + t * h, (j % 2 ? 1 : -1) * (8 + random() * 8), 5, 3, 2.4, leaf, 1.1)
      }
      const pink = tile === 12
      for (let j = 0; j < 27; j++) {
        const t = random()
        dab(
          x + dx + signed() * (pink ? 3.9 - 2 * t : 8),
          h + t * (pink ? 24 : 7) + 1,
          0.9 + random() * 1.73,
          pink ? [162, 46, 90] : [220, 194, 118],
          0.57 + 0.5 * t,
        )
      }
    }
  }

  function willow() {
    for (let j = 0; j < 16; j++) {
      const x = 64 + signed() * 14
      const dx = (j % 2 ? 1 : -1) * random() * 38
      const h = 94 + signed() * 15 - Math.abs(dx) * 0.93
      stroke(x, 2, dx, h, 0, 1.86, bark, 0.92, true)
      for (let k = 0; k < 8; k++) {
        const t = 0.23 + random() * 0.77
        const u = x + t * dx,
          v = 2 + t * h
        const a = (u - 64) * 0.19 + signed() * 16,
          b = 6 + random() * 12
        stroke(u, v, a, b, 4, 0.84, bark, 0.91, true)
        for (let l = 0; l < 12; l++) {
          const f = random()
          const light = (0.58 + random() * 0.61) * (0.48 + 0.62 * t)
          stroke(
            u + a * f,
            v + f * (b + 16 * (1 - f)),
            signed() * 13,
            6 - 21 * random(),
            3,
            1.8 + random() * 0.95,
            random() < (tile === 14 ? 0.27 : 0.62) ? silver : leaf,
            light,
          )
        }
      }
    }
  }

  for (tile = 0; tile < 4; tile++) reeds()
  for (tile = 8; tile < 14; tile++) meadow()
  for (tile = 14; tile < 16; tile++) willow()
  const map = new DataTexture(new Uint8Array(pixels.buffer), size, size)
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  releaseAfterUpload(map)
  return map
}
