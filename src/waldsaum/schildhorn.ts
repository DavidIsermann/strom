import type { Builder, P } from '../kaiserswerth/fabric'
import { post } from '../landwege/surfaces'
import { Path, clamp, mix, offset } from '../world/path'
import { mouth, posts, signs, walks } from './schildhornSurvey'
import type { Tracks } from './tracks'
import type { Ground, Point } from './types'

/** Straße am Schildhorn. Its own way in `sites.ts` keeps the line for the
 * walkers and the planting, the surveyed mouth is drawn here instead. */
export const way = 22936905
/** One tile for the whole junction, so it shares the two existing draws. */
export const station = 13566

const zinc = 0x9ba5a2,
  steel = 0x6f7775,
  white = 0xe9e7dc,
  red = 0xa8282a,
  blue = 0x24539a,
  black = 0x24272a
const granite = 3 * 0x1000000 + 0xb3afa5
const oak = [0x918c7f, 0x868174, 0x9b9587].map(post)

// Lines parallel to the road across the asphalt joint, the gutter and the
// verge, up to the first surveyed row: offset, first and last course metre.
const lips = [
  [-5.84, 13554.7, 13587.3],
  [-5.98, 13555, 13586.6],
  [-6.3, 13555.6, 13585],
  [-6.66, 13556.2, 13583],
  [-6.96, 13556.6, 13578.6],
  [-7.26, 13556.9, 13576],
] as const
const edge = -5.8,
  seam = lips.length + 23
const smooth = (n: number) => {
  const t = clamp(n, 0, 1)
  return t * t * (3 - 2 * t)
}

/** Height of the paving. A centimetre above the gutter and verge of the road,
 * on the terrain from 2.4 m beyond the asphalt. */
export function levels(course: Path, ground: Ground) {
  const from = station - 130
  const line = Array.from({ length: 261 }, (_, i) => course.at(from + i))
  return (x: number, z: number) => {
    // Bridge the bumps of the metre grid between two rows of the paving.
    const here = ground(x, z)
    const high = Math.max(ground(x + 0.7, z), ground(x - 0.7, z), ground(x, z + 0.7), ground(x, z - 0.7))
    const soil = here + 0.055 + clamp((high - here) * 0.2, 0, 0.03)
    let best = Infinity,
      k = 0
    for (const [i, p] of line.entries()) {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2
      if (d < best) [best, k] = [d, i]
    }
    let p = line[k]
    const along = (x - p.x) * p.dx + (z - p.z) * p.dz
    p = course.at(p.distance + along)
    const depth = edge - ((z - p.z) * p.dx - (x - p.x) * p.dz)
    if (depth > 2.45 || depth < -1) return soil
    const joint =
      depth < 0.18
        ? 0.008 + 0.09 * Math.max(0, depth)
        : mix(0.0242, -0.03, clamp((depth - 0.18) / 0.65, 0, 1))
    return mix(p.y + joint, soil, smooth((depth - 0.83) / 1.6))
  }
}

type Row = { x: number; z: number }[]

/** Matching rows from the southern to the northern kerb. Beyond the verge the
 * bow of the road fades out towards the throat. */
export function pavement(course: Path): Row[] {
  const n = 18
  const rows: Row[] = lips.map(([r, a, b]) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const { x, z } = offset(course.at(mix(a, b, i / n)), r)
      return { x, z }
    }),
  )
  const start = mouth[0]
  const bow = Array.from({ length: n + 1 }, (_, i) => {
    const p = offset(course.at(mix(13557.25, 13575.2, i / n)), -7.6)
    return [p.x - mix(start[0], start[2], i / n), p.z - mix(start[1], start[3], i / n)]
  })
  for (const [k, [sx, sz, nx, nz]] of mouth.entries()) {
    const w = 1 - smooth(k / 10)
    rows.push(bow.map(([x, z], i) => ({ x: mix(sx, nx, i / n) + x * w, z: mix(sz, nz, i / n) + z * w })))
  }
  return rows
}

const dropped: Row = [
  { x: -3407.4, z: -556.8 },
  { x: -3411, z: -568.6 },
]
/** Low granite along both banks, flush at the road and where people cross. */
function upstand(x: number, z: number, row: number) {
  let h = 0.085 * smooth((row - 3) / 5)
  for (const p of dropped)
    h = Math.min(h, 0.012 + 0.075 * smooth((Math.hypot(p.x - x, p.z - z) - 1) / 1.1))
  return h
}

