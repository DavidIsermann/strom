import { banks, hills, patches } from './contours'
import { columns, count, field, offsets, rows, size, X, Z, type Route } from './field'

// Even/odd scan conversion also restores islands and peninsulas. A small
// signed distance grid gives the coarse relief a continuous foreshore.
function shoreline() {
  const pitch = 4,
    w = (columns * size) / pitch + 1,
    h = (rows * size) / pitch + 1
  const lines = Array.from({ length: h }, (): number[] => [])
  for (const ring of banks) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const a = ring[i + 1],
        b = ring[j + 1]
      const start = Math.max(0, Math.ceil((Math.min(a, b) - Z) / pitch))
      const stop = Math.min(h, Math.ceil((Math.max(a, b) - Z) / pitch))
      for (let k = start; k < stop; k++) {
        const x = ring[i] + ((ring[j] - ring[i]) * (Z + k * pitch - a)) / (b - a)
        lines[k].push((x - X) / pitch)
      }
    }
  }
  // At 64 m even the highest hill is below the beach profile. Limit the
  // horizontal transform to the two short fringes of each wet interval.
  const bank = new Int8Array(w * h).fill(64)
  const coast = new Uint8Array(count)
  const cells = size / pitch
  for (let j = 0; j < h; j++) {
    const line = lines[j].sort((a, b) => a - b)
    for (let i = 1; i < line.length; i += 2) {
      const left = Math.max(0, Math.ceil(line[i - 1]))
      const right = Math.min(w, Math.ceil(line[i]))
      if (right <= left) continue
      const start = j * w + left,
        stop = j * w + right
      bank.fill(-pitch / 2, start, stop)
      for (let k = 1; k <= 64 / pitch; k++) {
        const d = k * pitch - pitch / 2
        if (k <= left) bank[start - k] = Math.min(d, bank[start - k])
        if (right + k <= w) bank[stop + k - 1] = Math.min(d, bank[stop + k - 1])
      }
      const a = Math.max(0, Math.floor(left / cells) - 1)
      const b = Math.min(columns, Math.floor(right / cells) + 2)
      const row = Math.floor(j / cells)
      for (let v = Math.max(0, row - 1); v <= Math.min(rows - 1, row + 1); v++) {
        coast.fill(1, v * columns + a, v * columns + b)
      }
    }
  }
  for (let p = w; p < bank.length; p++) bank[p] = Math.min(bank[p], bank[p - w] + pitch)
  for (let p = bank.length - w - 1; p >= 0; p--) bank[p] = Math.min(bank[p], bank[p + w] + pitch)
  function distance(x: number, z: number) {
    const i = Math.min(w - 2, x >> 2),
      j = Math.min(h - 2, z >> 2)
    const p = i + j * w,
      s = x / pitch - i,
      t = z / pitch - j
    return (
      (bank[p] * (1 - s) + bank[p + 1] * s) * (1 - t) + (bank[p + w] * (1 - s) + bank[p + 1 + w] * s) * t
    )
  }
  return { coast, distance }
}

// Decimetre patches taper into the coarse grid over the outer 32 metres.
function landmark(data: number[], x: number, z: number, height: number) {
  const a = x - data[0],
    b = z - data[1]
  const d = Math.max(Math.abs(a), Math.abs(b))
  if (d >= 80) return height
  const u = (a + 80) / 16,
    v = (b + 80) / 16
  const p = 2 + Math.floor(u) + 11 * Math.floor(v)
  const s = u % 1,
    t = v % 1
  const y =
    (data[p] * (1 - s) + data[p + 1] * s) * (1 - t) + (data[p + 11] * (1 - s) + data[p + 12] * s) * t
  const w = Math.min(1, (80 - d) / 32)
  return height + (y * 0.1 - height) * w * w * (3 - 2 * w)
}

function layout({ points }: Route) {
  const steps = new Uint8Array(count).fill(8)
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length]
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 32))
    for (let k = 0; k < n; k++) {
      const x = (a.x - X + ((b.x - a.x) * k) / n) / size,
        z = (a.z - Z + ((b.z - a.z) * k) / n) / size
      for (let j = Math.max(0, Math.floor(z) - 3); j <= Math.min(rows - 1, Math.floor(z) + 3); j++) {
        for (
          let col = Math.max(0, Math.floor(x) - 3);
          col <= Math.min(columns - 1, Math.floor(x) + 3);
          col++
        ) {
          const d = Math.max(Math.abs(j + 0.5 - z), Math.abs(col + 0.5 - x))
          const t = j * columns + col
          steps[t] = Math.min(steps[t], d < 0.98 ? 1 : d < 1.98 ? 2 : d < 2.98 ? 4 : 8)
        }
      }
    }
  }
  return steps
}

export function fallback(route: Route) {
  const steps = layout(route)
  const result = field(steps, offsets(steps))
  const bank = shoreline()
  for (let id = 0; id < count; id++) {
    const i = id % columns,
      j = (id / columns) | 0
    const x = X + i * size,
      z = Z + j * size
    const nearby = patches.filter(
      (p) =>
        Math.abs(p[0] - x - size / 2) < 80 + size / 2 && Math.abs(p[1] - z - size / 2) < 80 + size / 2,
    )
    const a = hills[j][i],
      b = hills[j][i + 1],
      c = hills[j + 1][i],
      d = hills[j + 1][i + 1]
    const step = steps[id]
    const dry = !bank.coast[id] && !nearby.length
    let p = result.offsets[id]
    for (let v = 0; v <= size; v += step) {
      const left = a + ((c - a) * v) / size,
        right = b + ((d - b) * v) / size
      if (dry) {
        for (let u = 0; u <= size; u += step) {
          result.heights[p++] = Math.max(46, Math.round(100 * (left + ((right - left) * u) / size)))
        }
        continue
      }
      for (let u = 0; u <= size; u += step) {
        const distance = bank.distance(i * size + u, j * size + v)
        let y = left + ((right - left) * u) / size
        for (let k = 0; k < nearby.length; k++) y = landmark(nearby[k], x + u, z + v, y)
        const beach = distance * (0.21 + Math.max(0, distance) * 0.025)
        result.heights[p++] = Math.round(100 * Math.min(Math.max(0.46, y), beach)) || -1
      }
    }
  }
  return result
}
