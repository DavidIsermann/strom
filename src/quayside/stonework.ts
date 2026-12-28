import type { Builder, Vec } from '../riverlife/geometry'
import type { Surface } from '../world/geometry'
import type { XYZ } from '../world/path'
import type { Survey } from './profile'

/** Metres along a wall, metres out from its face, height above the quay. */
export type Track = (along: number, out: number, height: number) => XYZ
/** Heights at the two ends, or one level for both. */
type Level = number | [number, number]
const ends = (h: Level) => (typeof h === 'number' ? [h, h] : h)

/** Dark basalt and pale granite share the textures of the flood wall. */
export const basalt = 0.47,
  granite = 1.12
export const iron = 0x262c2d

/** A squared stone course. Courses run level, the foot is slightly darker. */
export function block(
  target: Surface,
  track: Track,
  [u, v]: [number, number],
  [back, front]: [number, number],
  low: Level,
  high: Level,
  tint: number,
) {
  const [l, m] = ends(low),
    [h, k] = ends(high)
  const length = v - u,
    rise = (h + k - l - m) / 2,
    depth = front - back
  for (const out of [back, front])
    target.quad(
      track(u, out, l),
      track(v, out, m),
      track(v, out, k),
      track(u, out, h),
      u,
      l,
      length,
      rise,
      tint * 0.86,
      tint,
    )
  target.quad(
    track(u, back, h),
    track(v, back, k),
    track(v, front, k),
    track(u, front, h),
    u,
    back,
    length,
    depth,
    tint * 1.12,
  )
  target.quad(
    track(u, back, l),
    track(v, back, m),
    track(v, front, m),
    track(u, front, l),
    u,
    back,
    length,
    depth,
    tint * 0.55,
  )
  for (const [at, foot, head] of [
    [u, l, h],
    [v, m, k],
  ])
    target.quad(
      track(at, back, foot),
      track(at, front, foot),
      track(at, front, head),
      track(at, back, head),
      back,
      foot,
      depth,
      head - foot,
      tint * 0.8,
      tint * 0.94,
    )
}

export type Opening = { from: number; to: number; sill: number; spring: number; rise: number }
export const reveal = 0.34
export function head({ from, to, spring, rise }: Opening, u: number) {
  const t = (2 * u - from - to) / (to - from)
  return spring + rise * Math.sqrt(Math.max(0, 1 - t * t))
}
export function cuts({ from, to, rise }: Opening) {
  const n = rise ? 10 : 1
  // Even angles keep the steep haunches of the arch round.
  return Array.from({ length: n + 1 }, (_, i) =>
    rise
      ? (from + to) / 2 - ((to - from) / 2) * Math.cos((i * Math.PI) / n)
      : from + ((to - from) * i) / n,
  )
}

/** Wall face with real recessed openings, including jambs, sill and soffit. */
export function facade(
  target: Surface,
  track: Track,
  from: number,
  to: number,
  top: number,
  openings: Opening[],
  tint = basalt,
) {
  const face = (u: number, v: number, l: Level, h: Level) => {
    const [a, b] = ends(l),
      [c, d] = ends(h)
    target.quad(
      track(u, 0, a),
      track(v, 0, b),
      track(v, 0, d),
      track(u, 0, c),
      u,
      (a + b) / 2,
      v - u,
      (c + d - a - b) / 2,
      a < 0.1 ? tint * 0.8 : tint,
      tint,
    )
  }
  let at = from
  for (const gap of openings) {
    if (gap.from > at) face(at, gap.from, -0.05, top)
    at = gap.to
    const line = cuts(gap)
    face(gap.from, gap.to, -0.05, gap.sill)
    const inner = (u: number, v: number, l: number, h: number, shade: number) =>
      target.quad(
        track(u, 0, l),
        track(v, 0, h),
        track(v, -reveal, h),
        track(u, -reveal, l),
        0,
        0,
        Math.hypot(v - u, h - l),
        reveal,
        tint * shade,
      )
    inner(gap.from, gap.to, gap.sill, gap.sill, 1.2)
    inner(gap.from, gap.from, gap.sill, head(gap, gap.from), 0.62)
    inner(gap.to, gap.to, gap.sill, head(gap, gap.to), 0.62)
    for (let i = 1; i < line.length; i++) {
      const u = line[i - 1],
        v = line[i]
      face(u, v, [head(gap, u), head(gap, v)], top)
      inner(u, v, head(gap, u), head(gap, v), 0.5)
    }
    if (!gap.rise) continue
    // Wedge stones, four centimetres proud of the face.
    const c = (gap.from + gap.to) / 2,
      ring = 1 + 0.36 / gap.rise
    const wedge = (u: number, r: number, out: number) =>
      track(c + (u - c) * r, out, gap.spring + (head(gap, u) - gap.spring) * r)
    for (let i = 1; i < line.length; i++) {
      const u = line[i - 1],
        v = line[i],
        shade = tint * (i % 2 ? 1.16 : 0.98)
      target.quad(
        wedge(u, 1, 0.04),
        wedge(v, 1, 0.04),
        wedge(v, ring, 0.04),
        wedge(u, ring, 0.04),
        i * 0.67 + 0.05,
        0.03,
        0.24,
        0.27,
        shade,
      )
      target.quad(
        wedge(u, ring, 0.04),
        wedge(v, ring, 0.04),
        wedge(v, ring, 0),
        wedge(u, ring, 0),
        0,
        0,
        0.3,
        0.04,
        shade * 1.1,
      )
    }
  }
  if (to > at) face(at, to, -0.05, top)
}

