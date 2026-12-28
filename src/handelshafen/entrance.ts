import type { Circuit } from '../world/course'
import { clamp, mix, offset } from '../world/path'
import { along, coat, unit, type Coat, type Filigree, type Shape } from './shape'
import { east, entrance, stations, west, type Ground, type Station, type Vec } from './survey'

const paint = {
  tube: 0x676b6c,
  girder: 0x585d60,
  inner: 0x3f4345,
  white: 0xe9ebe6,
  concrete: 0xaaa497,
  pillar: 0x9b9182,
  deck: 0x9a8f84,
  soffit: 0x4d4641,
  screed: 0x98958e,
  cap: 0x34383a,
}

const { axis, centre, half, deck, crown, foot, footT } = entrance
const at = (s: number, t: number, y: number) => axis.at(s, centre + t, y)
/** Axis of a tube at s, on the side `k`. */
const spine = (s: number, k: number): Vec => {
  const end = s < crown.s ? foot[0] : foot[1]
  const f = (s - end) / (crown.s - end)
  return at(s, k * (footT + (crown.t - footT) * f), entrance.footY + (crown.y - entrance.footY) * f)
}

function handrail(shape: Shape, lace: Filigree, points: readonly Vec[], height: number) {
  points.slice(1).forEach((b, i) => {
    const a = points[i]
    const lift = (p: Vec): Vec => [p[0], p[1] + height - 0.03, p[2]]
    shape.beam(lift(a), lift(b), 0.085, 0.06, coat.white, paint.white, false)
    lace.panel(a, b, height - 0.04, i === 0)
  })
}

function superstructure(shape: Shape, lace: Filigree) {
  const n = 17
  const [from, to] = [1.4, 101.6]
  const s = Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n)
  const ring = (a: number, points: number[][]) => points.map(([t, h]) => at(a, t, deck(a) + h))
  for (let i = 0; i < n; i++) {
    const [a, b] = [s[i], s[i + 1]]
    const pass = (points: number[][], coats: (Coat | null)[], colors: number[]) =>
      shape.sweep(ring(a, points), ring(b, points), coats, colors, { start: a })
    // Planks on the walk, dark timber below them.
    pass(
      [
        [-half, 0],
        [half, 0],
        [half, -0.16],
        [-half, -0.16],
      ],
      [coat.planks, null, coat.planks, null],
      [paint.deck, 0, paint.soffit, 0],
    )
    for (const k of [-1, 1]) {
      // White edge above the girder. Plates of the open steel section stay visible from below.
      pass(
        [
          [k * half, 0.06],
          [k * (half + 0.15), 0.06],
          [k * (half + 0.15), -0.24],
          [k * half, -0.24],
        ],
        [coat.white, coat.white, coat.steel, coat.steel],
        [paint.white, paint.white, paint.girder, paint.inner],
      )
      pass(
        [
          [k * (half + 0.06), -0.24],
          [k * (half + 0.06), -1.12],
          [k * (half - 0.02), -1.12],
          [k * (half - 0.02), -0.24],
        ],
        [coat.steel, null, coat.steel, null],
        [paint.girder, 0, paint.inner, 0],
      )
      pass(
        [
          [k * (half + 0.11), -1.12],
          [k * (half + 0.11), -1.17],
          [k * (half - 0.32), -1.17],
          [k * (half - 0.32), -1.12],
        ],
        [coat.steel, coat.steel, coat.steel, coat.steel],
        [paint.girder, paint.inner, paint.girder, paint.girder],
      )
    }
  }
  // Cross beams with a flat diagonal in every bay.
  const bays = 33
  const bay = (to - from) / bays
  for (let i = 0; i <= bays; i++) {
    const a = from + bay * i
    const y = deck(a)
    shape.beam(at(a, -half, y - 0.42), at(a, half, y - 0.42), 0.12, 0.5, coat.steel, paint.inner, false)
    if (i === bays) break
    const [k, b] = [i % 2 ? 1 : -1, a + bay]
    const low = (q: number, t: number) => at(q, t, deck(q) - 0.66)
    const inside = at(a + bay / 2, 0, y)
    shape.face(
      [low(a, -k * half), low(a + 0.14, -k * half), low(b, k * half), low(b - 0.14, k * half)],
      inside,
      coat.steel,
      paint.inner,
    )
  }
  for (const k of [-1, 1])
    handrail(
      shape,
      lace,
      s.map((a) => at(a, k * half, deck(a))),
      1.3,
    )
}

