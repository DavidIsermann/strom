import { white as neutral } from '../riverlife/beacons'
import { clamp, mix, offset, Path, type Section } from '../world/path'
import { type Detail, type Plan, type Vec, type Yard, white } from './geometry'
import { Tile } from './paint'

type Point = { x: number; y: number; z: number }

// Düsseldorfer Straße / Floßstraße, on the right between the last sheds and the
// ramp to the Rhine bridge. Traced from the orthophoto and OpenStreetMap. The
// raised centre is part of the terrain already. See the README for estimates.
export const roundabout = { x: -7969.4, z: -12829.8, inner: 16.6, outer: 24.4 }
/** Edge of the paved shoulder in the lane mesh. Nothing here may cross it. */
export const laneEdge = 2.18

const asphalt = 0x5b5c5d,
  worn = 0x67676a,
  paving = 0x99857a,
  furt = 0xa5483a,
  kerb = 0xc9c6bd,
  marking = 0xe8e7e0,
  zinc = 0x8a9294

// Kerbs are interrupted where the arms join, degrees clockwise from east.
const openings = [
  [-152, -129],
  [-100, -62],
  [-27, -7],
  [20, 43],
  [60, 84],
  [126, 167],
]

type Node = [x: number, z: number, width: number]
export const arms: Node[][] = [
  // Düsseldorfer Straße towards the junction, from the yard gate to the ring
  [
    [-7863.5, -12686.6, 7.6],
    [-7895.3, -12730.7, 7.6],
    [-7910.2, -12751.6, 7.6],
    [-7923.4, -12770.1, 7.6],
    [-7933.4, -12785.4, 6.8],
    [-7942.2, -12799.6, 4.7],
    [-7945.7, -12808.5, 4.3],
    [-7950.6, -12817.5, 6],
  ],
  // and on towards Uerdingen
  [
    [-7964.3, -12850.5, 14],
    [-7964.6, -12862, 13.4],
    [-7967.5, -12880, 15],
    [-7971, -12900, 16],
    [-7974.5, -12935, 16],
    [-7977, -12960, 16],
  ],
  // Floßstraße, east side
  [
    [-7946.5, -12836, 9],
    [-7938.6, -12838.5, 6.6],
    [-7915, -12854, 6.2],
    [-7894, -12868, 6.2],
  ],
  // Closed stub in the north-west
  [
    [-7988.6, -12844.5, 10],
    [-7998.4, -12852, 8.4],
  ],
]

const cyclePaths: Node[][] = [
  [
    [-7863.4, -12699.1, 2.2],
    [-7904.6, -12756.6, 2.2],
    [-7908, -12766.1, 2.2],
    [-7927.1, -12804.6, 2.4],
    [-7935.5, -12823.4, 3],
    [-7938.2, -12833, 3],
  ],
  [
    [-7940, -12843, 3],
    [-7945.7, -12846.4, 3],
    [-7949.5, -12856.2, 2.6],
    [-7954.4, -12876.5, 2.4],
    [-7961.2, -12915, 2.4],
  ],
  [
    [-7980.5, -12890, 2.4],
    [-7980.3, -12862, 2.8],
    [-7989.8, -12856.4, 2.8],
    [-7997, -12846.2, 2.8],
    [-8001.3, -12838, 2.8],
    [-8002.6, -12829.5, 2.6],
    [-8006.6, -12826, 2.4],
    [-8012.4, -12825.6, 2.2],
  ],
  // From the lane across the traffic island to the path on the river side
  [
    [-7970.9, -12798.3, 2.2],
    [-7961, -12798.2, 2.6],
  ],
  [
    [-7954, -12801.4, 2.8],
    [-7948, -12807.2, 2.8],
  ],
  [
    [-7943.2, -12809.8, 2.8],
    [-7936.6, -12814.5, 2.8],
  ],
]

// Red cycle crossings with block markings: both ends of the axis and the width.
const crossings: [Plan, Plan, number][] = [
  [[-7960.6, -12798], [-7954.6, -12801], 3.2],
  [[-7947.9, -12807.4], [-7943.4, -12809.6], 3.2],
  [[-7971.6, -12862], [-7966.8, -12861.5], 3.2],
  [[-7961.3, -12860.2], [-7956.9, -12859.1], 3.8],
  [[-7940.2, -12841.8], [-7937.7, -12834.6], 3.4],
  [[-7991.6, -12853.8], [-7998.2, -12844.6], 3.4],
  [[-8000.6, -12823.4], [-7999.6, -12819.2], 3.2],
]

