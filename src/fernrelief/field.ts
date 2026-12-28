import { heightPlanes } from '../terrain/heightPlanes'

export const X = -10240,
  Z = -16384
export const tileSize = 128,
  pageSize = 1024
export const columns = 96,
  rows = 128
export const strips = 4
export const base = '/fernrelief/'

export type Tile = {
  step: number
  stride: number
  heights: Int16Array
  radii: Uint16Array
  photo: boolean
}

export type Field = {
  tiles: Tile[]
  width: number
  depth: number
}

function invalid(): never {
  throw new Error('Invalid long terrain data. Rebuild public/fernrelief.')
}

const count = (columns * rows) / strips

function payload(header: Uint8Array, strip: number) {
  if (String.fromCharCode(...header.subarray(0, 4)) !== 'FRL1' || header[4] !== strip) invalid()
  let samples = 0
  const layout = Array.from({ length: count }, (_, i) => {
    const flags = header[5 + i]
    if (flags > 3) invalid()
    const step = flags & 1 ? 1 : 4
    const stride = tileSize / step + 1
    samples += stride * stride
    return { step, stride, photo: !!(flags & 2) }
  })
  const { heights, write } = heightPlanes(samples, (i) => layout[i].stride ** 2)
  function finish() {
    const radii = new Uint16Array(samples)
    let offset = 0
    return layout.map((tile) => {
      const from = offset
      offset += tile.stride ** 2
      return { ...tile, heights: heights.subarray(from, offset), radii: radii.subarray(from, offset) }
    })
  }
  return { length: 2 * samples, write, finish }
}

// Only the variable-pitch layout has to be collected before decoding can
// begin. The four concurrent inflaters never need a second full strip each.
function decoder(strip: number) {
  const header = new Uint8Array(5 + count)
  let body: ReturnType<typeof payload> | undefined
  let offset = 0
  function write(bytes: Uint8Array) {
    const n = Math.min(bytes.length, Math.max(0, header.length - offset))
    if (n) header.set(bytes.subarray(0, n), offset)
    offset += bytes.length
    if (offset <= header.length) return
    body ??= payload(header, strip)
    if (offset > header.length + body.length) invalid()
    body.write(bytes.subarray(n))
  }
  function finish() {
    if (!body || offset !== header.length + body.length) invalid()
    return body.finish()
  }
  return { write, finish }
}

/** The elevation field is independent of the asynchronously paged albedo maps. */
export function decodeStrip(data: Uint8Array, strip: number): Tile[] {
  const band = decoder(strip)
  band.write(data)
  return band.finish()
}

export async function loadField(signal: AbortSignal): Promise<Field> {
  const bands = await Promise.all(
    Array.from({ length: strips }, async (_, strip) => {
      const path = base + strip + '.bin'
      const response = await fetch(path, { signal })
      if (!response.ok || !response.body) throw new Error('Missing local terrain ' + path)
      const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
      const band = decoder(strip)
      await stream.pipeTo(new WritableStream({ write: band.write }))
      return band.finish()
    }),
  )
  return { tiles: bands.flat(), width: columns, depth: rows }
}

/** Interpolate the same alternating diagonals used by the finest triangle mesh. */
export function groundSampler({ tiles, width, depth }: Field) {
  return (x: number, z: number) => {
    const u = x - X,
      v = z - Z
    if (u < 0 || v < 0 || u > width * tileSize || v > depth * tileSize) return 0
    const col = Math.min(Math.floor(u / tileSize), width - 1)
    const row = Math.min(Math.floor(v / tileSize), depth - 1)
    const { step, stride, heights: h } = tiles[row * width + col]
    const tx = (u - col * tileSize) / step,
      tz = (v - row * tileSize) / step
    const i = Math.min(Math.floor(tx), stride - 2),
      j = Math.min(Math.floor(tz), stride - 2)
    const p = i + stride * j
    const a = h[p],
      b = h[p + 1],
      c = h[p + stride],
      d = h[p + stride + 1]
    const s = tx - i,
      t = tz - j
    if ((i ^ j) & 1) {
      return (
        (s + t <= 1 ? a + s * (b - a) + t * (c - a) : d + (1 - s) * (c - d) + (1 - t) * (b - d)) * 0.01
      )
    }
    return (s >= t ? a + s * (b - a) + t * (d - b) : a + s * (d - c) + t * (c - a)) * 0.01
  }
}