function frame(shape: Shape, lace: Filigree) {
  const { tube, ties, cables, cableT } = entrance
  for (const k of [-1, 1]) {
    // The eastern tube runs past the crown, the western one ends on it.
    const [low, top, far] = [spine(foot[0], k), spine(crown.s, k), spine(foot[1], k)]
    shape.tube(low, along(low, top, 1.012), tube, 18, coat.steel, paint.tube)
    shape.tube(far, top, tube, 18, coat.steel, paint.tube)
    for (const s of foot) {
      // Round steel shoe on the corbel of the pier.
      const [x, , z] = spine(s, k)
      shape.tube([x, 14.55, z], [x, 15.52, z], 1.02, 16, coat.steel, paint.girder)
    }
    for (const s of cables) {
      const y = deck(s) - 0.7
      const anchor = at(s, k * cableT, y)
      shape.tube(
        at(s, k * (half + 0.03), y),
        at(s, k * (cableT + 0.17), y),
        0.27,
        10,
        coat.steel,
        paint.girder,
      )
      const head = at(crown.s + (s < crown.s ? -0.25 : 0.25), k * 0.2, crown.y - 0.95)
      const f = 5 / Math.hypot(head[0] - anchor[0], head[1] - anchor[1], head[2] - anchor[2])
      const sleeve = along(anchor, head, f)
      shape.tube(anchor, sleeve, 0.1, 8, coat.white, paint.white)
      shape.tube(sleeve, along(anchor, head, f * 1.05), 0.075, 6, coat.steel, paint.cap)
      // Short stay between the sleeve and the top of the railing.
      const g = (deck(s) + 1.24 - anchor[1]) / (head[1] - anchor[1])
      const grip = along(anchor, head, g)
      const q = s + (crown.s - s) * g
      shape.beam(grip, at(q, k * half, deck(q) + 1.24), 0.05, 0.05, coat.white, paint.white, false)
      lace.cable(along(anchor, head, f), head, 0.032)
    }
  }
  for (const s of ties) shape.tube(spine(s, -1), spine(s, 1), 0.36, 12, coat.steel, paint.tube, false)
  // Crown: a plate between the tubes and the block that gathers the cables.
  shape.beam(
    at(crown.s, -crown.t, crown.y),
    at(crown.s, crown.t, crown.y),
    0.9,
    0.5,
    coat.steel,
    paint.tube,
    false,
  )
  shape.beam(
    at(crown.s, 0, crown.y - 0.2),
    at(crown.s, 0, crown.y - 1.15),
    0.62,
    0.46,
    coat.steel,
    paint.girder,
  )
}

