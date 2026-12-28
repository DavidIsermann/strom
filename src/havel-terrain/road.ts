import { clamp, mix } from '../world/path'
import { railBed } from './railbed'
import { cuts } from './contours'
import { columns, count, rows, size, X, Z, type Field, type Route, type Section } from './field'

const widths = { krone: [3.15, 1.65], chaussee: [5.8, 1.7], urban: [3, 1.5] }
const inset = 0.128
const reach = 28
const stride = size + 1
export const fixed = 8192

function smooth(lo: number, hi: number, x: number) {
  const t = clamp((x - lo) / (hi - lo), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Positive to the right of the rider. Blend across the lap seam too. */
export function profile(sections: readonly Section[], length: number, s: number) {
  let kind: Section['kind'] = 'urban'
  for (let i = 0; i < sections.length; i++) {
    const section = sections[i]
    let delta = s - section.from
    if (delta > length / 2) delta -= length
    if (delta < -length / 2) delta += length
    if (Math.abs(delta) <= 25) {
      const t = smooth(-25, 25, delta)
      const prev = sections[(i + sections.length - 1) % sections.length]
      const a = widths[prev.kind],
        b = widths[section.kind]
      return { left: mix(a[0], b[0], t), right: mix(a[1], b[1], t) }
    }
    if (s >= section.from && s <= section.to) kind = section.kind
  }
  return { left: widths[kind][0], right: widths[kind][1] }
}

function segments(route: Route) {
  const { points, distances, sections, spans } = route
  const length = distances[points.length]
  return points.map((a, i) => {
    const b = points[(i + 1) % points.length]
    const dx = b.x - a.x,
      dz = b.z - a.z
    const l = Math.hypot(dx, dz)
    const head = profile(sections, length, distances[i])
    const tail = profile(sections, length, distances[i + 1])
    const structures = spans.filter((s) => s.from < distances[i + 1] + 2 && s.to > distances[i] - 2)
    return { a, b, dx, dz, l, head, tail, structures, start: distances[i], end: distances[i + 1] }
  })
}

type Segment = ReturnType<typeof segments>[number]

function index(parts: Segment[]) {
  const bins: Segment[][] = Array.from({ length: count }, () => [])
  for (const part of parts) {
    const { a, b, l } = part
    if (l === 0) continue
    const left = Math.max(0, Math.floor((Math.min(a.x, b.x) - reach - X) / size))
    const right = Math.min(columns - 1, Math.floor((Math.max(a.x, b.x) + reach - X) / size))
    const top = Math.max(0, Math.floor((Math.min(a.z, b.z) - reach - Z) / size))
    const bottom = Math.min(rows - 1, Math.floor((Math.max(a.z, b.z) + reach - Z) / size))
    for (let j = top; j <= bottom; j++) {
      for (let i = left; i <= right; i++) bins[i + j * columns].push(part)
    }
  }
  return bins
}

// At a grade-separated crossing, the nearest segment and the lowest road
// are not necessarily the same. Accumulate an independent minimum ceiling.
function crossSections(field: Field, parts: Segment[]) {
  const { steps, heights: h, offsets, verge } = field
  const bins = index(parts)
  const distance = new Float32Array(stride * stride)
  const level = new Float32Array(distance.length)
  const weight = new Float32Array(distance.length)
  const shoulder = new Float32Array(distance.length)
  const ceiling = new Float32Array(distance.length)
  for (let id = 0; id < count; id++) {
    if (!bins[id].length) continue
    if (steps[id] !== 1) throw new RangeError('Kurs außerhalb des Berliner Feinrasters')
    const ox = X + (id % columns) * size,
      oz = Z + Math.floor(id / columns) * size
    const start = offsets[id]
    distance.fill(reach)
    ceiling.fill(200)
    const margins = (verge[id] = new Uint8Array(distance.length))
    for (const { a, b, dx, dz, l, head, tail, start: from, end, structures } of bins[id]) {
      const top = Math.max(0, Math.ceil(Math.min(a.z, b.z) - oz - reach))
      const bottom = Math.min(size, Math.floor(Math.max(a.z, b.z) - oz + reach))
      const left = Math.max(0, Math.ceil(Math.min(a.x, b.x) - ox - reach))
      const right = Math.min(size, Math.floor(Math.max(a.x, b.x) - ox + reach))
      const tx = dx / l,
        tz = dz / l
      // Intersect each raster row with the extended segment's end planes.
      // The exact projection below still owns the endpoint decision.
      const half = (l * 0.5 + 4) / Math.abs(tx)
      for (let j = top; j <= bottom; j++) {
        const z = j + oz - a.z
        const center = tx ? a.x - ox + (l * 0.5 - z * tz) / tx : 0
        const lo = Math.max(left, Math.floor(center - half))
        const hi = Math.min(right, Math.ceil(center + half))
        for (let i = lo; i <= hi; i++) {
          const x = i + ox - a.x
          const along = x * tx + z * tz,
            side = z * tx - x * tz
          if (along < -4 || along > l + 4) continue
          const clipped = clamp(along, 0, l),
            excess = Math.abs(along - clipped)
          const ds = side * side + excess * excess
          if (ds >= reach * reach) continue
          const t = clipped / l,
            p = i + j * stride,
            d = Math.sqrt(ds)
          const outside = d - (side < 0 ? mix(head.left, tail.left, t) : mix(head.right, tail.right, t))
          const y = mix(a.y, b.y, t) - inset
          let deck = 0
          if (structures.length) {
            const s = mix(from, end, t)
            for (const span of structures) {
              deck = Math.max(deck, smooth(0, 9, Math.min(s - span.from, span.to - s)))
            }
          }
          // Let the cap rise beyond both endpoints. Otherwise the previous
          // sample cuts steps into the uphill and the whole bank is flattened.
          const clearance = Math.max(0, outside - 1.28)
          const cap = y + 0.14 * excess + 0.135 * clearance * clearance - 0.38 * deck
          if (cap < ceiling[p]) ceiling[p] = cap
          if (d >= distance[p]) continue
          distance[p] = d
          level[p] = y
          weight[p] = 1 - deck
          shoulder[p] = outside
        }
      }
    }
    for (let p = 0; p < distance.length; p++) {
      if (distance[p] === reach) continue
      const natural = h[start + p] * 0.01,
        edge = shoulder[p]
      const toe = 5.3 + Math.min(13, 1.65 * Math.abs(level[p] - natural))
      const blend = weight[p] * (1 - smooth(1.32, toe, edge))
      const target = level[p] - 0.053 * clamp(edge, 0, 2.4)
      // Keep the original shoreline under a deck and at the foot of a dam.
      const wet = natural <= 0 ? 1 - smooth(1.35, 2.8, edge) : 1
      const y = Math.min(ceiling[p], mix(natural, target, blend * wet))
      h[start + p] = Math.round(y * 100)
      margins[p] = Math.round(255 * weight[p] * clamp((4.8 - edge) / 6, 0, 1))
    }
  }
}

/** At each candidate LOD, reserve the split if its plane would intersect
 * pavement or detach a verge. Descend using barycentric coordinates. */
function protect(field: Field, parts: Segment[]) {
  const { heights: h, radii, offsets } = field
  function probe(x: number, z: number, y: number, deck: boolean) {
    const col = Math.floor((x - X) / size),
      row = Math.floor((z - Z) / size)
    const u = (x - X) / size - col,
      v = (z - Z) / size - row
    const id = row * columns + col
    if (col < 0 || col >= columns || row < 0 || row >= rows || field.steps[id] !== 1) {
      throw new RangeError('Strecke außerhalb des Havel-Modells')
    }
    let a = offsets[id],
      b = offsets[id + 1] - 1
    let c = a + (u > v ? size : size * stride)
    let wa = 1 - Math.max(u, v),
      wb = Math.min(u, v),
      wc = Math.abs(u - v)
    for (let k = 0; k < 14; k++) {
      const m = (a + b) >> 1
      const dy = y - (wa * h[a] + wb * h[b] + wc * h[c]) * 0.01
      if (dy < 0.103 || (!deck && dy > 0.205)) radii[m] = fixed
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
  for (const { a, b, dx, dz, l, head, tail, structures } of parts) {
    const n = Math.ceil(l / 0.67)
    for (let k = 0; k < n; k++) {
      const t = k / n
      const left = mix(head.left, tail.left, t),
        right = mix(head.right, tail.right, t)
      // Include a buffer beyond the asphalt so a coarse diagonal that
      // grazes the edge between probes is also retained.
      const across = Math.ceil((left + right + 1) / 0.8)
      for (let i = 0; i <= across; i++) {
        const lateral = mix(-left - 0.5, right + 0.5, i / across)
        probe(
          a.x + t * dx - (lateral * dz) / l,
          a.z + t * dz + (lateral * dx) / l,
          mix(a.y, b.y, t),
          !!structures.length,
        )
      }
    }
  }
}

// The ground model includes interpolated deck heights at the railway
// stations. Cut back the four through tracks and the Jafféstraße footpath
// after grading the approaches. The caps rise into the natural banks.
function cuttings({ steps, offsets, heights, radii }: Field) {
  for (const [level, ...axis] of cuts) {
    for (let k = 0; k + 3 < axis.length; k += 2) {
      const x = axis[k],
        z = axis[k + 1]
      const dx = axis[k + 2] - x,
        dz = axis[k + 3] - z
      const left = Math.min(x, x + dx) - 14,
        right = Math.max(x, x + dx) + 14
      const top = Math.min(z, z + dz) - 14,
        bottom = Math.max(z, z + dz) + 14
      for (let j = Math.floor((top - Z) / size); j <= (bottom - Z) / size; j++) {
        for (let i = Math.floor((left - X) / size); i <= (right - X) / size; i++) {
          const id = i + j * columns,
            pitch = steps[id],
            n = size / pitch
          for (let v = 0; v <= n; v++) {
            const b = Z + j * size + v * pitch - z
            if (z + b < top || z + b > bottom) continue
            for (let u = 0; u <= n; u++) {
              const a = X + i * size + u * pitch - x
              const t = clamp((a * dx + b * dz) / (dx * dx + dz * dz), 0, 1)
              const d = Math.sqrt((a - t * dx) ** 2 + (b - t * dz) ** 2)
              if (d >= 14) continue
              const p = offsets[id] + v * (n + 1) + u
              const cap = level - 0.22 + 0.18 * Math.max(0, d - 3.8) ** 2
              heights[p] = Math.min(heights[p], Math.round(cap * 100))
              if (d <= 5 && !(u % 2) && !(v % 2)) radii[p] = Math.max(radii[p], 420)
            }
          }
        }
      }
    }
  }
}

export function fitRoad(field: Field, route: Route) {
  const parts = segments(route)
  crossSections(field, parts)
  railBed(field)
  cuttings(field)
  protect(field, parts)
}
