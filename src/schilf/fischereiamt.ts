import { Mesh, Vector3 } from 'three'
import { vehicle, type Model } from '../brueckenverkehr/vehicle'
import type { Vec } from '../riverlife/geometry'
import { fabric, type Dusk } from './fabric'
import { planes, type Ground } from './growth'
import { assemble, Kit, type Finish } from './kit'
import { angle, corner, place } from './site'

// Metres in the frame of site.ts, heights above the Havel. The roof follows the
// DOM1 surface model. The facade was measured in a photo by resection.
export const roof = {
  west: -0.25,
  east: 25.45,
  eave: 0.3,
  low: 5.65,
  ridge: -8.25,
  crown: 12.6,
  back: -16.8,
}
export const dormer = { west: 4.6, east: 19.1, front: -1.2, lip: -0.95, low: 8.45, sill: 6.87 }
const east = 25.2
const north = -16.5
const timberLine = 3.71

const clay = 0xb8614a,
  brick = 0xa95f4a,
  boards = 0x684a3c,
  frame = 0xe9e7de,
  pane = 0x2b3436,
  zinc = 0x9a9f9f,
  steel = 0x8b9294,
  concrete = 0xa09c90,
  setts = 0x8d8a83,
  green = 0x2f5b48

const slope = (roof.crown - roof.low) / (roof.eave - roof.ridge)
const pitch = (v: number) => roof.low + (roof.eave - v) * slope
const shed = (roof.crown - dormer.low) / (dormer.lip - roof.ridge)

type Opening = {
  from: number
  to: number
  low: number
  high: number
  sashes?: number
  /** Which sashes are lit at dusk, as a bit mask. */
  lit?: number
  door?: boolean
  gate?: boolean
}
/** A point on a wall: along it, up, and out of it. */
type Wall = (a: number, y: number, out?: number) => Vec

/** Wall between two heights with real openings. Reveals give the depth. */
function facade(
  core: Kit,
  at: Wall,
  from: number,
  to: number,
  low: number,
  high: number,
  openings: Opening[],
  hex: number,
  kind: Finish,
  shade: (y: number) => number = () => 1,
) {
  const panel = (a: number, b: number, y0: number, y1: number) => {
    if (b - a > 0.001 && y1 - y0 > 0.001)
      core.quad(at(a, y0), at(b, y0), at(b, y1), at(a, y1), hex, kind, shade(y0), shade(y1))
  }
  let a = from
  for (const o of openings) {
    panel(a, o.from, low, high)
    panel(o.from, o.to, low, o.low)
    panel(o.from, o.to, o.high, high)
    a = o.to
    const depth = o.gate ? 3.2 : 0.13
    // Head, sill and both reveals, seen from outside.
    core.quad(
      at(o.from, o.high, -depth),
      at(o.to, o.high, -depth),
      at(o.to, o.high),
      at(o.from, o.high),
      hex,
      'plain',
      0.3,
    )
    core.quad(
      at(o.from, o.low),
      at(o.to, o.low),
      at(o.to, o.low, -depth),
      at(o.from, o.low, -depth),
      concrete,
      'plain',
      0.85,
    )
    core.quad(
      at(o.from, o.low),
      at(o.from, o.low, -depth),
      at(o.from, o.high, -depth),
      at(o.from, o.high),
      hex,
      'plain',
      0.62,
      0.42,
    )
    core.quad(
      at(o.to, o.low, -depth),
      at(o.to, o.low),
      at(o.to, o.high),
      at(o.to, o.high, -depth),
      hex,
      'plain',
      0.62,
      0.42,
    )
    const fill = (
      l: number,
      r: number,
      y0: number,
      y1: number,
      out: number,
      c: number,
      k: Finish,
      lit = 0,
      s = 1,
    ) => core.quad(at(l, y0, out), at(r, y0, out), at(r, y1, out), at(l, y1, out), c, k, s, s, lit)
    if (o.gate) {
      fill(o.from, o.to, o.low, o.high, -depth, 0x1d1c1a, 'plain')
      continue
    }
    if (o.door) {
      fill(o.from, o.to, o.low, o.high, -depth, frame, 'boards', 0, 0.92)
      continue
    }
    // White frame with one pane per sash, set into the masonry.
    fill(o.from, o.to, o.low, o.high, -depth, frame, 'plain', 0, 0.93)
    const n = o.sashes ?? 1,
      width = (o.to - o.from) / n
    for (let i = 0; i < n; i++)
      fill(
        o.from + i * width + 0.075,
        o.from + (i + 1) * width - 0.075,
        o.low + 0.085,
        o.high - 0.075,
        -depth + 0.012,
        pane,
        'glass',
        ((o.lit ?? 0) >> i) & 1,
      )
  }
  panel(a, to, low, high)
}