function platform(
  shape: Shape,
  lace: Filigree,
  outline: readonly (readonly [number, number])[],
  gate: number,
) {
  const point = (i: number, h: number): Vec => axis.at(outline[i][0], outline[i][1], 15.82 + h)
  const ids = outline.map((_, i) => i)
  const inside = point(0, 0)
  const m = ids.reduce(
    (sum, i) => {
      const p = point(i, -0.5)
      return [sum[0] + p[0] / ids.length, p[1], sum[2] + p[2] / ids.length] as Vec
    },
    [0, 0, 0] as Vec,
  )
  const ring = (h: number) => ids.map((i) => point(i, h))
  shape.face(ring(-0.01), [m[0], m[1] - 1, m[2]], coat.planks, paint.deck)
  shape.face(ring(-0.74), [m[0], inside[1] + 1, m[2]], coat.steel, paint.inner)
  for (let i = 1; i < ids.length; i++) {
    const [a, b] = [i - 1, i]
    shape.face(
      [point(a, 0.06), point(b, 0.06), point(b, -0.24), point(a, -0.24)],
      m,
      coat.white,
      paint.white,
    )
    shape.face(
      [point(a, -0.24), point(b, -0.24), point(b, -0.74), point(a, -0.74)],
      m,
      coat.steel,
      paint.girder,
    )
    if (i === gate) {
      // Two old bollards of stone stand where the ramp arrives.
      for (const k of [a, b]) {
        const [x, y, z] = point(k, 0)
        shape.block([x, y - 0.7, z], 2.22, 0.42, 0.42, [axis.dx, axis.dz], coat.concrete, paint.pillar)
        shape.block([x, y + 1.52, z], 0.1, 0.36, 0.36, [axis.dx, axis.dz], coat.steel, paint.cap)
      }
    } else handrail(shape, lace, [point(a, 0), point(b, 0)], 1.32)
  }
}

function mainPiers(shape: Shape, ground: Ground) {
  for (const s of foot) {
    const c = at(s, 0, 0)
    const floor = ground(c[0], c[2]) - 0.8
    const side = [-axis.dz, axis.dx] as const
    shape.block([c[0], floor, c[2]], 13.4 - floor, 2.9, 1.7, side, coat.concrete, paint.concrete)
    // Cross-head, stepped below like the original.
    const ring = (q: number) =>
      [
        [-3.75, 14.55],
        [3.75, 14.55],
        [3.75, 13.55],
        [1.9, 12.85],
        [-1.9, 12.85],
        [-3.75, 13.55],
      ].map(([t, y]) => at(q, t, y))
    shape.sweep(ring(s - 0.85), ring(s + 0.85), coat.concrete, paint.concrete, { caps: true })
  }
}

const edge = (p: Station, t: number, h: number): Vec => [p.x + p.rx * t, p.y + h, p.z + p.rz * t]

function ramp(shape: Shape, lace: Filigree, list: Station[], piers: number[], ground: Ground) {
  const floor = (p: Station) =>
    Math.min(...[-1, 0, 1].map((k) => ground(p.x + p.rx * k * p.half, p.z + p.rz * k * p.half)))
  const solid = (p: Station) => p.y - Math.max(floor(p), 0) < 2.3
  list.slice(1).forEach((b, i) => {
    const a = list[i]
    // Slab with a raised edge, open joint to the girder below it.
    const slab = (p: Station) => [
      edge(p, -p.half - 0.13, 0.07),
      edge(p, -p.half + 0.1, 0.07),
      edge(p, -p.half + 0.1, 0),
      edge(p, p.half - 0.1, 0),
      edge(p, p.half - 0.1, 0.07),
      edge(p, p.half + 0.13, 0.07),
      edge(p, p.half + 0.13, -0.32),
      edge(p, -p.half - 0.13, -0.32),
    ]
    const { white, concrete, screed } = coat
    const [w, c, d] = [paint.white, paint.concrete, paint.screed]
    shape.sweep(
      slab(a),
      slab(b),
      [white, null, screed, null, white, white, concrete, white],
      [w, 0, d, 0, w, w, c, w],
      { start: a.c },
    )
    if (solid(a) && solid(b)) {
      const wall = (p: Station) => {
        const y = Math.min(floor(p), p.y - 0.4) - 0.6 - p.y
        return [edge(p, -p.half, -0.32), edge(p, p.half, -0.32), edge(p, p.half, y), edge(p, -p.half, y)]
      }
      shape.sweep(wall(a), wall(b), [null, concrete, null, concrete], c, { start: a.c })
      if (list[i + 2] && !solid(list[i + 2])) shape.face(wall(b), [a.x, a.y, a.z], concrete, c)
    } else {
      const beam = (p: Station) => [
        edge(p, -0.72 * p.half, -0.32),
        edge(p, 0.72 * p.half, -0.32),
        edge(p, 0.5 * p.half, -0.95),
        edge(p, -0.5 * p.half, -0.95),
      ]
      shape.sweep(beam(a), beam(b), [null, coat.steel, coat.steel, coat.steel], paint.girder, {
        start: a.c,
      })
    }
  })
  for (const k of [-1, 1])
    handrail(
      shape,
      lace,
      list.map((p) => edge(p, k * p.half, 0.02)),
      1.09,
    )
  for (const c of piers) {
    const p = list.reduce((best, q) => (Math.abs(q.c - c) < Math.abs(best.c - c) ? q : best))
    if (solid(p)) continue
    const low = floor(p) - 0.8
    shape.block(
      [p.x, low, p.z],
      p.y - 0.95 - low,
      0.95,
      0.7,
      [p.rx, p.rz],
      coat.concrete,
      paint.concrete,
    )
  }
}

