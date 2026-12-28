import { columns, count, size, type Field } from './field'

/**
 * A binary triangle tree shares a split with the triangle across its
 * hypotenuse. Every ancestor must be active before a descendant can split.
 * First merge the radii on tile boundaries, then propagate them inward.
 */
export function refine({ steps, offsets, heights: h, radii: r }: Field) {
  function pair(i: number, j: number, south: boolean, d: number) {
    const a = steps[i],
      b = steps[j]
    if (a > d && b > d) return
    const n = size / a + 1,
      m = size / b + 1
    const left = offsets[i] + (n - 1) * (south ? n : 1)
    const right = offsets[j]
    const du = (d * (south ? 1 : n)) / a,
      dv = (d * (south ? 1 : m)) / b
    for (let k = 1; k * d < size; k += 2) {
      const p = left + k * du,
        q = right + k * dv
      if (a <= d && b <= d) {
        r[p] = r[q] = Math.max(r[p], r[q])
      } else {
        // Adjacent pitches differ by at most two. The unsupported midpoint
        // is always a leaf, so no child can force a T-junction here.
        const v = a <= d ? p : q,
          s = a <= d ? du : dv
        r[v] = 0
        h[v] = Math.round((h[v - s] + h[v + s]) * 0.5)
      }
    }
  }

  // The same few integer centimetre errors occur across millions of nodes.
  // |2m-a-b| is at most twice the full Int16 range.
  const radiiForError = new Uint16Array(2 * 65535 + 1)
  function thresholds(min: number, max: number) {
    radiiForError.fill(Math.floor(max))
    for (let n = 0; n < max; n++) radiiForError[n] = Math.min(max, Math.max(min, Math.ceil(1.46 * n)))
  }
  for (let d = 1; d < size; d *= 2) {
    const limit = Math.min(46 * d, 910 + 2 * d)
    const padding = Math.ceil(d * Math.SQRT1_2)
    thresholds(18 * d, limit)
    for (let id = 0; id < count; id++) {
      if (steps[id] > d) continue
      const step = d / steps[id],
        n = size / steps[id],
        stride = n + 1
      const base = offsets[id]
      for (let z = 0; z <= n; z += step) {
        const horizontal = z % (2 * step) === 0
        const delta = horizontal ? step : stride * step
        for (let x = horizontal ? step : 0; x <= n; x += 2 * step) {
          const p = base + z * stride + x
          const error = Math.abs(2 * h[p] - h[p - delta] - h[p + delta])
          let radius = Math.max(r[p], radiiForError[error])
          if (step > 1) {
            const l = p - step / 2,
              u = p + step / 2,
              halfRow = (stride * step) / 2
            const child = Math.max(
              x && z ? r[l - halfRow] : 0,
              x < n && z ? r[u - halfRow] : 0,
              x && z < n ? r[l + halfRow] : 0,
              x < n && z < n ? r[u + halfRow] : 0,
            )
            radius = Math.max(radius, child + padding)
          }
          r[p] = radius
        }
      }
    }
    for (let id = 0; id < count; id++) {
      if ((id + 1) % columns !== 0) pair(id, id + 1, false, d)
      if (id + columns < count) pair(id, id + columns, true, d)
    }
    thresholds(26 * d, 1.42 * limit)
    for (let id = 0; id < count; id++) {
      if (steps[id] > d) continue
      const s = d / steps[id],
        n = size / steps[id],
        row = (n + 1) * s
      for (let j = s; j < n; j += 2 * s) {
        for (let i = s; i < n; i += 2 * s) {
          const p = offsets[id] + j * (n + 1) + i
          const children = Math.max(r[p - s], r[p + s], r[p - row], r[p + row])
          const error = Math.max(
            Math.abs(2 * h[p] - h[p - s - row] - h[p + s + row]),
            Math.abs(2 * h[p] - h[p + s - row] - h[p - s + row]),
          )
          r[p] = Math.max(r[p], children + d, radiiForError[error])
        }
      }
    }
  }
}