const south: Wall = (a, y, out = 0) => [a, y, out]
const gable: Wall = (a, y, out = 0) => [east + out, y, -a]
const back: Wall = (a, y, out = 0) => [east - a, y, north - out]
const lake: Wall = (a, y, out = 0) => [-out, y, north + a]

function house(core: Kit, fine: Kit, base: (u: number, v: number) => number) {
  const foot = Math.min(base(0, 0), base(0, -8), base(0, -16), 0) - 0.5
  const damp = (y: number) => (y < 1 ? 0.55 : y < 2 ? 0.8 : 1)
  const window = (from: number, to: number, sashes = 1, lit = 0): Opening => ({
    from,
    to,
    low: 2.72,
    high: timberLine,
    sashes,
    lit,
  })
  // Four intervals of the south side are visible in the photo, up to 10.8 m
  // and the pale door. The three windows between and beyond are assumed.
  facade(
    core,
    south,
    0,
    east,
    foot,
    timberLine,
    [
      window(1.9, 2.98),
      window(5.17, 7.52, 2, 1),
      window(8, 9.04),
      window(9.45, 10.81),
      window(12.4, 13.6),
      { from: 15.7, to: 17.35, low: 1.7, high: 3.68, door: true },
      window(19, 20.2, 1, 1),
      window(21.7, 22.9),
    ],
    brick,
    'brick',
    damp,
  )
  facade(
    core,
    gable,
    0,
    -north,
    1.2,
    timberLine,
    [
      window(1.6, 3.4, 2, 2),
      { from: 6.2, to: 7.35, low: 1.78, high: 3.68, door: true },
      window(8.2, 10, 2),
      window(12.2, 14, 2),
    ],
    brick,
    'brick',
    damp,
  )
  facade(
    core,
    back,
    0,
    east,
    1,
    timberLine,
    [window(4, 5.2), window(9, 10.2), window(15, 16.2)],
    brick,
    'brick',
  )
  // The outline steps out by a metre above the boat entrance on the lake.
  facade(
    core,
    lake,
    0,
    -north,
    foot,
    timberLine,
    [{ from: 5.1, to: 11.3, low: -0.3, high: 3.3, gate: true }],
    brick,
    'brick',
    damp,
  )

  // Dark cladding, slightly proud of the brick and shaded by the eaves.
  const proud = 0.06
  const soffit = pitch(proud) - 0.14
  for (const [wall, length] of [
    [south, east],
    [back, east],
  ] as const) {
    core.quad(
      wall(0, timberLine, proud),
      wall(length, timberLine, proud),
      wall(length, 5.2, proud),
      wall(0, 5.2, proud),
      boards,
      'boards',
    )
    core.quad(
      wall(0, 5.2, proud),
      wall(length, 5.2, proud),
      wall(length, soffit, proud),
      wall(0, soffit, proud),
      boards,
      'boards',
      0.85,
      0.32,
    )
    core.quad(
      wall(0, timberLine),
      wall(length, timberLine),
      wall(length, timberLine, proud),
      wall(0, timberLine, proud),
      boards,
      'plain',
      0.4,
    )
  }
  const peak = -roof.ridge
  for (const [wall, openings] of [
    [
      gable,
      [
        { from: 3.9, to: 6.1, low: 6.9, high: 8.15, sashes: 2, lit: 1 },
        { from: 10.4, to: 12.6, low: 6.9, high: 8.15, sashes: 2 },
      ],
    ],
    [lake, [{ from: 7.1, to: 9.4, low: 6.9, high: 8.15, sashes: 2 }]],
  ] as [Wall, Opening[]][]) {
    const face: Wall = (a, y, out = 0) => wall(a, y, out + proud)
    const width = -north
    const verge = (a: number) => pitch(-Math.min(a, width - a) * (peak / (width / 2))) - 0.1
    facade(core, face, 0, width, timberLine, 5.6, [], boards, 'boards')
    // Upper part of the gable, split where the window band starts and ends.
    const inset = (y: number) => ((roof.eave * slope + roof.low - 0.1 - y) / -slope) * (width / 2 / peak)
    const l = Math.max(0, inset(6.9)),
      r = Math.max(0, inset(8.15))
    core.quad(face(0, 5.6), face(width, 5.6), face(width - l, 6.9), face(l, 6.9), boards, 'boards')
    facade(core, face, r, width - r, 6.9, 8.15, openings, boards, 'boards')
    core.triangle(face(l, 6.9), face(r, 6.9), face(r, 8.15), boards, 'boards')
    core.triangle(face(width - r, 6.9), face(width - l, 6.9), face(width - r, 8.15), boards, 'boards')
    core.triangle(
      face(r, 8.15),
      face(width - r, 8.15),
      face(width / 2, verge(width / 2)),
      boards,
      'boards',
      1,
      0.6,
    )
  }

  // Main roof. The raised middle part covers its own strip down to the lip.
  const { west, eave, low, ridge, crown } = roof
  const end = roof.east
  const strip = (u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, shade = 1) => {
    core.quad([u0, y0, v0], [u1, y0, v0], [u1, y1, v1], [u0, y1, v1], clay, 'tiles', shade)
    const mirror = (v: number) => 2 * ridge - v
    core.quad(
      [u1, y0, mirror(v0)],
      [u0, y0, mirror(v0)],
      [u0, y1, mirror(v1)],
      [u1, y1, mirror(v1)],
      clay,
      'tiles',
      shade,
    )
  }
  strip(west, dormer.west, eave, ridge, low, crown)
  strip(dormer.east, end, eave, ridge, low, crown)
  strip(dormer.west, dormer.east, eave, dormer.front, low, pitch(dormer.front))
  strip(dormer.west - 0.12, dormer.east + 0.12, dormer.lip, ridge, dormer.low, crown + 0.02)
  // Underside, fascia and verge boards.
  for (const side of [1, -1]) {
    const v = (n: number) => (side > 0 ? n : 2 * ridge - n)
    const quad = (a: Vec, b: Vec, c: Vec, d: Vec, hex: number, l = 1, h = l) =>
      side > 0 ? core.quad(a, b, c, d, hex, 'plain', l, h) : core.quad(b, a, d, c, hex, 'plain', l, h)
    quad(
      [west, low - 0.14, v(eave)],
      [end, low - 0.14, v(eave)],
      [end, low, v(eave)],
      [west, low, v(eave)],
      zinc,
      0.8,
    )
    quad(
      [west, soffit, v(0)],
      [end, soffit, v(0)],
      [end, low - 0.14, v(eave)],
      [west, low - 0.14, v(eave)],
      boards,
      0.35,
    )
    for (const [u, out] of [
      [west, -1],
      [end, 1],
    ]) {
      const a: Vec = [u, low - 0.16, v(eave)],
        b: Vec = [u, crown - 0.16, ridge],
        c: Vec = [u, crown + 0.03, ridge],
        d: Vec = [u, low + 0.03, v(eave)]
      if (out * side > 0) core.quad(a, b, c, d, frame, 'plain', 0.9)
      else core.quad(b, a, d, c, frame, 'plain', 0.9)
    }
    // Dormer: window band, head, lip and cheeks.
    const front = v(dormer.front)
    const wall: Wall = (a, y, out = 0) =>
      side > 0 ? [a, y, front + out] : [dormer.west + dormer.east - a, y, front - out]
    const head = 8.17
    const pair = (dormer.east - dormer.west - 0.1) / 8
    const band = Array.from({ length: 8 }, (_, i) => ({
      from: dormer.west + 0.05 + i * pair + 0.12,
      to: dormer.west + 0.05 + (i + 1) * pair - 0.12,
      low: dormer.sill + 0.02,
      high: head,
      sashes: 2,
      lit: [0, 3, 0, 0, 1, 0, 3, 0][i],
    }))
    const under = dormer.low - 0.1
    facade(
      core,
      wall,
      dormer.west,
      dormer.east,
      dormer.sill - 0.05,
      under,
      band,
      boards,
      'plain',
      (y) => (y > 8 ? 0.4 : 0.9),
    )
    quad(
      [dormer.west - 0.12, under - 0.04, v(dormer.lip)],
      [dormer.east + 0.12, under - 0.04, v(dormer.lip)],
      [dormer.east + 0.12, dormer.low, v(dormer.lip)],
      [dormer.west - 0.12, dormer.low, v(dormer.lip)],
      zinc,
      0.85,
    )
    quad(
      [dormer.west - 0.12, under, front],
      [dormer.east + 0.12, under, front],
      [dormer.east + 0.12, under - 0.04, v(dormer.lip)],
      [dormer.west - 0.12, under - 0.04, v(dormer.lip)],
      boards,
      0.3,
    )
    for (const [u, out] of [
      [dormer.west, -1],
      [dormer.east, 1],
    ]) {
      const foot: Vec = [u, pitch(dormer.front), front],
        top: Vec = [u, dormer.low + (dormer.lip - dormer.front) * shed, front],
        tip: Vec = [u, crown, ridge]
      if (out * side > 0) core.triangle(foot, tip, top, boards, 'plain', 0.75)
      else core.triangle(tip, foot, top, boards, 'plain', 0.75)
      const edge = u + out * 0.13
      const a: Vec = [edge, dormer.low - 0.14, v(dormer.lip)],
        b: Vec = [edge, crown - 0.12, ridge],
        c: Vec = [edge, crown + 0.04, ridge],
        d: Vec = [edge, dormer.low + 0.02, v(dormer.lip)]
      if (out * side > 0) core.quad(a, b, c, d, frame, 'plain', 0.9)
      else core.quad(b, a, d, c, frame, 'plain', 0.9)
    }
    // Half-round gutters and downpipes.
    fine.rod([west, low - 0.03, v(eave + 0.07)], [end, low - 0.03, v(eave + 0.07)], 0.075, zinc, 6)
    fine.rod(
      [dormer.west - 0.1, dormer.low - 0.05, v(dormer.lip + 0.06)],
      [dormer.east + 0.1, dormer.low - 0.05, v(dormer.lip + 0.06)],
      0.06,
      zinc,
      6,
    )
    fine.rod(
      [dormer.east + 0.05, dormer.low - 0.08, v(dormer.lip + 0.04)],
      [dormer.east + 0.05, pitch(-0.7) + 0.05, v(-0.7)],
      0.045,
      zinc,
    )
    for (const u of [0.35, 24.85]) fine.rod([u, low - 0.1, v(0.16)], [u, 1.6, v(0.13)], 0.05, zinc)
    fine.rod(
      [west + 0.2, pitch(-0.25) + 0.17, v(-0.25)],
      [end - 0.2, pitch(-0.25) + 0.17, v(-0.25)],
      0.022,
      0x6b4a40,
    )
  }
  // Ridge tiles.
  core.box(west, end, crown - 0.02, crown + 0.09, ridge - 0.12, ridge + 0.12, 0xa84f37)

  // Two roof lights and the air conditioner seen from the road, plus vents.
  const normal = 1 / Math.hypot(1, slope)
  for (const n of [-4.2, -1.1]) {
    const p = (u: number, d: number, lift: number): Vec => {
      const v = n - d * normal
      return [u, pitch(v) + lift, v]
    }
    fine.quad(
      p(20.05, -0.56, 0.1),
      p(21, -0.56, 0.1),
      p(21, 0.56, 0.1),
      p(20.05, 0.56, 0.1),
      frame,
      'plain',
      0.8,
    )
    fine.quad(
      p(20.13, -0.47, 0.115),
      p(20.92, -0.47, 0.115),
      p(20.92, 0.47, 0.115),
      p(20.13, 0.47, 0.115),
      pane,
      'glass',
    )
    fine.quad(
      [20.05, pitch(n + 0.56 * normal) - 0.03, n + 0.56 * normal],
      [21, pitch(n + 0.56 * normal) - 0.03, n + 0.56 * normal],
      p(21, -0.56, 0.1),
      p(20.05, -0.56, 0.1),
      zinc,
      'plain',
      0.7,
    )
  }
  const shelf = pitch(-2.3) + 0.12
  fine.box(19.62, 20.5, shelf, shelf + 0.68, -2.45, -2.12, 0xdfddd3)
  fine.quad(
    [19.7, shelf + 0.08, -2.112],
    [20.18, shelf + 0.08, -2.112],
    [20.18, shelf + 0.6, -2.112],
    [19.7, shelf + 0.6, -2.112],
    0x4b4f4f,
  )
  fine.rod([19.4, shelf - 0.03, -2.0], [20.9, shelf - 0.03, -2.0], 0.03, zinc)
  for (const [u, v, h] of [
    [8.9, -11.4, 0.95],
    [9.35, -11.9, 0.7],
    [17.4, -4.6, 0.35],
    [16.2, -11.2, 0.5],
  ]) {
    const y = dormer.low + (dormer.lip - (v < ridge ? 2 * ridge - v : v)) * shed
    fine.rod([u, y - 0.1, v], [u, y + h, v], 0.09, 0xb9b7ae, 6)
  }
  // Canopy and lamp at the assumed entrance in the east gable.
  fine.box(east + 0.06, east + 1.25, 3.78, 3.88, -7.75, -5.8, 0x6f7674)
  core.box(east + 0.07, east + 0.2, 3.5, 3.66, -5.75, -5.55, frame, 'lamp')
}