const islands: Plan[][] = [
  [
    [-7958.6, -12806],
    [-7952.6, -12802.2],
    [-7948.2, -12806.4],
    [-7950.4, -12811.6],
  ],
  [
    [-7967, -12853.9],
    [-7960.6, -12853.7],
    [-7961.8, -12858.3],
    [-7966, -12859.3],
  ],
  [
    [-7966.4, -12863.4],
    [-7961.8, -12862.8],
    [-7965.2, -12879],
    [-7967.2, -12879],
  ],
]

/** The carriageway leaving the junction, as station, signed offset and width.
 * It crosses the lane here to join the truck road of the harbour module. */
const exit: [s: number, r: number, width: number][] = [
  [17424, -7.4, 6],
  [17438, -3.6, 6],
  [17450, 1.6, 6],
  [17462, 5.6, 6],
  [17475, 8.1, 6],
  [17490, 11, 5.4],
  [17500, 12.6, 5],
  [17508, 13.8, 5],
  [17514, 15.4, 5.6],
]
/** Northern kerb of the western arm, seen from the lane. */
const northern: [s: number, r: number][] = [
  [17547, 10.6],
  [17554, 5.4],
  [17561, 3.4],
  [17567, laneEdge],
]

// Mast, then the direction of its bracket in degrees clockwise from east.
export const masts: [x: number, z: number, bearing: number][] = [
  [-7957.6, -12795.4, -100],
  [-7943, -12823.4, 170],
  [-7949.4, -12848.6, 130],
  [-7995.2, -12838.5, 15],
  [-7924.9, -12781.3, 140],
  [-7902.3, -12749.2, 140],
  [-7874.9, -12710.9, 140],
]

const lerp = (rows: [number, number, number?][], s: number, k: 1 | 2) => {
  const i = clamp(
    rows.findIndex(([at]) => at >= s),
    1,
    rows.length - 1,
  )
  const [a, b] = [rows[i - 1], rows[i]]
  return mix(a[k]!, b[k]!, clamp((s - a[0]) / (b[0] - a[0]), 0, 1))
}

/** Level the new surfaces against the terrain and the edge of the lane. */
export function survey(yard: Yard, lane: Section[]) {
  function locate(x: number, z: number) {
    let best = Infinity,
      p = lane[0]
    for (const q of lane) {
      const d = (q.x - x) ** 2 + (q.z - z) ** 2
      if (d < best) {
        best = d
        p = q
      }
    }
    return { r: (z - p.z) * p.dx - (x - p.x) * p.dz, y: p.y }
  }
  function height(x: number, z: number, lift: number) {
    const ground = yard.ground(x, z)
    const { r, y } = locate(x, z)
    const near = Math.abs(r)
    if (near > 9) return ground + lift
    // Meet the shoulder flush, then fall away to the terrain in a gentle bank.
    const meet = clamp((near - laneEdge) / 0.9, 0, 1)
    return Math.max(ground + mix(0.04, lift, meet), y + lift - 0.05 - (near - laneEdge) * 0.14)
  }
  return { locate, height }
}

type Site = ReturnType<typeof survey> & { yard: Yard }

/** Horizontal quad through four plan corners, wound to face the sky. */
function patch(
  site: Site,
  corners: [Plan, Plan, Plan, Plan],
  lift: number,
  paint: number,
  tile = Tile.Asphalt,
  detail: Detail = 2,
) {
  const [a, , c] = corners
  const [b, d] = [corners[1], corners[3]]
  const turn = (c[0] - a[0]) * (d[1] - b[1]) - (c[1] - a[1]) * (d[0] - b[0])
  if (Math.abs(turn) < 0.02) return
  const f = site.yard.at(a[0], a[1], 0, 0).lod(detail)
  const v = (turn > 0 ? [d, c, b, a] : [a, b, c, d]).map(([x, z]): Vec => [
    x - a[0],
    site.height(x, z, lift),
    z - a[1],
  ])
  f.quad(v[0], v[1], v[2], v[3], paint, tile)
}

