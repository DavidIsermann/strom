import { seeded } from '../world/path'

export const resolution = 512

/** One tileable detail texture. Channels hold mineral grit, fallen leaves
 * and needles, grass strokes and layered soil moisture respectively. */
export function grain() {
  const rand = seeded(72421),
    n = resolution,
    mask = n - 1
  const pixels = new Uint8ClampedArray(n * n * 4)
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = rand() * 255
    pixels[i + 1] = 106 + 39 * rand()
    pixels[i + 2] = 84 + 46 * rand()
  }
  const noise = new Float32Array(n * n).fill(128)
  for (let w = 4; w <= n; w *= 2) {
    const grid = new Float32Array(w * w)
    const amplitude = (4 / w) ** 0.32
    for (let k = 0; k < grid.length; k++) grid[k] = (rand() - 0.5) * 146 * amplitude
    const period = n / w
    const shift = Math.log2(period)
    for (let j = 0; j < n; j++) {
      const row = j >> shift,
        next = (row + 1) & (w - 1)
      const t = (j & (period - 1)) / period
      for (let i = 0; i < n; i++) {
        const col = i >> shift,
          u = (col + 1) & (w - 1)
        const s = (i & (period - 1)) / period
        const a = grid[row * w + col] * (1 - s) + grid[row * w + u] * s
        const b = grid[next * w + col] * (1 - s) + grid[next * w + u] * s
        noise[i + j * n] += (1 - t) * a + t * b
      }
    }
  }
  for (let i = 0; i < noise.length; i++) pixels[4 * i + 3] = noise[i]

  function stroke(channel: number, x: number, z: number, angle: number, length: number, width: number) {
    const dx = Math.cos(angle),
      dz = Math.sin(angle),
      value = 32 + 207 * rand()
    for (let i = 0; i < length; i++) {
      const w = width ? Math.round(width * Math.sin((Math.PI * i) / length)) : 0
      for (let j = -w; j <= w; j++) {
        const col = Math.round(x + i * dx - j * dz) & mask
        const row = Math.round(z + i * dz + j * dx) & mask
        const p = 4 * (col + row * n) + channel
        pixels[p] = value + (j === 0 && width > 1 ? 36 : 0) - j * 9
      }
    }
  }
  for (let i = 0; i < 6700; i++) {
    const x = n * rand(),
      z = n * rand(),
      angle = rand() * Math.PI * 2
    stroke(1, x, z, angle, 4 + 10 * rand(), i < 1450 ? 1 + 2 * rand() : 0)
    for (let j = 0; j < 3; j++) stroke(2, x, z, angle + rand() * 2.2, 4 + 9 * rand(), 0)
  }
  return new Uint8Array(pixels.buffer)
}