/** Bed of the setts on the finest terrain. Coarser triangles seen from further
 * away bulge at the foot of the embankment, so lift the surface by up to 15 cm. */
function bedding(ground: Ground) {
  return (u: number, v: number) => {
    const { x, z } = place(u, v)
    const soil = ground(x, z)
    let y = soil
    for (const d of [1, 2, 4]) {
      const { mid, coarse } = planes(ground, x, z, d)
      y = Math.max(y, mid, coarse)
    }
    return Math.min(y, soil + 0.15) + 0.06
  }
}

type Outline = readonly (readonly [u: number, v: number])[]
/** Aerial view 2024. The east edge stays 2–3 m off the foot of the embankment. */
export const yard: Outline = [
  [25.2, -16.5],
  [31.4, -16.5],
  [30.2, -7],
  [30.4, 1.4],
  [34, 5],
  [38.6, 7.6],
  [37.2, 12],
  [31, 8.8],
  [25.4, 7.6],
  [22.6, 6.1],
  [22.6, 0.1],
  [25.2, 0.1],
]
export function inside(shape: Outline, u: number, v: number) {
  let hit = false
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [a, b] = shape[i],
      [c, d] = shape[j]
    if (b > v !== d > v && u < ((c - a) * (v - b)) / (d - b) + a) hit = !hit
  }
  return hit
}