function kerb(b: Builder, rows: Row[], level: Ground, ground: Ground, north: boolean) {
  const line = rows.slice(2).map((row) => row[north ? row.length - 1 : 0])
  const width = 0.17
  const at = line.map((p, i) => {
    const a = line[Math.max(0, i - 1)],
      c = line[Math.min(line.length - 1, i + 1)]
    const d = Math.hypot(c.x - a.x, c.z - a.z) * (north ? -1 : 1)
    const nx = (c.z - a.z) / d,
      nz = -(c.x - a.x) / d
    const y = level(p.x, p.z)
    const h = upstand(p.x, p.z, i + 2)
    const point = (out: number, height: number): P => [p.x + nx * out, height, p.z + nz * out]
    return {
      toe: point(0, y - 0.09),
      face: point(0.006, y + h - 0.014),
      lip: point(0.022, y + h),
      crown: point(width, y + h),
      foot: point(width, Math.min(y, ground(p.x + nx * width, p.z + nz * width)) - 0.1),
    }
  })
  for (let i = 1; i < at.length; i++) {
    const a = at[i - 1],
      c = at[i]
    const tone = granite - [0, 0x0a0a0a, 0x131312, 0x060707][(i * 7) % 4]
    b.face(tone, a.toe, c.toe, c.face, a.face)
    b.face(tone, a.lip, c.lip, c.crown, a.crown)
    b.face(tone, a.face, c.face, c.lip, a.lip)
    b.detail(1, () => {
      b.face(tone, a.crown, c.crown, c.foot, a.foot)
      // Dark joint between two stones, a hair above their faces.
      const rise = (p: P, d = 0.0025): P => [p[0], p[1] + d, p[2]]
      const t = 0.012 / Math.hypot(c.lip[0] - a.lip[0], c.lip[2] - a.lip[2])
      const next = (p: P, q: P): P => [mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t)]
      b.face(
        0x5a564c,
        rise(a.lip),
        rise(next(a.lip, c.lip)),
        rise(next(a.crown, c.crown)),
        rise(a.crown),
      )
    })
  }
}

// Wide broken line (StVO 340, 50 cm on, 25 cm off) along the edge of the main
// road. It lies on one strip of the mouth, so the paint follows the same cells.
function giveWay(b: Builder, rows: Row[], level: Ground) {
  const [near, far] = [rows[4], rows[5]]
  const strip = new Path(
    near.map((p, i) => ({ x: (p.x + far[i].x) / 2, y: 0, z: (p.z + far[i].z) / 2 })),
    false,
  )
  const cells = near.length - 1
  const height = near.map((p, i) => [level(p.x, p.z), level(far[i].x, far[i].z)])
  const at = (metres: number, v: number): P => {
    const k = strip.distances.findIndex((d) => d >= metres)
    const i = clamp(k - 1, 0, cells - 1)
    const u = (metres - strip.distances[i]) / (strip.distances[i + 1] - strip.distances[i])
    const across = (key: 'x' | 'z') =>
      mix(mix(near[i][key], near[i + 1][key], u), mix(far[i][key], far[i + 1][key], u), v)
    const y = mix(mix(height[i][0], height[i + 1][0], u), mix(height[i][1], height[i + 1][1], u), v)
    return [across('x'), y + 0.007, across('z')]
  }
  for (let s = 0.6; s < strip.length - 1; s += 0.75)
    b.face(0xc9c6b8, at(s, 0.08), at(s + 0.5, 0.08), at(s + 0.5, 0.92), at(s, 0.92))
}

function disc(b: Builder, y: number, z: number, r: number, paint: number, n = 20) {
  const rim = (i: number): P => [
    r * Math.cos((2 * Math.PI * i) / n),
    y + r * Math.sin((2 * Math.PI * i) / n),
    z,
  ]
  for (let i = 0; i < n; i++) b.face(paint, [0, y, z], rim(i), rim(i + 1))
}

// Local +Z faces the reader. Riders pass most of these from behind, so the
// folded rim, both clamps and the bare aluminium carry the model.
function mast(b: Builder, top: number, panels: [y: number, reach: number][]) {
  b.round(0, 0, -0.45, top, 0.03, 0.03, zinc, 8)
  b.detail(1, () => {
    b.round(0, 0, top, top + 0.02, 0.034, 0.026, steel, 8)
    for (const [y, reach] of panels)
      for (const k of [-0.36, 0.36]) {
        b.box(0, y + k * reach - 0.013, 0.034, reach * 1.1, 0.026, 0.02, steel)
        b.round(0, 0, y + k * reach - 0.016, y + k * reach + 0.016, 0.039, 0.039, steel, 8)
      }
  })
}

function noStopping(b: Builder, y: number) {
  disc(b, y, 0.047, 0.21, zinc)
  disc(b, y, 0.052, 0.21, red)
  disc(b, y, 0.055, 0.166, blue)
  const r = 0.128,
    w = 0.022
  for (const k of [-1, 1])
    b.face(
      red,
      [-r - w, y - k * (r - w), 0.058],
      [-r + w, y - k * (r + w), 0.058],
      [r + w, y + k * (r - w), 0.058],
      [r - w, y + k * (r + w), 0.058],
    )
}