/**
 * Level ground between the cycle path and the foot of the eastern ramp, in metres right of the
 * ridden line. The original foot stands on the promenade without any step.
 */
export const forecourt = { before: 4.2, behind: 0.35, near: 2.35, level: 5.1, far: 7.75 }

/**
 * Grass around the forecourt, as metres of run per metre of height. By day the sun stands low
 * ahead of the rider. The side facing back has to be this shallow to catch any of it.
 * `river` ends 0.25 m short of the clinker walk. Below `depth` the bank lies under the lawn of
 * the Parlamentsufer and drops at `hidden` into the surveyed trough.
 */
export const bank = {
  back: 4.5,
  river: 2.3,
  ahead: 2.5,
  hidden: 1.5,
  shoulder: 0.2,
  lawn: 1.39,
  depth: 1.6,
}

/** Tints of the grass in material.ts: dry terrain beside the path, bare soil at the paving. */
const turf: Record<'meadow' | 'soil', Vec> = { meadow: [1.55, 0.95, 0.72], soil: [1.45, 0.86, 1.5] }

/** The bank as one smooth height field, so that no edge shows between its sides. */
function grass(shape: Shape, course: Circuit, first: Station, ground: Ground) {
  const { near, level, far, before, behind } = forecourt
  const { distance } = course.project(first)
  const [from, to] = [distance - before, distance + behind]
  const { shoulder, depth, lawn, hidden } = bank
  const reach = (drop: number) => Math.sqrt((drop + shoulder) ** 2 - shoulder ** 2)
  const columns = [0, 0.05, 0.14, 0.3, 0.55, 0.9, 1.25, reach(lawn), reach(depth)]
  const base = (right: number) => -0.005 - 0.032 * clamp((level - right) / (level - near), 0, 1)

  // Rays leave the three open sides at right angles and fan out at the two outer corners.
  const rays: { s: number; right: number; back: number; out: number; run: number }[] = []
  const across = [near, (near + level) / 2, level, (level + far) / 2]
  const fan = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI) / 10)
  for (const right of across) rays.push({ s: from, right, back: -1, out: 0, run: bank.back })
  for (const a of fan)
    rays.push({ s: from, right: far, back: -Math.cos(a), out: Math.sin(a), run: bank.back })
  for (const a of [...fan].reverse())
    rays.push({ s: to, right: far, back: Math.cos(a), out: Math.sin(a), run: bank.ahead })
  for (const right of [...across].reverse())
    rays.push({ s: to, right, back: 1, out: 0, run: bank.ahead })

  shape.sheet(
    rays.map(({ s, right, back, out, run }) => {
      const [ds, dr] = [back * run, out * bank.river]
      const vertex = (q: number, extra = 0) => {
        const k = q + extra / Math.hypot(ds, dr)
        const [along, side] = [s + ds * k, right + dr * k]
        const p = course.at(along, 4.4)
        const drop = Math.hypot(q, shoulder) - shoulder + extra / hidden
        const { x, y, z } = offset(p, side, base(right) - drop)
        const pitch = q / Math.hypot(q, shoulder)
        const [a, b] = [(pitch * back) / run, (pitch * out) / bank.river]
        const soil = 0.6 * (1 - clamp(q / columns[1], 0, 1))
        const green = clamp((side - 4.6) / 2, 0, 1)
        // A little less sky at the foot, like the lawn it runs into.
        const shade = 1 - 0.1 * clamp(q / columns[7], 0, 1)
        return {
          at: [x, y, z] as Vec,
          normal: unit([p.dx * a - p.dz * b, 1, p.dz * a + p.dx * b]),
          uv: [x - first.x, z - first.z] as const,
          tint: turf.meadow.map(
            (c, i) => shade * mix(mix(c, 1, green), turf.soil[i], soil),
          ) as unknown as Vec,
        }
      }
      const row = columns.map((q) => vertex(q))
      const buried = ({ at: [x, y, z] }: { at: Vec }) => y < ground(x, z) - 0.1
      let extra = 0.4
      while (extra < 7 && !buried(vertex(columns[8], extra))) extra += 0.2
      return [...row, vertex(columns[8], extra + 0.3)]
    }),
    coat.lawn,
  )
}