/** Upper edge of every tread from the promenade down. The last riser meets
 * the quay. A wide landing splits the climb after `upper` risers. */
export function steps(rise: number, count: number, upper: number, going: number, landing: number) {
  const treads: { from: number; to: number; height: number }[] = []
  let at = 0
  for (let k = 1; k < count; k++) {
    const to = at + (k === upper ? landing : going)
    treads.push({ from: at, to, height: (rise * (count - k)) / count })
    at = to
  }
  return treads
}

/** `track` runs downhill from the top riser, `width` across the flight. */
export function flight(
  target: Surface,
  track: Track,
  treads: ReturnType<typeof steps>,
  rise: number,
  width: (at: number) => [number, number],
  cheek: number[] = [],
) {
  let above = rise
  for (const { from, to, height } of [...treads, { from: treads.at(-1)!.to, to: 0, height: 0 }]) {
    const [l, r] = width(from),
      [m, n] = width(to || from)
    const edge = height + (above - height) * 0.84
    // Soot in the corner of each riser, a pale worn nose above it.
    for (const [low, high, tint] of [
      [height, edge, 0.5],
      [edge, above, 1.02],
    ])
      target.quad(
        track(from, l, low),
        track(from, r, low),
        track(from, r, high),
        track(from, l, high),
        l,
        low,
        r - l,
        high - low,
        tint,
      )
    if (height)
      target.quad(
        track(from, l, height),
        track(from, r, height),
        track(to, n, height),
        track(to, m, height),
        l,
        from,
        r - l,
        to - from,
        0.76,
        0.92,
      )
    // Masonry under each tread. Level courses instead of a sheared stringer.
    for (const out of height ? cheek : [])
      target.quad(
        track(from, out, -0.05),
        track(to, out, -0.05),
        track(to, out, height),
        track(from, out, height),
        from,
        0,
        to - from,
        height,
        basalt * 0.8,
        basalt,
      )
    above = height
  }
}

/** The flood wall beside an opening, interpolated from the two neighbouring bays. */
export function floodWall(
  { frame, wall, top }: Survey,
  from: number,
  to: number,
  stone: Surface,
  cap: Surface,
) {
  floodSection(from, to, top(from), top(to), (s, d, y) => frame(s, wall(s) - d, top(s) + y), stone, cap)
}

/** The same level courses, coping and drip edge continue on either side of the stairs. */
export function floodSection(
  from: number,
  to: number,
  topA: number,
  topB: number,
  at: Track,
  stone: Surface,
  cap: Surface,
  tiled = false,
) {
  const strip = (target: Surface, near: number, far: number, h: number, k: number, tint = 1) => {
    const a = at(from, near, h),
      b = at(from, far, k),
      c = at(to, far, k),
      d = at(to, near, h)
    if (target === stone) return stone.vertical(a, b, c, d, from, to, tint)
    target.quad(a, b, c, d, near, from, Math.hypot(far - near, h - k), to - from, tint)
  }
  if (!tiled)
    stone.vertical(
      at(from, 0, -topA - 0.35),
      at(from, 0, 0),
      at(to, 0, 0),
      at(to, 0, -topB - 0.35),
      from,
      to,
      0.8,
    )
  strip(stone, 0, 0.03, 0, 0.83)
  strip(cap, -0.08, 0.56, 0.87, 0.87, 1.14)
  strip(cap, -0.08, -0.08, 0.74, 0.87)
  strip(stone, 0.5, 0.5, 0.86, 0)
  strip(cap, -0.085, 0.52, -0.065, -0.07)
  strip(cap, -0.085, -0.085, -0.07, -0.24)
}

/** Forged infill between two rails. `at` maps the unit square to the panel. */
export function grille(b: Builder, at: (t: number, k: number) => Vec) {
  const bar = (p: Vec, q: Vec, r = 0.013) => b.beam(p, q, r, iron)
  if (b.detail < 2) {
    bar(at(0, 0), at(1, 1), 0.02)
    bar(at(0, 1), at(1, 0), 0.02)
    return
  }
  const ring = (i: number) => {
    const a = (i * Math.PI) / 5
    return at(0.5 + 0.34 * Math.sin(a), 0.53 + 0.38 * Math.cos(a))
  }
  for (let i = 0; i < 10; i++) bar(ring(i), ring(i + 1))
  // Three stems fan out from the foot and curl over near the ring.
  for (const side of [-1, 0, 1]) {
    const stem = (t: number) => at(0.5 + side * (0.05 + 0.27 * t * t), 0.02 + 0.84 * t)
    for (let i = 0; i < 3; i++) bar(stem(i / 3), stem((i + 1) / 3))
  }
  for (const side of [-1, 1]) {
    bar(at(0.5 + side * 0.34, 0.53), at(0.5 + side * 0.49, 0.8))
    bar(at(0.5 + side * 0.34, 0.53), at(0.5 + side * 0.49, 0.24))
  }
}