function paving(core: Kit, level: (u: number, v: number) => number) {
  // Rows of one metre, cut exactly at the outline.
  const crossings = (v: number) => {
    const hits: number[] = []
    for (let i = 0; i < yard.length; i++) {
      const [a, b] = yard[i],
        [c, d] = yard[(i + 1) % yard.length]
      if (b > v !== d > v) hits.push(a + ((c - a) * (v - b)) / (d - b))
    }
    return hits.sort((l, r) => l - r)
  }
  const e = 1e-4
  const rows = [
    ...new Set([...yard.map((p) => p[1]), ...Array.from({ length: 29 }, (_, i) => i - 16)]),
  ].sort((a, b) => a - b)
  for (let i = 1; i < rows.length; i++) {
    const v0 = rows[i - 1],
      v1 = rows[i]
    const far = crossings(v0 + e),
      near = crossings(v1 - e)
    for (let k = 0; k + 1 < Math.min(far.length, near.length); k += 2) {
      const n = Math.max(1, Math.round((near[k + 1] - near[k] + far[k + 1] - far[k]) / 2))
      const at = (row: number[], v: number, j: number): Vec => {
        const u = row[k] + ((row[k + 1] - row[k]) * j) / n
        return [u, level(u, v), v]
      }
      for (let j = 0; j < n; j++) {
        // Contact shade where the setts meet the walls.
        const wall = (p: Vec) => (p[2] < 0.2 && p[0] < 26 ? 0.72 : 1)
        const l = at(near, v1, j),
          r = at(near, v1, j + 1)
        core.quad(l, r, at(far, v0, j + 1), at(far, v0, j), setts, 'setts', wall(l), wall(l))
      }
    }
  }
  // Pale kerb with a buried face closes the raised edge.
  for (let i = 0; i < yard.length; i++) {
    const [a, b] = yard[i],
      [c, d] = yard[(i + 1) % yard.length]
    const n = Math.ceil(Math.hypot(c - a, d - b))
    for (let j = 0; j < n; j++) {
      const p = (t: number, dy: number): Vec => {
        const u = a + ((c - a) * t) / n,
          v = b + ((d - b) * t) / n
        return [u, level(u, v) + dy, v]
      }
      core.quad(p(j + 1, -0.5), p(j, -0.5), p(j, 0), p(j + 1, 0), concrete, 'plain', 0.6, 0.95)
    }
  }
}

