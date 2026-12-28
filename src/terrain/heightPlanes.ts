/**
 * RHE1 and FRL1 store delta codes in two consecutive byte planes. Stage
 * the low bytes directly in the final height array. As their high bytes
 * arrive, reconstruct each row (RHE1) or complete tile (FRL1) in place.
 * The caller validates the total length and passes just the height bytes.
 */
export function heightPlanes(samples: number, runLength: (index: number) => number) {
  const heights = new Int16Array(samples)
  let offset = 0,
    run = 0,
    end = 0,
    y = 0

  function write(bytes: Uint8Array) {
    const low = Math.min(bytes.length, Math.max(0, samples - offset))
    if (low) heights.set(bytes.subarray(0, low), offset)
    let p = offset + low - samples
    let i = low
    while (i < bytes.length) {
      if (p === end) {
        end += runLength(run++)
        y = 0
      }
      // Decode a contiguous run, carrying only its last value across chunks.
      const stop = Math.min(end, p + bytes.length - i)
      if (!(stop > p)) throw new RangeError('Invalid terrain height run')
      let value = y
      for (; p < stop; p++) {
        const zig = heights[p] | (bytes[i++] << 8)
        value += (zig >>> 1) ^ -(zig & 1)
        heights[p] = value
      }
      y = value
    }
    offset += bytes.length
  }

  return { heights, write }
}