function plate(b: Builder, y: number, w: number, h: number, lines: number) {
  b.box(0, y, 0.049, w, h, 0.006, zinc)
  b.panel(0, y + 0.006, 0.0535, w - 0.012, h - 0.012, white)
  b.detail(2, () => {
    for (let i = 0; i < lines; i++)
      b.panel(0, y + ((i + 0.6) * h) / (lines + 0.4), 0.055, w * (i ? 0.52 : 0.66), 0.035, black)
  })
}

function sign(b: Builder, code: string) {
  if (code.startsWith('283')) {
    mast(b, 2.36, [[2.12, 0.21]])
    noStopping(b, 2.12)
    if (code.includes('SZ')) plate(b, 1.66, 0.42, 0.2, 1)
  } else if (code.startsWith('301')) {
    // Priority at the next junction, for traffic towards Wannsee.
    mast(b, 3.02, [
      [2.62, 0.3],
      [2.02, 0.21],
    ])
    const tri = (r: number, z: number, paint: number) =>
      b.face(paint, [-r * 0.866, 2.6 - r / 2, z], [r * 0.866, 2.6 - r / 2, z], [0, 2.6 + r, z])
    tri(0.42, 0.047, zinc)
    tri(0.42, 0.052, red)
    tri(0.31, 0.055, white)
    b.panel(0, 2.47, 0.058, 0.055, 0.2, black)
    b.face(black, [-0.066, 2.66, 0.058], [0.066, 2.66, 0.058], [0, 2.79, 0.058])
    b.panel(0, 2.535, 0.059, 0.2, 0.027, black)
    noStopping(b, 2.02)
  } else {
    // The road is closed to motor traffic at night, bicycles excepted.
    mast(b, 3.05, [
      [2.72, 0.29],
      [1.93, 0.3],
    ])
    disc(b, 2.72, 0.047, 0.3, zinc)
    disc(b, 2.72, 0.052, 0.3, red)
    b.panel(0, 2.665, 0.056, 0.46, 0.11, white)
    plate(b, 2.13, 0.6, 0.24, 2)
    plate(b, 1.87, 0.6, 0.24, 1)
    plate(b, 1.61, 0.6, 0.24, 1)
  }
}

export function junction(b: Builder, tracks: Tracks, course: Path, ground: Ground) {
  const level = levels(course, ground)
  const rows = pavement(course)
  for (const [bed, width, ...axis] of walks) tracks.ribbon(axis, level, width, bed)
  tracks.sheet(rows.slice(0, seam + 1), level, 'tar', 0)
  tracks.sheet(rows.slice(seam), level, 'sett', 9)
  // Contact shadows follow the paths, which stay visible further away.
  for (const [x, z] of posts) tracks.patch(ground, x, z, 0, 0.5, 0.5)
  for (const [, , x, z] of signs) tracks.patch(ground, x, z, 0, 0.42, 0.42)

  b.at(0, 0, 0, 0, () => {
    kerb(b, rows, level, ground, false)
    kerb(b, rows, level, ground, true)
    giveWay(b, rows, level)
  })
  posts.forEach(([x, z], i) => {
    const top = 0.84 + 0.035 * Math.sin(i * 2.4)
    b.at(x, ground(x, z), z, i * 1.7, () => {
      b.round(0, 0, -0.22, top, 0.079, 0.074, oak[i % 3], 7)
      b.detail(1, () => b.round(0, 0, top, top + 0.012, 0.074, 0.058, 0xa9a596, 7))
    })
  })
  for (const [code, s, x, z] of signs) {
    const { dx, dz } = course.at(s)
    // Left of the rider the boards face oncoming traffic.
    const side = code.startsWith('283') ? -1 : 1
    b.at(x, ground(x, z), z, Math.atan2(-side * dx, side * dz), () => sign(b, code))
  }
}

/** Discs over the paving and the walks, for trees and grass. Posts and signs
 * stand between the existing trunks and keep the grass at their feet. */
export function reserve(add: (x: number, z: number, radius: number) => void) {
  for (let k = 0; k < mouth.length; k += k < 9 ? 3 : 1) {
    const [sx, sz, nx, nz] = mouth[k]
    const w = Math.hypot(nx - sx, nz - sz)
    const r = Math.min(1.3, w / 2)
    const n = Math.max(1, Math.ceil((w - 2 * r) / 2.1))
    for (let i = 0; i <= n; i++) {
      const t = mix(r, w - r, i / n) / w
      add(mix(sx, nx, t), mix(sz, nz, t), r)
    }
  }
  for (const [, width, ...axis] of walks) spread(axis, 1.15, (x, z) => add(x, z, width * 0.33))
}

function spread(axis: Point[], step: number, visit: (x: number, z: number) => void) {
  const line = new Path(
    axis.map(([x, z]) => ({ x, y: 0, z })),
    false,
  )
  for (const { x, z } of line.sections(step)) visit(x, z)
}