/** Paved link from the edge of the cycle path to the foot of the ramp. */
function landing(shape: Shape, course: Circuit, first: Station) {
  const { before, behind, near, level, far } = forecourt
  const { distance } = course.project(first)
  const [from, to] = [distance - before, distance + behind]
  const at = (s: number, right: number, up: number): Vec => {
    const p = offset(course.at(s, 4.4), right, up)
    return [p.x, p.y, p.z]
  }
  // Slips under the granite of the path, then rises to the ramp without a step.
  const columns = [
    [near - 0.1, -0.075],
    [near, -0.037],
    [level, -0.005],
    [far, -0.005],
  ]
  const n = 3
  for (let i = 0; i < n; i++) {
    const [a, b] = [i, i + 1].map((k) => from + ((to - from) * k) / n)
    for (let j = 1; j < columns.length; j++) {
      const [[r, h], [q, g]] = [columns[j - 1], columns[j]]
      const inside = at(a, r, -1)
      shape.face([at(a, r, h), at(b, r, h), at(b, q, g), at(a, q, g)], inside, coat.screed, paint.screed)
    }
  }
}

/** Closed ends of the raised edges and an end post for each railing. */
function rampEnd(shape: Shape, first: Station, next: Station) {
  const inside: Vec = [next.x, next.y, next.z]
  for (const k of [-1, 1]) {
    const [inner, outer] = [k * (first.half - 0.1), k * (first.half + 0.13)]
    shape.face(
      [
        edge(first, inner, -0.1),
        edge(first, outer, -0.1),
        edge(first, outer, 0.07),
        edge(first, inner, 0.07),
      ],
      inside,
      coat.white,
      paint.white,
    )
    shape.block(
      edge(first, k * first.half, 0),
      1.112,
      0.09,
      0.065,
      [first.rx, first.rz],
      coat.white,
      paint.white,
    )
  }
}

/** The eastern ramp as built, for clearance checks. */
export const approach = (course: Circuit) => stations(east, course)

export function harbourEntrance(shape: Shape, lace: Filigree, course: Circuit, ground: Ground) {
  superstructure(shape, lace)
  frame(shape, lace)
  platform(shape, lace, entrance.east, 2)
  platform(shape, lace, entrance.west, 2)
  mainPiers(shape, ground)
  const list = approach(course)
  ramp(shape, lace, list, east.piers, ground)
  rampEnd(shape, list[0], list[1])
  landing(shape, course, list[0])
  grass(shape, course, list[0], ground)
  ramp(shape, lace, stations(west), west.piers, ground)
}
