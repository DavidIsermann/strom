import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { clamp, mix, seeded } from '../world/path'

/** One periodic, linear RGBA map. The four channels are aggregate,
 * weathering, fines and tar repairs. No canvas or external assets. */
export function grain() {
  const size = 512
  const pixels = new Uint8Array(size * size * 4)
  const random = seeded(5169)
  const index = (x: number, y: number) => 4 * ((x & 511) + size * (y & 511))
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = 123 + (random() - 0.5) * 112
    pixels[i + 1] = 128
    pixels[i + 2] = random() * 255
  }

  // Interpolate lattice values across the wrap before generating mipmaps.
  for (const [step, strength] of [
    [64, 143],
    [32, 90],
    [16, 57],
    [8, 38],
    [4, 27],
    [2, 20],
  ]) {
    const n = size / step
    const lattice = Float32Array.from({ length: n * n }, () => (random() - 0.5) * strength)
    const weights = Array.from({ length: step }, (_, i) => (i / step) ** 2 * (3 - (2 * i) / step))
    for (let y = 0; y < size; y++) {
      const row = Math.floor(y / step) * n
      const next = (row + n) % lattice.length
      const v = weights[y % step]
      for (let x = 0; x < size; x++) {
        const a = Math.floor(x / step),
          b = (a + 1) % n
        const u = weights[x % step]
        const d = mix(
          mix(lattice[row + a], lattice[row + b], u),
          mix(lattice[next + a], lattice[next + b], u),
          v,
        )
        const i = index(x, y) + 1
        pixels[i] = clamp(Math.round(pixels[i] + d), 0, 255)
      }
    }
  }

  // Small chips in the binder, with darker contact around their perimeter.
  for (let k = 0; k < 19500; k++) {
    const x = random() * size,
      y = random() * size
    const radius = 0.7 + random() ** 3 * 2.9
    const tilt = random() - 0.5,
      ratio = 1 + random() * 1.2
    const tone = 52 + random() * 190
    for (let j = Math.floor(y - radius); j <= y + radius; j++) {
      for (let i = Math.floor(x - radius); i <= x + radius; i++) {
        const u = (i - x) / radius,
          v = (j - y) / radius
        const r2 = (u + v * tilt) ** 2 + v * v * ratio
        if (r2 > 1.07) continue
        const p = index(i, j)
        pixels[p] = clamp(r2 > 0.8 ? pixels[p] * 0.58 : tone - 30 * v + 24 * (random() - 0.5), 0, 255)
      }
    }
  }

  // Branching, irregular fissures. The shader gates them with a second
  // field so a repeated tile never reads as a repeated repair.
  function crack(x: number, y: number, angle: number, steps: number, w: number) {
    let course = angle
    for (let i = 0; i < steps; i++) {
      if (i % 7 === 0) course = angle + (random() - 0.5) * 1.6
      const a = course + (random() - 0.5) * 1.45
      x += Math.cos(a) * 0.6
      y += Math.sin(a) * 0.6
      const radius = w * (0.65 + 0.35 * Math.sin((Math.PI * i) / steps))
      for (let j = Math.floor(y - radius); j <= y + radius + 1; j++) {
        for (let k = Math.floor(x - radius); k <= x + radius + 1; k++) {
          const p = index(k, j) + 3
          const t = clamp(radius + 0.6 - Math.hypot(x - k, y - j), 0, 1)
          pixels[p] = Math.max(pixels[p], t * 255)
        }
      }
      if (w > 0.8 && random() < 0.012) crack(x, y, angle + (random() > 0.5 ? 1 : -1), 65, 0.53)
    }
  }
  for (let i = 0; i < 8; i++) {
    crack(random() * size, random() * size, 6.28 * random(), 195 + random() * 205, 0.62 + random())
  }

  const map = new DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 8
  map.needsUpdate = true
  return map
}
