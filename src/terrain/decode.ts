import { rhine } from './grid'
import { heightPlanes } from './heightPlanes'

// Feed the gzip output directly into the two final buffers. Keeping these
// separate lets ground() outlive the colour upload without retaining its bytes.
function decoder(grid: typeof rhine) {
  const { vertices, stride, textureWidth, textureHeight } = grid
  const size = textureWidth * textureHeight
  const colour = 4 + 2 * vertices
  const length = colour + 4 * size
  let elevation: ReturnType<typeof heightPlanes> | undefined
  let rgba: Uint8Array<ArrayBuffer> | undefined
  let offset = 0

  function invalid(): never {
    throw new Error(`Invalid Rhine terrain cache. Rebuild public/terrain/${grid.file}.`)
  }

  function write(bytes: Uint8Array) {
    const end = offset + bytes.length
    if (end > length) invalid()
    let i = 0
    while (offset < 4 && offset < end) {
      if (bytes[i++] !== 'RHE1'.charCodeAt(offset++)) invalid()
    }
    if (offset === end) return

    if (offset < colour) {
      elevation ??= heightPlanes(vertices, () => stride)
      const n = Math.min(end, colour) - offset
      elevation.write(bytes.subarray(i, i + n))
      i += n
      offset += n
    }
    if (offset === end) return

    // Both RHE1 fields fit in 32-bit offsets. Keep the destination and
    // integer cursors local in the per-byte loop.
    // Only advance the shared stream position once per plane fragment.
    const pixels = (rgba ??= new Uint8Array(4 * size))
    while (offset < end) {
      const channel = Math.floor((offset - colour) / size)
      const start = colour + channel * size
      const stop = Math.min(end, start + size)
      const last = (i + stop - offset) >>> 0
      let p = (4 * (offset - start) + channel) >>> 0
      for (; i < last; i++, p += 4) {
        const value = bytes[i]
        pixels[p] = (value << 2) | (value >> 4)
      }
      offset = stop
    }
  }

  function finish() {
    if (offset !== length || !elevation || !rgba) invalid()
    return { heights: elevation.heights, rgba }
  }
  return { write, finish }
}

export function decodeField(data: Uint8Array, grid = rhine) {
  const field = decoder(grid)
  field.write(data)
  return field.finish()
}

/** Inflate and decode while the gzip bytes arrive. Shared by the worker and the page. */
export async function unpackField(packed: ReadableStream<Uint8Array<ArrayBuffer>>, grid = rhine) {
  const field = decoder(grid)
  await packed
    .pipeThrough(new DecompressionStream('gzip'))
    .pipeTo(new WritableStream({ write: field.write }))
  return field.finish()
}