// Steel railing along the edge of the pavement, then the green mesh fence.
export const railing: Outline = [
  [9, 58.2],
  [12.3, 56.4],
  [16.3, 53.7],
  [19.4, 50.9],
  [20.5, 47.6],
  [22.2, 43.4],
  [24.2, 38.4],
  [25.9, 33.4],
]
export const fence: Outline = [
  [26.5, 31.2],
  [30, 26.3],
  [33.4, 21.6],
  [36.2, 16.4],
]
function posts(line: Outline, spacing: number) {
  const list: [number, number][] = []
  for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1],
      [c, d] = line[i]
    const n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / spacing))
    for (let j = i === 1 ? 0 : 1; j <= n; j++) list.push([a + ((c - a) * j) / n, b + ((d - b) * j) / n])
  }
  return list
}

export const masts: Outline = [
  [21.65, 6.6],
  [22.2, 6.6],
  [22.8, 6.6],
]
/** Model, centre, compass bearing of the nose from -V towards +U, paint. */
export const cars: [Model, number, number, number, number][] = [
  // One car by the road as in the photo. Three in the marked bays (aerial 2024).
  ['Kompaktwagen', 22.75, 46.9, 157, 0x343a43],
  ['Kombi', 24.3, 9.9, 28, 0x7f8c96],
  ['Kompaktwagen', 27, 10.9, 28, 0xe4e4df],
  ['Kombi', 29.8, 12.1, 28, 0x39424c],
]

