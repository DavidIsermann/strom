import type { Builder, Vec } from '../riverlife/geometry'
import { clamp, mix } from '../world/path'
import { fall, level, point, ramp, spacing, surface, type Ground, type Row } from './alignment'

export const crossings = [
  { from: 2268, to: 2316, center: 2299.4, v: -17.1, skew: 0.38, width: 19, road: 8.2, reach: -10.4 },
  { from: 3330, to: 3378, center: 3354, v: -20.8, skew: -0.01, width: 8.8, road: 3.25, reach: 24 },
  { from: 4464, to: 4506, center: 4488.3, v: -20.7, skew: 0.018, width: 8.4, road: 3.1, reach: 24 },
]
type Crossing = (typeof crossings)[number]

// Only continue the three short, visible links beyond the tapered ends
// of the forest paths. Their actual entrances belong to Waldsaum.
function approach(
  b: Builder,
  g: Ground,
  pass: Crossing,
  front: number,
  depth: number,
  through: boolean,
) {
  const { center, v, skew, road, reach } = pass
  const exit = v + reach
  const lane = (d: number, s: number, rise = 0) => {
    const narrow = road > 4 ? 1 - 0.44 * clamp((d - v - 2) / 5, 0, 1) : 1
    const u = center + skew * (d - v) + s * narrow
    const sink = clamp((d - exit + 2) * 0.5, 0, 1) * 0.13
    return point(u, d, level(g, u, d) + 0.097 + rise - sink)
  }
  const tone = road > 4 ? 0x97928a : 0x5e5e58
  // Shade the floor towards the interior, and let light in from the
  // far end only where the terrain actually has a continuous opening.
  const end = front - depth
  const n = Math.ceil((exit - end) / 1.3)
  const light = (d: number) => {
    const near = clamp((d - front + 4) / 8, 0, 1)
    const far = through ? clamp((end + 6 - d) / 6, 0, 1) : 0
    return 0.063 + 0.937 * Math.max(near, far)
  }
  for (let i = 0; i < n; i++) {
    const d = mix(exit, end, i / n),
      e = mix(exit, end, (i + 1) / n)
    for (let j = 0; j < 4; j++) {
      const r = road * (j / 4 - 0.5),
        q = r + 0.25 * road
      b.quad(lane(d, r), lane(d, q), lane(e, q), lane(e, r), tone, light(d), light(e))
    }
    if (e < front) {
      for (const sign of [-1, 1]) {
        const r = (sign * road) / 2,
          q = (sign * pass.width) / 2
        b.quad(lane(d, r), lane(d, q), lane(e, q), lane(e, r), 0x726f65, light(d), light(e))
      }
    }
    if (road > 4 && d < v - 4.1) {
      // Narrow red cycle track and its raised kerb at the Hüttenweg mouth.
      const strip = (a: number, c: number, rise: number, colour: number) =>
        b.quad(
          lane(d, a, rise),
          lane(d, c, rise),
          lane(e, c, rise),
          lane(e, a, rise),
          colour,
          light(d),
          light(e),
        )
      strip(4.1, 4.29, 0.095, 0xc1bcb1)
      strip(4.29, 5.29, 0.086, 0x99564c)
      strip(5.29, 6.84, 0.086, 0x948d80)
      b.quad(
        lane(d, 4.1, -0.05),
        lane(d, 4.1, 0.095),
        lane(e, 4.1, 0.095),
        lane(e, 4.1, -0.05),
        0x726f65,
      )
    }
  }
}

function underpass(b: Builder, rows: Row[], g: Ground, pass: Crossing) {
  const { from, to, center, v, skew, width } = pass
  const start = rows[from / spacing],
    end = rows[to / spacing]
  const front = (start.mid + end.mid + start.edge + end.edge) * 0.5 + 1.08
  const s = center + skew * (front - v)
  const ledge = (start.y + end.y) * 0.5 - fall * start.edge
  const bottom = Math.min(level(g, s, front) - 0.46, ledge - 4.85)
  const half = width * 0.5
  const at = (u: number, y: number, d = 0) => point(s + u + d * skew, front + d, y)
  const slab = 0x9b998f,
    lip = 0xc4bfb1
  // At Fischerhüttenweg the DGM leaves a complete passage under both
  // carriageways. Elsewhere the survey interpolates a ridge under the
  // central reservation. Stop the lining in shadow before that ridge.
  const lt = ledge - 0.93
  const span = Math.ceil(start.edge + end.edge + 2.16)
  let depth = 0
  while (depth < span && level(g, s - skew * depth, front - depth) < lt - 2.28) depth++
  const through = depth === span
  if (!through)
    b.quad(
      at(-half, bottom, -depth),
      at(half, bottom, -depth),
      at(half, lt, -depth),
      at(-half, lt, -depth),
      0x27282b,
      0.8,
      0.42,
    )
  const sections = Math.ceil(depth / 3)
  for (let j = 0; j < sections; j++) {
    const d = (-depth * j) / sections,
      e = (-depth * (j + 1)) / sections
    const shade = (p: number) =>
      0.08 + 0.69 * (1 - clamp(Math.min(-p, through ? depth + p : depth) / 6, 0, 1))
    b.quad(
      at(-half, lt, d),
      at(half, lt, d),
      at(half, lt, e),
      at(-half, lt, e),
      0x57534f,
      shade(d),
      shade(e),
    )
    for (const side of [-half, half]) {
      b.quad(
        at(side, bottom, d),
        at(side, lt, d),
        at(side, lt, e),
        at(side, bottom, e),
        0x716e69,
        shade(d),
        shade(e),
      )
    }
  }
  for (const sign of [-1, 1]) {
    const inner = half * sign,
      outer = sign < 0 ? from - s : to - s
    b.quad(
      at(inner, bottom),
      at(outer, bottom),
      at(outer, lt + 0.05),
      at(inner, lt + 0.05),
      slab,
      0.55,
      0.88,
    )
    b.beam(at(inner, bottom, 0.04), at(inner, lt, 0.04), 0.19, 0xb5ab9e)
    for (let j = 1; j <= 3; j++) {
      const u = mix(inner, outer, j / 4)
      b.beam(at(u, bottom, 0.016), at(u, lt, 0.016), 0.046, 0x787872)
    }
    const wing = inner + sign * 3.7
    b.quad(
      at(inner, bottom),
      at(wing, bottom, 5.6),
      at(wing, lt - 2.8, 5.6),
      at(inner, lt),
      slab,
      0.53,
      1,
    )
    b.beam(at(inner, lt), at(wing, lt - 2.8, 5.6), 0.17, lip)
  }
  for (let i = from / spacing; i < to / spacing; i++) {
    const a = rows[i],
      c = rows[i + 1]
    const edge = (f: Row, h: number) => surface(f, f.edge + 1.15, h)
    b.quad(edge(a, -1.06), edge(c, -1.06), edge(c, 0.13), edge(a, 0.13), slab, 0.67, 1)
    b.beam(edge(a, 0.1), edge(c, 0.1), 0.13, lip)
    for (const h of [0.72, 1.19]) b.beam(edge(a, h), edge(c, h), 0.066, 0x758486)
    b.beam(edge(a, 0.12), edge(a, 1.2), 0.081, 0x677377)
    b.beam(edge(a, -0.88), edge(c, -0.88), 0.075, 0x585852)
  }
  if (depth > 0) approach(b, g, pass, front, depth, through)
}