/** Resampled strip with mitred edges. Two quads across follow the camber. */
function ribbon(site: Site, line: Node[], step: number, lift: number, paint: number, tile?: Tile) {
  const rows: Node[] = []
  line.forEach(([x, z, w], i) => {
    if (!i) return void rows.push([x, z, w])
    const [u, v, q] = line[i - 1]
    const n = Math.max(1, Math.round(Math.hypot(x - u, z - v) / step))
    for (let j = 1; j <= n; j++) rows.push([mix(u, x, j / n), mix(v, z, j / n), mix(q, w, j / n)])
  })
  const across = Math.max(...line.map(([, , w]) => w)) > 4 ? [-0.5, 0, 0.5] : [-0.5, 0.5]
  const at = (i: number, t: number): Plan => {
    const a = rows[Math.max(i - 1, 0)],
      b = rows[Math.min(i + 1, rows.length - 1)]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    const [x, z, w] = rows[i]
    return [x - ((b[1] - a[1]) / l) * w * t, z + ((b[0] - a[0]) / l) * w * t]
  }
  for (let i = 1; i < rows.length; i++)
    for (let k = 1; k < across.length; k++)
      patch(
        site,
        [at(i - 1, across[k - 1]), at(i, across[k - 1]), at(i, across[k]), at(i - 1, across[k])],
        lift,
        paint,
        tile,
      )
  return at
}

const polar = (degrees: number, r: number): Plan => {
  const a = (degrees * Math.PI) / 180
  return [roundabout.x + Math.cos(a) * r, roundabout.z + Math.sin(a) * r]
}
const open = (degrees: number) => openings.some(([a, b]) => degrees > a && degrees < b)

function stone(site: Site, a: Plan, b: Plan, inward: number, detail: Detail) {
  // Top and the face towards the traffic. The back is buried in the verge.
  const [x, z] = a
  const l = Math.hypot(b[0] - x, b[1] - z)
  const n: Plan = [(-(b[1] - z) / l) * inward, ((b[0] - x) / l) * inward]
  const back = ([u, v]: Plan): Plan => [u - n[0] * 0.18, v - n[1] * 0.18]
  patch(site, [a, b, back(b), back(a)], 0.17, kerb, Tile.Plain, detail)
  const low = (p: Plan, lift: number): Vec => [p[0] - x, site.height(p[0], p[1], lift), p[1] - z]
  const [p, q] = inward > 0 ? [a, b] : [b, a]
  site.yard
    .at(x, z, 0, 0)
    .lod(detail)
    .quad(low(p, 0), low(q, 0), low(q, 0.17), low(p, 0.17), kerb, Tile.Plain, 0.7)
}

function carriageway(site: Site) {
  const { inner, outer } = roundabout
  const n = 60,
    turn = 360 / n
  for (let i = 0; i < n; i++) {
    const a = -180 + i * turn,
      b = a + turn
    const radii = [inner, 20.4, outer]
    for (let k = 1; k < radii.length; k++)
      patch(
        site,
        [polar(a, radii[k - 1]), polar(b, radii[k - 1]), polar(b, radii[k]), polar(a, radii[k])],
        0.085,
        k === 1 ? asphalt : worn,
      )
    stone(site, polar(a, inner), polar(b, inner), 1, 2)
    if (!open((a + b) / 2)) stone(site, polar(a, outer), polar(b, outer), -1, 2)
    else
      for (const t of [0.1, 0.6])
        patch(
          site,
          [
            polar(a + turn * t, outer - 0.3),
            polar(a + turn * (t + 0.3), outer - 0.3),
            polar(a + turn * (t + 0.3), outer),
            polar(a + turn * t, outer),
          ],
          0.11,
          marking,
          Tile.Plain,
          3,
        )
  }
  for (const arm of arms) ribbon(site, arm, 4, 0.065, asphalt)
  for (const path of cyclePaths) ribbon(site, path, 4, 0.05, paving, Tile.Pavers)
}

