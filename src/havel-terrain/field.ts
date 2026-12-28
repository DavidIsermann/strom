import { heightPlanes } from '../terrain/heightPlanes'
import type { XYZ } from '../world/path'

export const X = -7168,
  Z = -5120,
  size = 128
export const columns = 96,
  rows = 112,
  count = rows * columns
export const base = '/havel-terrain/'

export type Section = { from: number; to: number; kind: 'krone' | 'chaussee' | 'urban' }
export type Route = {
  points: readonly XYZ[]
  distances: readonly number[]
  sections: readonly Section[]
  spans: readonly { from: number; to: number }[]
}

export type Field = {
  measured: boolean
  steps: Uint8Array
  offsets: Uint32Array
  heights: Int16Array
  radii: Uint16Array
  // Only tiles touched by the cross section have a shoulder channel.
  verge: (Uint8Array | undefined)[]
}

export function offsets(steps: Uint8Array) {
  if (steps.length !== count) throw new RangeError('Ungültiger Berliner Geländeausschnitt')
  const result = new Uint32Array(count + 1)
  for (let i = 0; i < count; i++) {
    const s = steps[i]
    if (
      (s !== 1 && s !== 2 && s !== 4 && s !== 8) ||
      (i % columns && !compatible(s, steps[i - 1])) ||
      (i >= columns && !compatible(s, steps[i - columns]))
    ) {
      throw new RangeError('Ungültige Berliner Rasterweite')
    }
    result[i + 1] = result[i] + (size / s + 1) ** 2
  }
  if (result[count] > 28_000_000) throw new RangeError('Zu großes Berliner Höhenfeld')
  return result
}

function compatible(a: number, b: number) {
  return a <= b * 2 && b <= a * 2
}

export function field(steps: Uint8Array, starts: Uint32Array, data?: Int16Array): Field {
  const samples = starts[count]
  return {
    measured: !!data,
    steps,
    offsets: starts,
    heights: data ?? new Int16Array(samples),
    radii: new Uint16Array(samples),
    verge: new Array(count),
  }
}

export async function decode(stream: ReadableStream<Uint8Array>) {
  const header = new Uint8Array(count + 4)
  const steps = header.subarray(4)
  let starts: Uint32Array | undefined
  let body: ReturnType<typeof heightPlanes> | undefined
  let received = 0
  await stream.pipeTo(
    new WritableStream<Uint8Array>({
      write(bytes) {
        const n = Math.min(bytes.length, Math.max(0, header.length - received))
        if (n) header.set(bytes.subarray(0, n), received)
        received += bytes.length
        if (received <= header.length) return
        if (!starts) {
          if (String.fromCharCode(...header.subarray(0, 4)) !== 'HVL1') {
            throw new Error('Unbekannte Berliner Geländeversion')
          }
          const start = (starts = offsets(steps))
          body = heightPlanes(start[count], (i) => start[i + 1] - start[i])
        }
        if (received > header.length + 2 * starts[count]) throw new RangeError('HVL1-Überlauf')
        body!.write(bytes.subarray(n))
      },
    }),
  )
  if (!body || !starts || received !== header.length + 2 * starts[count]) {
    throw new Error('Unvollständiges Berliner Höhenfeld')
  }
  return field(steps, starts, body.heights)
}

export async function load(signal: AbortSignal) {
  const res = await fetch(base + 'grunewald-v1.bin', { signal })
  if (!res.ok || !res.body) throw new Error('Berliner Datenpaket fehlt')
  return decode(res.body.pipeThrough(new DecompressionStream('gzip')))
}

// Use the same alternating diagonals as the finest triangle mesh. Queries
// do not depend on camera distance, the active buffers or the current LOD.
export function sampler({ steps, offsets, heights: h }: Field) {
  return (x: number, z: number) => {
    const u = x - X,
      v = z - Z
    if (u < 0 || v < 0 || u > size * columns || v > size * rows) return 0
    const i = Math.min(columns - 1, Math.floor(u / size))
    const j = Math.min(rows - 1, Math.floor(v / size))
    const id = i + columns * j
    const step = steps[id],
      n = size / step
    const tx = (u - i * size) / step,
      tz = (v - j * size) / step
    const col = Math.min(Math.floor(tx), n - 1),
      row = Math.min(Math.floor(tz), n - 1)
    const p = offsets[id] + col + row * (n + 1)
    const a = h[p],
      b = h[p + 1],
      c = h[p + n + 1],
      d = h[p + n + 2]
    const s = tx - col,
      t = tz - row
    if ((col ^ row) & 1) {
      return (
        (s + t <= 1 ? a + (b - a) * s + (c - a) * t : d + (c - d) * (1 - s) + (b - d) * (1 - t)) * 0.01
      )
    }
    return (s >= t ? a + (b - a) * s + (d - b) * t : a + (d - c) * s + (c - a) * t) * 0.01
  }
}