// The paving of Großer Stern takes over between these two stations.
const opening = { from: 2286, to: 2316 }

function slipRoad(b: Builder, g: Ground, f: Row, next: Row) {
  if (f.u >= opening.from && f.u < opening.to) return
  const row = (r: Row) => {
    const v = ramp(r.u),
      half = 3.73 - 1.42 * clamp((r.u - 2382) / 96, 0, 1)
    const blend = clamp(Math.min(r.u - 1962, 2562 - r.u) / 70, 0, 1)
    const y = mix(
      r.y - r.edge * fall,
      Math.max(level(g, r.u, v), level(g, r.u, v + half - 0.42), level(g, r.u, v - half + 0.42)) + 0.105,
      blend,
    )
    return (p: number, h = 0) => point(r.u, v + p * half, y + h)
  }
  const a = row(f),
    c = row(next)
  b.quad(a(-1), a(1), c(1), c(-1), 0x585a5d)
  if (f.u === 2238 || f.u === 2262) {
    const line = (t: number, p: number): Vec => {
      const start = a(p, 0.029),
        end = c(p, 0.029)
      return [mix(start[0], end[0], t), mix(start[1], end[1], t), mix(start[2], end[2], t)]
    }
    // The exit splits into a left and a right turn before Hüttenweg.
    for (const side of [-1, 1]) {
      const p = (t: number, d: number) => line(t, side * d)
      b.quad(p(0.11, 0.39), p(0.11, 0.46), p(0.69, 0.46), p(0.73, 0.39), 0xe2dfd3)
      b.quad(p(0.73, 0.39), p(0.69, 0.46), p(0.77, 0.61), p(0.84, 0.61), 0xe2dfd3)
      b.quad(p(0.68, 0.58), p(0.9, 0.58), p(0.86, 0.84), p(0.84, 0.84), 0xe2dfd3)
    }
  }
  for (const side of [-1, 1]) {
    b.quad(
      a(side * 0.91, 0.025),
      a(side * 0.954, 0.025),
      c(side * 0.954, 0.025),
      c(side * 0.91, 0.025),
      0xd9d8c8,
    )
    const foot = (p: Vec): Vec => [p[0], Math.min(p[1] - 0.23, g(p[0], p[2]) - 0.25), p[2]]
    b.quad(foot(a(side * 1.52)), foot(c(side * 1.52)), c(side), a(side), 0x6a7046, 0.6, 1)
    if (f.u > 2244 && f.u < 2376) b.beam(a(side, 0.025), c(side, 0.025), 0.092, 0xaaa79c)
  }
  if (f.u < 2460 && f.u % 18 === 0)
    b.quad(a(-0.022, 0.025), a(0.022, 0.025), c(0.022, 0.025), c(-0.022, 0.025), 0xd0cec2)
  if (f.u < 2268 || f.u > 2382) {
    b.quad(a(1.09, 0.34), c(1.09, 0.34), c(1.09, 0.71), a(1.09, 0.71), 0x999e9c, 0.63, 1)
    b.beam(a(1.09, -0.09), a(1.09, 0.74), 0.082, 0x666d6e)
  }
}

export function junction(b: Builder, rows: Row[], first: number, last: number, ground: Ground) {
  for (const pass of crossings)
    if (pass.from >= rows[first].u && pass.from < rows[last].u) underpass(b, rows, ground, pass)
  for (let i = first; i < last; i++)
    if (rows[i].u >= 1962 && rows[i].u < 2562) slipRoad(b, ground, rows[i], rows[i + 1])
}
