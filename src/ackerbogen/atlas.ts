import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { seeded } from '../world/path'

function texture(data: Uint8ClampedArray, size: number) {
  const map = new DataTexture(new Uint8Array(data.buffer), size, size)
  map.wrapS = map.wrapT = RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

// Four channels with distinct correlation lengths for straw, soil and bark.
export function grainMap() {
  const rand = seeded(2754)
  const data = new Uint8ClampedArray(256 * 256 * 4)
  for (let i = 0; i < data.length; i += 4) data[i] = rand() * 255
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const i = 4 * (x + y * 256)
      const at = (u: number, v: number) => data[4 * ((u & 255) + (v & 255) * 256)]
      for (let k = 1; k <= 8; k++) {
        data[i + 1] += at(x + k, y) / 8
        data[i + 2] += at(x, y + k) / 8
        data[i + 3] += at(x + (k & 3), y + (k >> 2)) / 8
      }
    }
  const map = texture(data, 256)
  map.anisotropy = 4
  return map
}

// Packed luminance and warm/cool variation, premultiplied for the mip chain.
// Ears have a stem, a rachis, paired kernels and projecting awns.
export function plants() {
  const size = 256
  const pixels = new Uint8ClampedArray(4 * 512 * 512)
  for (let tile = 0; tile < 4; tile++) {
    const rand = seeded(4245 + tile * 387)
    const start = (tile % 2) * size + (tile >> 1) * size * 512
    function blade(
      x: number,
      y: number,
      dx: number,
      dy: number,
      r: number,
      light: number,
      warmth: number,
      round = false,
    ) {
      const len = Math.hypot(dx, dy) || 1
      const x0 = Math.max(2, Math.floor(x + Math.min(0, dx) - r)),
        x1 = Math.min(253, x + Math.max(0, dx) + r)
      const y0 = Math.max(1, Math.floor(y + Math.min(0, dy) - r)),
        y1 = Math.min(253, y + Math.max(0, dy) + r)
      for (let j = y0; j <= y1; j++)
        for (let i = x0; i <= x1; i++) {
          const s = ((i - x) * dx + (j - y) * dy) / (len * len)
          if (s < 0 || s > 1) continue
          const across = ((i - x) * dy - (j - y) * dx) / len
          if (Math.abs(across) > r * (round ? Math.sqrt(4 * s * (1 - s)) : 1 - 0.48 * s)) continue
          const k = 4 * (start + i + j * 512)
          const bright = light * (0.78 + 0.22 * s + (across > 0 ? 0.14 : -0.09) + rand() * 0.16)
          pixels[k] = bright * (1 + warmth)
          pixels[k + 1] = bright
          pixels[k + 2] = bright * (1 - warmth)
          pixels[k + 3] = 255
        }
    }
    if (tile === 2) {
      // Drooping willow sprays and a few small twigs between them.
      for (let i = 0; i < 34; i++) {
        const x = 27 + rand() * 202,
          y = 37 + rand() * 172
        blade(128, 26, x - 128, y - 26, 1.3, 70, 0.15)
        for (let j = 0; j < 20; j++) {
          const a = rand() * 6.28,
            u = x + Math.sin(a) * rand() * 24,
            v = y + Math.cos(a) * rand() * 23
          blade(
            u,
            v,
            Math.sin(a) * 14,
            -9 + Math.cos(a) * 16,
            3 + rand() * 4,
            89 + rand() * 120,
            0.12 * rand() - 0.06,
            true,
          )
        }
      }
      continue
    }
    if (tile === 3) {
      // Long fine stems, bent seed heads and intermittent dry blades.
      for (let j = 0; j < 116; j++) {
        const x = 12 + rand() * 232,
          dx = (rand() - 0.44) * 58
        const height = 68 + rand() * 146 + Math.sin(x * 0.053) * 15
        const tone = 100 + rand() * 96
        const warmth = rand() > 0.79 ? 0.38 : 0.026
        blade(x, 0, dx * 0.32, height * 0.58, 1.32, tone * 0.83, warmth)
        blade(x + dx * 0.32, height * 0.57, dx * 0.68, height * 0.43, 1.01, tone, warmth)
        if (j % 17 === 2) blade(x + dx, height - 3, dx * 0.17, 18, 1.75, 218, 0.36, true)
      }
      continue
    }
    const wheat = tile === 0
    for (let i = 0; i < (wheat ? 118 : 65); i++) {
      const x = rand() * 256,
        y =
          ((wheat ? 174 : 135) + rand() * (wheat ? 45 : 81)) *
          (1 - 0.38 * Math.pow(Math.abs(x / 128 - 1), 3))
      const lean = (rand() - 0.35) * 34
      const l = (0.55 + i / 193) * (0.62 + rand() * 0.61)
      blade(x, 0, lean, y, 1.06, 119 * l, -0.02)
      for (let j = 0; j < 4; j++) {
        const t = 0.14 + j * 0.154
        const side = j % 2 ? 1 : -1
        const green = tile === 1
        blade(
          x + lean * t,
          y * t,
          side * (9 + rand() * 24),
          rand() * 38 + (green ? -5 : 17),
          green ? 5 + rand() * 6 : 1.45,
          (78 + t * 99) * l,
          rand() * 0.16 - 0.1,
          true,
        )
      }
      if (wheat) {
        const u = x + lean
        const bend = rand() * 13 - 5
        blade(u, y, bend, 19, 1.85, 185 * l, 0.13)
        for (let j = 0; j < 9; j++) {
          const side = j % 2 ? 1 : -1
          const t = j / 9
          blade(u + bend * t, y + 17 * t, side * 2 + bend * 0.24, 4.7, 1.3, 185 * l, 0.07, true)
          if (j > 4) blade(u + bend * t, y + 17 * t, side * 3 + bend * 0.61, 12, 0.72, 207 * l, 0.04)
        }
      }
    }
  }
  for (let i = 0; i < pixels.length; i += 4) {
    const x = (i / 4) % 512
    // Break up the contact line at the base of a spray of dry grass.
    const root = x >= 256 && i >= 512 * 256 * 4 ? Math.floor(i / 2048) - 256 : 36
    const t = Math.min(x % 256, 255 - (x % 256), root)
    if (t > 36) continue
    for (let k = 0; k < 4; k++) pixels[i + k] *= t / 36
  }
  return texture(pixels, 512)
}
