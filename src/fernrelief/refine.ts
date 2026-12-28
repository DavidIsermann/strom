import { loadField, groundSampler, tileSize, X, Z, type Field, type Tile } from './field'

export type Point = { x: number; y: number; z: number }

/**
 * Force refinement wherever a decimated plane could bury the lane or make
 * its verge float. Test the triangle containing the probe at *every* level,
 * including its ancestors on the way down. Only the lowest path constrains
 * the ground at grade-separated crossings.
 */
function protect(field: Field, route: Point[]) {
  const { tiles, width, depth } = field
  const ground = groundSampler(field)
  function probe(x: number, z: number, y: number) {
    const floor = ground(x, z)
    const col = Math.floor((x - X) / tileSize),
      row = Math.floor((z - Z) / tileSize)
    const tile = tiles[row * width + col]
    if (col < 0 || row < 0 || col >= width || row >= depth || tile.step !== 1 || floor > y - 0.045) {
      throw new Error('Long terrain and route mismatch. Rebuild public/fernrelief.')
    }
    const { heights: h, radii, stride } = tile
    const u = (x - X) / tileSize - col,
      v = (z - Z) / tileSize - row
    let a = 0,
      b = h.length - 1
    let c = u > v ? tileSize : tileSize * stride
    let wa = 1 - Math.max(u, v),
      wb = Math.min(u, v),
      wc = Math.abs(u - v)
    for (let span = tileSize; span > 1; span /= 2) {
      for (let split = 0; split < 2; split++) {
        const m = (a + b) / 2
        const height = (wa * h[a] + wb * h[b] + wc * h[c]) * 0.01
        if (height > y - 0.085 || (y - floor < 0.27 && Math.abs(height - floor) > 0.027)) radii[m] = 8192
        if (wa >= wb) {
          b = a
          a = c
          const next = wb * 2
          wb = wa - wb
          wa = wc
          wc = next
        } else {
          a = b
          b = c
          const next = wa * 2
          wa = wb - wa
          wb = wc
          wc = next
        }
        c = m
      }
    }
  }
  for (let i = 0; i < route.length; i++) {
    const a = route[i],
      b = route[(i + 1) % route.length]
    const dx = b.x - a.x,
      dz = b.z - a.z,
      len = Math.hypot(dx, dz)
    const steps = Math.ceil(len)
    for (let k = 0; k < steps; k++) {
      const t = k / steps
      for (let offset = -2.7; offset <= 2.71; offset += 0.9) {
        probe(
          a.x + t * dx + (offset * dz) / len,
          a.z + t * dz - (offset * dx) / len,
          a.y + t * (b.y - a.y),
        )
      }
    }
  }
}

// A split is keyed by the midpoint of the hypotenuse. Propagate child
// influence discs upwards, synchronising the two copies of each shared
// edge before either adjacent tile computes the next coarser diagonal.
function join(a: Tile, b: Tile, d: number, across: boolean) {
  const sa = ((across ? a.stride : 1) * d) / a.step
  const sb = ((across ? b.stride : 1) * d) / b.step
  const edge = (across ? 1 : a.stride) * (a.stride - 1)
  for (let n = 1; n * d < tileSize; n += 2) {
    const i = edge + n * sa,
      j = n * sb
    const r = a.radii[i] && b.radii[j] ? Math.max(a.radii[i], b.radii[j]) : 0
    a.radii[i] = b.radii[j] = r
  }
}

/** At a 1 m / 4 m interface, disable the unsupported edge midpoints AND
 * their children. Otherwise a T-junction could appear one cell inland. */
function stopFineEdge(tile: Tile, horizontal: boolean, last: boolean, d: number) {
  const { stride, radii } = tile
  const du = horizontal ? 1 : stride
  const dv = horizontal ? stride : 1
  const edge = last ? (stride - 1) * dv : 0
  for (let n = d; n < tileSize; n += 2 * d) {
    const p = edge + n * du
    radii[p] = 0
    if (d === 1) {
      const inward = last ? -dv : dv
      radii[p + 2 * inward] = 0
      radii[p + inward - du] = radii[p + inward + du] = 0
    }
  }
}

export function refine(field: Field, route: Point[]) {
  const { tiles, width } = field
  protect(field, route)
  for (let d = 1; d < tileSize; d *= 2) {
    const limit = Math.min(60 * d, 760 + 2 * d)
    const padding = Math.ceil(d * Math.SQRT1_2)
    for (const { step, stride, heights: h, radii: r } of tiles) {
      if (step > d) continue
      const s = d / step,
        row = s * stride,
        end = stride - 1
      for (let z = 0; z <= end; z += s) {
        const horizontal = z % (2 * s) === 0
        const delta = horizontal ? s : row
        for (let x = horizontal ? s : 0; x <= end; x += 2 * s) {
          const p = z * stride + x
          const error = Math.abs(2 * h[p] - h[p - delta] - h[p + delta])
          let radius = Math.max(r[p], Math.min(limit, Math.max(19 * d, Math.ceil(1.7 * error))))
          if (s > 1) {
            const l = p - s / 2,
              right = p + s / 2,
              j = row / 2
            const top = z === 0 ? 0 : Math.max(x ? r[l - j] : 0, x < end ? r[right - j] : 0)
            const bottom = z === end ? 0 : Math.max(x ? r[l + j] : 0, x < end ? r[right + j] : 0)
            radius = Math.max(radius, padding + Math.max(top, bottom))
          }
          r[p] = radius
        }
      }
    }
    // A perpendicular edge at a resolution corner must inherit the
    // restriction *before* copies of shared edges are synchronised.
    if (d < 4) {
      for (let i = 0; i < tiles.length; i++) {
        const a = tiles[i]
        if (a.step !== 1) continue
        if (i % width && tiles[i - 1].step === 4) stopFineEdge(a, false, false, d)
        if ((i + 1) % width && tiles[i + 1].step === 4) stopFineEdge(a, false, true, d)
        if (tiles[i - width]?.step === 4) stopFineEdge(a, true, false, d)
        if (tiles[i + width]?.step === 4) stopFineEdge(a, true, true, d)
      }
    }
    for (let i = 0; i < tiles.length; i++) {
      const a = tiles[i]
      for (let dir = 0; dir < 2; dir++) {
        if (dir === 0 && (i + 1) % width === 0) continue
        const b = tiles[i + (dir === 0 ? 1 : width)]
        if (!b) continue
        if (a.step <= d && b.step <= d) join(a, b, d, dir === 0)
      }
    }
    for (const { step, stride, heights: h, radii: r } of tiles) {
      if (step > d) continue
      const s = d / step,
        row = s * stride,
        end = stride - 1
      for (let z = s; z < end; z += 2 * s) {
        for (let x = s; x < end; x += 2 * s) {
          const p = z * stride + x
          // The two-metre square immediately against a coarse tile has
          // all four children disabled by stopFineEdge.
          const child = Math.max(r[p - s], r[p + s], r[p - row], r[p + row])
          if (!child) continue
          const error = Math.max(
            Math.abs(2 * h[p] - h[p - row - s] - h[p + row + s]),
            Math.abs(2 * h[p] - h[p - row + s] - h[p + row - s]),
          )
          r[p] = Math.max(
            r[p],
            child + d,
            Math.min(1.4 * limit, Math.max(27 * d, Math.ceil(1.7 * error))),
          )
        }
      }
    }
  }
}

export async function prepare(route: Point[], signal: AbortSignal) {
  const field = await loadField(signal)
  if (!route.length) throw new Error('Empty long course')
  refine(field, route)
  return field
}