/** Where the junction meets the riding line: stations, right and left of it. */
function junctions(site: Site, course: Path) {
  const plan = (s: number, r: number): Plan => {
    const p = offset(course.at(s), r)
    return [p.x, p.z]
  }
  function band(from: number, to: number, step: number, edge: (s: number) => Plan) {
    const n = Math.round((to - from) / step)
    for (let i = 0; i < n; i++) {
      const a = from + i * step,
        b = a + step
      const [p, q] = edge(a),
        [u, v] = edge(b)
      if (Math.max(q - p, v - u) < 0.05) continue
      const m = Math.max(q - p, v - u) > 3.4 ? 2 : 1
      for (let k = 0; k < m; k++) {
        const at = (s: number, lo: number, hi: number, t: number) =>
          plan(s, mix(lo, Math.max(lo, hi), t / m))
        patch(
          site,
          [at(a, p, q, k), at(b, u, v, k), at(b, u, v, k + 1), at(a, p, q, k + 1)],
          0.072,
          asphalt,
        )
      }
    }
  }
  const side = (s: number, k: number) => lerp(exit, s, 1) + (k * lerp(exit, s, 2)) / 2
  // Right-hand kerb of the truck road, as built by the harbour module.
  const street = (s: number) => {
    const t = clamp((s - 17524) / 61, 0, 1)
    return s < 17500 ? -3.6 : mix(-2.82, -5.02, t * t * (3 - 2 * t))
  }
  const ring = (s: number) => {
    for (let r = laneEdge; r < 24; r += 0.1) {
      const [x, z] = plan(s, r)
      if (Math.hypot(x - roundabout.x, z - roundabout.z) < roundabout.outer - 0.4) return r
    }
    return laneEdge
  }
  band(17443, 17513, 2, (s) => [Math.max(laneEdge, side(s, -1)), side(s, 1)])
  band(17424, 17450, 2, (s) => [clamp(side(s, -1), -3.6, -laneEdge), Math.min(-laneEdge, side(s, 1))])
  band(17529, 17567, 2, (s) => [
    laneEdge,
    s < 17547 ? ring(s) : Math.min(lerp(northern, s, 1), ring(s) > laneEdge ? ring(s) : 99),
  ])
  band(17529, 17581, 2, (s) => [street(s), -laneEdge])
  // Broken edge of the crossing, on both sides of the lane but never on it.
  for (const [from, to, sign] of [
    [17445, 17461, 1],
    [17432, 17448, -1],
    [17531, 17565, 1],
    [17531, 17579, -1],
  ])
    for (let s = from; s < to; s++) {
      const p = [plan(s, sign * 2.26), plan(s + 0.5, sign * 2.26)]
      const q = [plan(s + 0.5, sign * 2.5), plan(s, sign * 2.5)]
      patch(site, [p[0], p[1], q[0], q[1]], 0.1, marking, Tile.Plain, 3)
    }
}

function crossing(site: Site, [a, b, width]: [Plan, Plan, number]) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1])
  const at = (t: number, r: number): Plan => [
    mix(a[0], b[0], t / l) - ((b[1] - a[1]) / l) * r,
    mix(a[1], b[1], t / l) + ((b[0] - a[0]) / l) * r,
  ]
  const n = Math.ceil(l / 2.6)
  for (let i = 0; i < n; i++) {
    const p = (l * i) / n,
      q = (l * (i + 1)) / n
    patch(site, [at(p, -width / 2), at(q, -width / 2), at(q, width / 2), at(p, width / 2)], 0.1, furt)
  }
  for (const side of [-1, 1])
    for (let t = 0.2; t < l - 0.4; t += 1) {
      const r = side * (width / 2 + 0.14)
      patch(
        site,
        [at(t, r - 0.13), at(t + 0.5, r - 0.13), at(t + 0.5, r + 0.13), at(t, r + 0.13)],
        0.115,
        marking,
        Tile.Plain,
        3,
      )
    }
}

function island(site: Site, ring: Plan[]) {
  const [a, b, c, d] = ring
  patch(site, [a, b, c, d], 0.17, 0xb4aca3, Tile.Pavers)
  const x = (a[0] + b[0] + c[0] + d[0]) / 4,
    z = (a[1] + b[1] + c[1] + d[1]) / 4
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]
    const facing = (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]) > 0 ? -1 : 1
    stone(site, p, q, facing, 2)
  })
}

