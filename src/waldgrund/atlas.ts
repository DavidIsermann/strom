import { DataTexture, LinearFilter, LinearMipmapLinearFilter } from 'three'
import { releaseAfterUpload } from '../terrain/upload'
import { clamp, seeded } from '../world/path'

type Tint = [number, number, number]
const shoot: Tint = [52, 78, 16]
const nettle: Tint = [31, 57, 14]
const straw: Tint = [122, 96, 39]
const spine: Tint = [78, 98, 22]

/** A small linear, premultiplied cutout atlas. Pairs share a habit but
 * have independent silhouettes. The two fern blades occupy double height. */
export function atlas() {
  const size = 512
  const pixels = new Uint8ClampedArray(size * size * 4)
  const rand = seeded(191208)
  const signed = () => rand() * 2 - 1
  let tile = 0

  function ink(u: number, v: number, tint: Tint, value: number, alpha: number) {
    if (u < 3 || u >= 125 || v < 2 || v >= (tile === 10 || tile === 11 ? 253 : 125) || alpha <= 0) return
    const base = ((tile >> 2) * 128 + v) * size + 128 * (tile % 4) + u
    const n = 4 * base
    const a = Math.min(1, alpha)
    for (let k = 0; k < 3; k++) pixels[n + k] = pixels[n + k] * (1 - a) + tint[k] * value * a
    pixels[n + 3] = pixels[n + 3] * (1 - a) + 255 * a
  }

  function dot(x: number, y: number, r: number, tint: Tint, light: number) {
    for (let j = Math.floor(y - r); j <= y + r + 1; j++)
      for (let i = Math.floor(x - r); i <= x + r + 1; i++)
        ink(i, j, tint, light, r + 0.5 - Math.sqrt((x - i) ** 2 + (y - j) ** 2))
  }

  // A folded blade with a light-catching vein and lobed or serrated edges.
  function blade(
    x: number,
    y: number,
    dx: number,
    dy: number,
    w: number,
    tint: Tint,
    light: number,
    lobes = 0,
  ) {
    const l = Math.hypot(dx, dy)
    const phase = 2 * rand()
    for (let j = Math.floor(y + Math.min(0, dy) - w); j <= y + Math.max(0, dy) + w; j++)
      for (let i = Math.floor(x + Math.min(0, dx) - w); i <= x + Math.max(0, dx) + w; i++) {
        const t = ((i - x) * dx + (j - y) * dy) / (l * l)
        if (t < 0 || t > 1) continue
        const v = ((j - y) * dx - (i - x) * dy) / l
        const fold = v - w * t * (1 - t) * 0.38
        const rim = lobes ? 0.84 + 0.16 * Math.cos(lobes * t * 6.28 + phase * Math.sign(fold)) : 1
        const width = w * rim * Math.sqrt(4 * t * (1 - t)) * (1.22 - 0.57 * t)
        const vein = Math.max(0, 1.1 - Math.abs(fold))
        const hue = (fold < 0 ? 0.69 : 1.04) + vein * 0.42 + 0.17 * t + signed() * 0.08
        ink(i, j, tint, light * hue, width + 0.5 - Math.abs(fold))
      }
  }

  function grass() {
    const dry = tile > 1
    for (let n = 0; n < 80; n++) {
      const oat = dry && n % 14 === 1
      const x = 64 + 44 * signed()
      const h = oat ? 89 + 29 * rand() : 24 + rand() * 74 + 12 * Math.sin(0.11 * x + tile)
      const lean = (x - 64) * 0.13 + signed() * 16
      const bow = signed() * 26
      const w = 0.53 + rand() * 0.62
      const tint = oat || rand() < (dry ? 0.24 : 0.055) ? straw : shoot
      const light = 0.62 + 0.7 * rand()
      for (let j = 2; j <= h; j++) {
        const t = j / h
        const u = x + t * (lean + bow * t * t)
        const seed =
          oat && t > 0.79 ? Math.sin((t - 0.79) * 14.9) * (1.26 + 0.57 * Math.sin(j * 1.05)) : 0
        const width = seed + w * (1 - 0.88 * t * t)
        const shade = light * (0.23 + 1.06 * t * t)
        for (let i = Math.floor(u - width); i <= u + width + 1; i++)
          ink(
            i,
            j,
            tint,
            shade * (i < u ? 0.77 : 1.11),
            Math.min(width + 0.5 - Math.abs(i - u), (61 - Math.abs(i - 64)) * 0.1),
          )
      }
    }
  }

  function herbs() {
    const flowers = tile >= 8,
      broad = tile === 6 || tile === 7
    const count = flowers ? 5 : broad ? 8 : 5
    for (let n = 0; n < count; n++) {
      const base = 64 + signed() * 39
      const h = 54 + rand() * (flowers ? 54 : 58)
      const top = clamp(base + 26 * signed(), 20, 108)
      const curve = signed() * 24
      const stem = (t: number) => base + (top - base + curve * (1 - t)) * t
      const shade = 0.67 + rand() * 0.47
      for (let i = 2; i <= h; i++) dot(stem(i / h), i, 0.92 - (0.47 * i) / h, spine, 0.16 + i / h)
      for (let k = 0; k < 6; k++) {
        const t = 0.14 + 0.148 * k
        for (const sign of [-1, 1]) {
          const len = (broad ? 21 : flowers ? 10 : 19) * (1 - 0.56 * t * t) * (0.71 + 0.5 * rand())
          blade(
            stem(t),
            t * h,
            len * sign,
            len * (t - 0.5 + signed() * 0.42),
            len * (broad ? 0.4 : 0.29),
            broad ? shoot : nettle,
            shade * (0.22 + 0.84 * t),
            broad ? 4 : 8,
          )
        }
      }
      if (!flowers) continue
      const petal: Tint = tile === 8 ? [230, 211, 167] : [208, 146, 34]
      for (let k = 0; k < 6; k++) {
        const dx = signed() * 8,
          dy = rand() * 4 + 3
        blade(top, h - 1, dx, dy + 1, 0.63, spine, 1)
        for (let j = 0; j < 4; j++)
          dot(top + dx + signed() * 2, h + dy + signed() * 1.7, 1.32, petal, 0.54 + rand() * 0.6)
      }
    }
  }

  function frond() {
    const mid = (t: number) => 64 + Math.sin(t * 5) * (tile === 10 ? 6 : -4)
    for (let i = 0; i < 17; i++) {
      for (const sign of [-1, 1]) {
        const t = (i + 1.9 + (sign > 0 ? 0.23 : 0)) / 19
        const width = (tile === 10 ? 52 : 47) * Math.sin(Math.PI * (0.1 + 0.89 * t)) ** 0.68
        const y = t * 234
        const dy = width * (0.23 + 0.82 * t) + 5
        blade(mid(t), y, width * sign, dy, 5.12 - 2.71 * t, shoot, 0.57 + 0.56 * t + signed() * 0.14, 9)
      }
    }
    for (let i = 3; i < 240; i++) dot(mid(i / 234), i, 1.74 - 0.005 * i, spine, 0.32 + i / 305)
    blade(mid(1), 234, 1, 16, 3, shoot, 1, 4)
  }

  for (; tile < 14; tile++) {
    if (tile < 4) grass()
    else if (tile < 10) herbs()
    else if (tile < 12) frond()
    else {
      const oak = tile === 12
      blade(64, 17, 0, 105, oak ? 48 : 41, oak ? [110, 57, 14] : [170, 114, 31], 1, oak ? 5 : 0)
      for (let j = 6; j < 93; j++) dot(64, j, 1.68 - 0.011 * j, [140, 86, 32], 1)
    }
  }
  const texture = new DataTexture(new Uint8Array(pixels.buffer), size, size)
  texture.name = 'Grunewald · Waldgräser, Kräuter, Fiederblätter und Herbstlaub'
  texture.generateMipmaps = true
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.needsUpdate = true
  releaseAfterUpload(texture)
  return texture
}