function fittings(fine: Kit, base: (u: number, v: number) => number) {
  const rail = posts(railing, 2)
  for (const [i, [u, v]] of rail.entries()) {
    const y = base(u, v)
    fine.rod([u, y - 0.45, v], [u, y + 1.05, v], 0.03, steel)
    // Rusty clamps at the joints.
    fine.rod([u, y + 0.97, v], [u, y + 1.06, v], 0.043, 0x8c4a3a)
    if (!i) continue
    const [a, b] = rail[i - 1],
      h = base(a, b)
    for (const up of [0.52, 1.02]) fine.rod([a, h + up, b], [u, y + up, v], 0.027, steel)
  }
  const mesh = posts(fence, 2.5)
  for (const [i, [u, v]] of mesh.entries()) {
    const y = base(u, v)
    fine.rod([u, y - 0.45, v], [u, y + 1.68, v], 0.035, green)
    if (!i) continue
    const [a, b] = mesh[i - 1],
      h = base(a, b)
    for (const up of [0.1, 0.6, 1.1, 1.6]) fine.rod([a, h + up, b], [u, y + up, v], 0.016, green)
    for (let j = 1; j < 12; j++) {
      const t = j / 12,
        x = a + (u - a) * t,
        z = b + (v - b) * t,
        g = h + (y - h) * t
      fine.rod([x, g + 0.08, z], [x, g + 1.63, z], 0.009, green, 3)
    }
  }
  for (const [u, v] of masts) {
    const y = base(u, v)
    fine.rod([u, y - 0.4, v], [u, 8.87, v], 0.055, 0xe3e4e0, 6, 0.55)
    fine.box(u - 0.05, u + 0.05, 8.86, 8.94, v - 0.05, v + 0.05, 0xd5d5cf)
  }
}