function flowers(site: Site) {
  // Low perennials in a circle, interrupted at the small trees of grove.ts.
  const n = 40
  for (let i = 0; i < n; i++) {
    if (i % 8 === 0) continue
    const [a, b] = [i, i + 0.94].map((k) => (k * 360) / n + 12)
    const [p, q, r, s] = [polar(a, 10.4), polar(b, 10.4), polar(b, 9.3), polar(a, 9.3)]
    const f = site.yard.at(p[0], p[1], 0, 0).lod(3)
    const at = ([x, z]: Plan, h: number): Vec => [x - p[0], site.yard.ground(x, z) + h, z - p[1]]
    f.leaf([at(q, -0.1), at(p, -0.1), at(p, 0.55), at(q, 0.55)], [0, 1, 0.3], white, Tile.Blossom)
    f.leaf([at(s, 0.5), at(r, 0.5), at(q, 0.52), at(p, 0.52)], [0, 1, 0], white, Tile.Blossom)
  }
}

function mast(site: Site, x: number, z: number, bearing: number) {
  const f = site.yard.at(x, z, (bearing * Math.PI) / 180).lod(2)
  f.beam([0, -0.4, 0], [0, 7.85, 0], 0.085, zinc, 6)
  f.beam([0, 7.8, 0], [1.5, 8.05, 0], 0.055, zinc)
  f.box(1.75, 8.02, 0, 0.82, 0.13, 0.32, 0x4a5356)
  f.box(1.8, 7.94, 0, 0.6, 0.05, 0.24, 0xe9e4d2)
  f.streetLamp(1.8, 7.9, 0, 14)
}

/** Plate on a post. Faces the bearing, degrees clockwise from east. */
function sign(site: Site, x: number, z: number, bearing: number, plates: [Tile, number, number][]) {
  const a = (bearing * Math.PI) / 180
  const f = site.yard.at(x, z, a - Math.PI / 2).lod(3)
  const top = Math.max(...plates.map(([, y, size]) => y + size / 2))
  f.beam([0, -0.3, 0], [0, top, 0], 0.035, zinc)
  for (const [tile, y, size] of plates) {
    const w = size / 2
    f.wall([-w, 0.05], [w, 0.05], y - w, y + w, white, tile, 1)
    f.wall([w, 0.04], [-w, 0.04], y - w, y + w, 0x6d7274, tile, 1)
  }
}

function board(site: Site, x: number, z: number, bearing: number) {
  const f = site.yard.at(x, z, (bearing * Math.PI) / 180 - Math.PI / 2).lod(2)
  for (const u of [-1.25, 1.25]) f.beam([u, -0.4, 0], [u, 5.1, 0], 0.075, zinc, 6)
  f.box(0, 3.75, 0.1, 3.6, 3, 0.08, 0x8b9091)
  f.wall([-1.8, 0.15], [1.8, 0.15], 2.25, 5.25, white, Tile.Board, 1)
  f.lens(0, 5.45, 0.9, neutral, 150, 0.3, 3.6)
}

function furniture(site: Site) {
  for (const [x, z, bearing] of masts) mast(site, x, z, bearing)
  // Yield and roundabout plates at the entries, facing the arriving traffic.
  const entry: [Tile, number, number][] = [
    [Tile.Yield, 2.95, 0.9],
    [Tile.Circle, 2.1, 0.7],
  ]
  sign(site, -7942, -12813.4, 62, entry)
  sign(site, -7974.2, -12857.4, -96, entry)
  sign(site, -7943.8, -12842.6, -33, entry)
  // Keep-right plates at the noses of the traffic islands.
  sign(site, -7950.4, -12805.6, 60, [[Tile.KeepRight, 1.15, 0.62]])
  sign(site, -7965.6, -12876.6, -100, [[Tile.KeepRight, 1.15, 0.62]])
  board(site, -7933.4, -12802.4, 58)
}

/** Reports whether this alignment passes the junction and it was built. */
export function junction(yard: Yard, route: Point[]) {
  if (route.length < 2) return false
  const course = new Path(route)
  if (course.length < 17800) return false
  const lane = Array.from({ length: 460 }, (_, i) => course.at(17300 + i))
  // Other alignments have no business here, even if they are long enough.
  const near = Math.min(...lane.map((p) => Math.hypot(p.x - roundabout.x, p.z - roundabout.z)))
  if (Math.abs(near - 28.6) > 1) return false
  const site = { yard, ...survey(yard, lane) }
  carriageway(site)
  junctions(site, course)
  for (const c of crossings) crossing(site, c)
  for (const i of islands) island(site, i)
  flowers(site)
  furniture(site)
  return true
}