function parked(fine: Kit, base: (u: number, v: number) => number) {
  for (const [model, u, v, bearing, paint] of cars) {
    const geo = vehicle(model)
    const { position, normal, color, uv } = geo.attributes
    const t = (bearing * Math.PI) / 180
    const f = new Vector3(Math.sin(t), 0, -Math.cos(t))
    // Rest on the four contact points and pitch and roll with the slope.
    const reach = 1.36,
      track = 0.87
    const y = (a: number, b: number) => base(u + f.x * a - f.z * b, v + f.z * a + f.x * b)
    const [a, b, c, d] = [y(reach, -track), y(reach, track), y(-reach, -track), y(-reach, track)]
    const nose = new Vector3(f.x, (a + b - c - d) / (4 * reach), f.z).normalize()
    const right = new Vector3(-f.z, (b + d - a - c) / (4 * track), f.x).normalize()
    const up = right.clone().cross(nose).normalize()
    const flank = nose.clone().cross(up)
    // Never sink a wheel into a bump on the slope.
    const lift = Math.max(
      ...[a, b, c, d].map((h, i) => {
        const l = i < 2 ? reach : -reach,
          w = i % 2 ? track : -track
        return h - nose.y * l - flank.y * w
      }),
    )
    const tint = fine.colour(paint)
    const points: Vec[] = [],
      normals: Vec[] = [],
      colours: Vec[] = [],
      glass: boolean[] = []
    const turn = (x: number, h: number, z: number): Vec => [
      nose.x * x + up.x * h + flank.x * z,
      nose.y * x + up.y * h + flank.y * z,
      nose.z * x + up.z * h + flank.z * z,
    ]
    for (let i = 0; i < position.count; i++) {
      const p = turn(position.getX(i), position.getY(i), position.getZ(i))
      points.push([u + p[0], lift + p[1], v + p[2]])
      normals.push(turn(normal.getX(i), normal.getY(i), normal.getZ(i)))
      const body = uv.getX(i) === 1
      // Bodywork is stored almost white. Shade it softly towards the sills.
      const shade = 0.72 + 0.3 * Math.min(1, position.getY(i))
      colours.push(
        body
          ? [tint.r * shade, tint.g * shade, tint.b * shade]
          : [color.getX(i), color.getY(i), color.getZ(i)],
      )
      glass.push(uv.getX(i) === 2)
    }
    fine.append(points, normals, colours, glass, geo.index!.array)
    geo.dispose()
  }
}

/** Same horizon as the houses of Havelstadt, which this model replaces. */
export const horizon = { core: 1010, fine: 135 }

export function createFischereiamt(ground: Ground, dusk: Dusk) {
  const base = (u: number, v: number) => {
    const { x, z } = place(u, v)
    const y = ground(x, z)
    return Number.isFinite(y) ? y : 0
  }
  const core = new Kit(),
    fine = new Kit()
  house(core, fine, base)
  const level = bedding((x, z) => {
    const y = ground(x, z)
    return Number.isFinite(y) ? y : 0
  })
  paving(core, level)
  const surface = (u: number, v: number) => (inside(yard, u, v) ? level(u, v) : base(u, v))
  // Path along the basin and the short landing stage at the lake corner.
  const kerb = (u: number, v: number) => Math.max(Math.min(1 + 0.042 * u, 1.76), base(u, v) + 0.04)
  for (let u = 0; u < 22; u += 2) {
    const end = Math.min(u + 2, 22.6)
    const at = (a: number, v: number): Vec => [a, kerb(a, v), v]
    core.quad(at(u, 1.2), at(end, 1.2), at(end, 0), at(u, 0), concrete, 'plain', 0.95, 0.62)
    core.quad([u, -1.1, 1.2], [end, -1.1, 1.2], at(end, 1.2), at(u, 1.2), concrete, 'plain', 0.35, 0.8)
  }
  core.quad([0, -1.1, 0], [0, -1.1, 1.2], [0, 1, 1.2], [0, 1, 0], concrete, 'plain', 0.35, 0.8)
  fine.box(-3.7, 0, 0.62, 0.74, -0.75, 0.15, 0x7a7265, 'boards')
  for (const u of [-3.5, -1.8])
    for (const v of [-0.65, 0.05]) fine.rod([u, -1.4, v], [u, 1.05, v], 0.075, 0x4c443b, 6)
  // Yellow guide beam of the boat lift on the far side of the basin.
  fine.box(12.2, 15.4, 1.56, 1.74, 5.7, 5.95, 0xc7a83c)
  fittings(fine, surface)
  parked(fine, surface)

  const { geo, coarse } = assemble(core, fine)
  geo.rotateY(-angle)
  geo.translate(corner.x, 0, corner.z)
  geo.computeBoundingSphere()
  const material = fabric(dusk)
  const mesh = new Mesh(geo, material)
  mesh.name = 'Fischereiamt'
  mesh.matrixAutoUpdate = false
  mesh.receiveShadow = true
  const centre = place(12.6, -8.3)
  const total = geo.index!.count
  return {
    mesh,
    coarse,
    update(x: number, z: number) {
      const d = Math.hypot(x - centre.x, z - centre.z) - 15
      mesh.visible = d < horizon.core
      // The shadow camera covers 28 m around the rider.
      mesh.castShadow = d < 45
      geo.setDrawRange(0, d < horizon.fine ? total : coarse)
    },
    dispose() {
      geo.dispose()
      material.dispose()
    },
  }
}
