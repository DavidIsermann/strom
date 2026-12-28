import { Frame, type Point, white } from '../am-strom/mesh'
import { iron, zinc } from '../am-strom/street'
import { print, type Tile } from '../am-strom/print'
import { quayProfile } from '../terrain/quay'
import { clamp, mix } from '../world/path'
import { glow, signs } from './print'
import { basalt, type Site } from './site'

const concrete = 0xb5afa3,
  sett = 0x8f8d87,
  klinker = 0xe2d2ca,
  pale = 0xd9cfba,
  railing = 0x71838c
/** Pavement of Joseph-Beuys-Ufer and top of its brick parapet. */
export const street = 8,
  crown = 8.86
const north = -344,
  south = -236,
  rampEnd = -254.2,
  bridge = -201
export const gate = { z: -269.05, half: 1.52, head: 8.2 }
const landing = { from: -267.2, to: -265.2 }

type Table = readonly (readonly [number, number])[]
/** Paved ramp, read from DGM1 between x=93 and x=96. */
const ramp: Table = [
  [-344, 7.52],
  [-335, 7.32],
  [-320, 7],
  [-305, 6.73],
  [-290, 6.43],
  [-275, 6.1],
  [-268, 5.97],
  [-258, 5.75],
  [-245, 5.48],
  [-236, 5.42],
  [-201, 5.38],
]
/** OSM ways 904199194 and 904199201. The one-metre height grid smears the
 * drop to the west, so the face stands where that slope begins. */
const upper: Table = [
  [-344, 99.5],
  [-283.2, 99.7],
  [gate.z, 100],
  [-265, 99.95],
  [-258.3, 99.7],
  [-245.6, 98.6],
  [-236, 97.4],
  [-217.5, 94.6],
  [-201, 92.3],
]
const lower = 89.3,
  kerb = 97.1

function along(table: Table, z: number) {
  let i = 1
  while (i < table.length - 1 && table[i][0] < z) i++
  const [a, u] = table[i - 1],
    [b, v] = table[i]
  return mix(u, v, clamp((z - a) / (b - a), 0, 1))
}
export const face = (z: number) => along(upper, z)

/** Clear of the terrain, whose distant triangles are coarser than the survey. */
export function surface(b: Site, x: number, z: number) {
  return Math.max(along(ramp, z), b.ground(x, z)) + 0.07
}

function cuts(from: number, to: number, fixed: number[] = [], step = 4) {
  const n = Math.round((to - from) / step)
  const all = Array.from({ length: n + 1 }, (_, i) => mix(from, to, i / n))
  // Keep the surveyed edges and drop regular joints right next to them.
  return [...all.filter((z) => fixed.every((f) => Math.abs(f - z) > 0.8)), ...fixed].sort(
    (a, b) => a - b,
  )
}

/** North to south along the bank, visible from the river. */
function upright(
  b: Site,
  [z0, z1]: [number, number],
  x: (z: number) => number,
  lo: (z: number) => number,
  hi: (z: number) => number,
  color: number,
  tile?: Tile,
  base = 1,
) {
  b.quad(
    [x(z0), lo(z0), z0],
    [x(z1), lo(z1), z1],
    [x(z1), hi(z1), z1],
    [x(z0), hi(z0), z0],
    color,
    tile,
    base,
  )
}

/** Cast slabs with a drip edge, following the slope of the wall below. */
function coping(
  b: Site,
  z0: number,
  z1: number,
  x: (z: number) => number,
  w: number,
  y: (z: number) => number,
) {
  const west = (z: number) => x(z) - 0.07,
    east = (z: number) => x(z) + w
  const p = (at: (z: number) => number, z: number, h: number): Point => [at(z), y(z) + h, z]
  b.paving(p(west, z0, 0.13), p(west, z1, 0.13), p(east, z1, 0.13), p(east, z0, 0.13), concrete)
  upright(b, [z0, z1], west, y, (z) => y(z) + 0.13, concrete)
  b.quad(p(west, z0, 0), p(east, z0, 0), p(east, z1, 0), p(west, z1, 0), 0x67625a)
  b.level = 1
  b.rod(p(west, z1, 0), p(west, z1, 0.132), 0.012, 0x6b675f)
  b.level = 0
}

function slope(b: Site) {
  const rows = cuts(north, south)
  for (let i = 1; i < rows.length; i++) {
    const z0 = rows[i - 1],
      z1 = rows[i]
    const strips = [lower + 1, 93.7, kerb]
    const at = (x: number, z: number): Point => [x, surface(b, x, z), z]
    for (let j = 1; j < strips.length; j++)
      b.paving(
        at(strips[j - 1], z0),
        at(strips[j], z0),
        at(strips[j], z1),
        at(strips[j - 1], z1),
        sett,
        print.stone,
      )
    b.paving(at(kerb, z0), at(face(z0), z0), at(face(z1), z1), at(kerb, z1), 0x66676a)
  }
  // On the simplified terrain the ramp stops above the lower quay.
  upright(
    b,
    [rampEnd, south],
    () => lower + 1,
    (z) => b.ground(lower + 1, z) - 0.3,
    (z) => surface(b, lower + 1, z),
    basalt,
  )
  for (const [x, w] of [
    [lower + 1, kerb],
    [kerb, face(south)],
  ]) {
    const foot = Math.min(b.ground(x, south), b.ground(w, south)) - 0.3
    b.quad(
      [w, foot, south],
      [x, foot, south],
      [x, surface(b, x, south), south],
      [w, surface(b, w, south), south],
      basalt,
    )
  }
}

/** OSM way 708291751 with the broad concrete slabs and the plain steel rail. */
function rampWall(b: Site) {
  const x = () => lower
  const top = (z: number) => surface(b, lower + 1, z) + 0.05
  const foot = (z: number) => b.ground(lower - 0.3, z) - 0.35
  const rows = cuts(north, rampEnd)
  for (let i = 1; i < rows.length; i++) {
    const [z0, z1] = [rows[i - 1], rows[i]]
    upright(b, [z0, z1], x, foot, top, 0x918d86, print.stone, 0.62)
    coping(b, z0, z1, x, 1.06, top)
  }
  const end = new Frame(b, [lower + 0.5, 0, rampEnd], Math.PI)
  const h = top(rampEnd) + 0.13,
    lo = foot(rampEnd)
  end.box(0, (h + lo) / 2, 0, 1.12, h - lo, 0.24, concrete)
  b.level = 1
  const posts = cuts(north, rampEnd, [], 2.2)
  const rail = (z: number, y: number): Point => [lower + 0.2, top(z) + 0.13 + y, z]
  posts.forEach((z, i) => {
    b.rod(rail(z, 0), rail(z, 1.02), 0.026, railing)
    if (i) for (const y of [0.52, 1.02]) b.rod(rail(posts[i - 1], y), rail(z, y), 0.024, railing)
  })
  // Slim posts between the setts and the asphalt footway.
  for (let z = -324; z < -272; z += 2.6) {
    const y = surface(b, kerb, z)
    b.rod([kerb, y - 0.1, z], [kerb, y + 0.88, z], 0.042, iron)
  }
  b.level = 0
}

function brickWall(b: Site) {
  const { z, half, head } = gate
  const from = z - half,
    to = z + half
  const rows = cuts(north, bridge, [from, to, landing.from, landing.to])
  for (let i = 1; i < rows.length; i++) {
    const span: [number, number] = [rows[i - 1], rows[i]]
    const middle = (span[0] + span[1]) / 2
    const open = middle > from && middle < to
    const passage = middle > landing.from && middle < landing.to
    const foot = (s: number) => Math.min(surface(b, face(s), s) - 0.5, b.ground(face(s), s) - 0.3)
    const top = passage ? street : crown
    // Two lifts keep the brick courses close to their real height.
    const joint = open ? head : 7.55
    if (!open) upright(b, span, face, foot, () => joint, klinker, print.brick, 0.72)
    upright(
      b,
      span,
      face,
      () => joint,
      () => top,
      klinker,
      print.brick,
    )
    if (!passage) coping(b, ...span, face, 0.46, () => crown)
  }
}

/** Foreshortened entrance bay. Only the first 0.85 m lies in front of the
 * bank, so the stair down to the concert hall is suggested on its rear wall. */
function entrance(b: Site) {
  const { z, half, head } = gate
  const x = face(z)
  // Local X points south, local Z back towards the river.
  const y = Math.max(...[-half, 0, half].map((s) => surface(b, x, z + s)))
  const f = new Frame(b, [x, y, z], Math.PI / 2)
  const h = head - y,
    d = 0.85,
    w = half * 0.83,
    ceiling = h - 0.3
  const back = Math.max(...[-w, 0, w].map((s) => b.ground(x + d, z + s))) + 0.05 - y
  for (const s of [-1, 1])
    b.quad(
      f.p(s * half, 0, 0),
      f.p(s * w, back, -d),
      f.p(s * w, ceiling, -d),
      f.p(s * half, h, 0),
      pale,
      glow.wall,
    )
  b.quad(f.p(-half, h, 0), f.p(half, h, 0), f.p(w, ceiling, -d), f.p(-w, ceiling, -d), pale, glow.wall)
  b.paving(f.p(-half, 0, 0), f.p(half, 0, 0), f.p(w, back, -d), f.p(-w, back, -d), 0x77756f, glow.floor)
  b.quad(
    f.p(-w, back, -d),
    f.p(w, back, -d),
    f.p(w, ceiling, -d),
    f.p(-w, ceiling, -d),
    0x9c7463,
    glow.floor,
  )
  b.quad(
    f.p(-0.52, back + 0.02, -d + 0.02),
    f.p(0.52, back + 0.02, -d + 0.02),
    f.p(0.72, h * 0.55, -d + 0.02),
    f.p(-0.72, h * 0.55, -d + 0.02),
    0x5f5a50,
    glow.floor,
  )
  f.panel(0, h * 0.68, -d + 0.03, 2 * w - 0.1, h * 0.22, pale, glow.wall)
  for (const [u, v, r] of [
    [half * 0.86, h - 0.11, -0.22],
    [w * 0.9, h * 0.8, -d + 0.05],
  ])
    f.panel(0, v, r, 2 * u, 0.075, white, glow.tube)

  // Dark name board. The lettering is set locally, there is no logo.
  f.box(0, head - y + 0.23, 0.035, 2 * half + 0.24, 0.45, 0.07, 0x20272c)
  f.panel(0, head - y + 0.23, 0.075, 2 * half + 0.16, 0.41, white, signs.passage)
  // Four-leaf steel gate.
  for (const s of [-1, -0.52, 0, 0.52, 1]) f.box(s * (half - 0.04), h / 2, 0.02, 0.085, h, 0.07, zinc)
  for (const v of [0.07, h - 0.05]) f.box(0, v, 0.02, 2 * half, 0.08, 0.07, zinc)
  b.level = 2
  for (let i = -8; i <= 8; i++) if (i % 4) f.box(i * 0.176, h / 2, 0.02, 0.026, h - 0.1, 0.026, zinc)
  b.level = 0
  // Threshold and the low cheek wall on the north side.
  f.box(0, -0.12, 0.28, 2 * half + 0.5, 0.28, 0.5, basalt)
  const cheek = -half - 0.42
  f.box(cheek, 0.12, 0.78, 0.34, 0.92, 1.56, 0x8b857a)
  f.box(cheek, 0.62, 0.78, 0.42, 0.09, 1.62, concrete)
  b.level = 1
  f.rod([cheek, 0.62, 1.5], [cheek, 1.44, 1.5], 0.025, zinc)
  f.rod([cheek, 0.62, 0.12], [cheek, 1.18, 0.12], 0.025, zinc)
  f.rod([cheek, 1.44, 1.5], [cheek, 1.18, 0.12], 0.026, zinc)
  b.level = 0
}

/** OSM ways 904199196 and 1087562463: two short flights of six steps each. */
function stairs(b: Site) {
  const outer = 97.12,
    middle = 98.42,
    inner = 99.98
  const base = surface(b, 97.8, -265.4)
  const rise = (street - base) / 12
  const foot = Math.min(b.ground(outer, -266), b.ground(outer, -262)) - 0.3
  function block(x0: number, x1: number, z0: number, z1: number, y: number, edge: number) {
    const f = new Frame(b, [(x0 + x1) / 2, 0, (z0 + z1) / 2], 0)
    const w = x1 - x0,
      d = z1 - z0
    f.box(0, (foot + y) / 2, 0, w, y - foot, d, 0x8d887f)
    b.level = 1
    f.box(0, y - 0.024, edge * (d / 2), w + 0.03, 0.05, 0.05, 0xc3bdaf)
    b.level = 0
  }
  const tread = 2 / 6
  for (let i = 0; i < 6; i++) {
    const z = -265.4 + i * tread
    block(outer, middle, z, z + tread, base + (i + 1) * rise, -1)
    const back = -263.4 - i * tread
    block(middle, inner, back - tread * 0.9, back, base + (i + 7) * rise, 1)
  }
  const half = base + 6 * rise
  block(outer, inner, -263.4, -262.1, half, 1)
  block(middle, inner, landing.from, landing.to, street, -1)
  b.level = 1
  const lines: Point[][] = [
    [
      [outer + 0.05, base + rise, -265.35],
      [outer + 0.05, half, -263.4],
      [outer + 0.05, half, -262.15],
      [inner, half, -262.15],
    ],
    [
      [middle + 0.05, half, -263.4],
      [middle + 0.05, street, -265.2],
      [middle + 0.05, street, landing.from + 0.05],
      [inner, street, landing.from + 0.05],
    ],
  ]
  for (const line of lines)
    line.forEach((p, i) => {
      const q = line[i + 1]
      b.rod(p, [p[0], p[1] + 0.96, p[2]], 0.028, zinc)
      if (q)
        for (const h of [0.5, 0.96]) b.rod([p[0], p[1] + h, p[2]], [q[0], q[1] + h, q[2]], 0.025, zinc)
    })
  b.level = 0
}

/** The existing upper promenade starts as an open shell at the lower steps.
 * Continue its bays around the corner to the rear edge of the deck. Two of
 * the planted plane trees stand half a metre behind that joint. The wall runs
 * 1.5 m further north to give the trunks room, and the paving follows. */
export function endWall(b: Site) {
  const c = b.route
  const seam = c.length - c.distances[c.distances.findIndex((d) => d > c.length - 578)]
  const p = c.at(-seam)
  const f = new Frame(b, [p.x, 0, p.z], Math.atan2(p.dz, p.dx))
  const { offset, top } = quayProfile(p.z)
  const out = -1.5,
    right = -11.76,
    left = -offset - 14.45,
    n = 4,
    bay = (right - left) / n
  let foot = Infinity
  for (let i = 0; i <= n; i++) {
    const [x, , z] = f.p(out, 0, left + i * bay)
    foot = Math.min(foot, b.ground(x, z))
  }
  foot -= 0.4
  const mid = (left + right) / 2,
    w = right - left
  f.box(out + 0.22, (foot + top) / 2, mid, 0.4, top - foot, w, 0x8b867c)
  for (let i = 0; i < n; i++) {
    const a = left + i * bay,
      z = a + bay
    b.quad(
      f.p(out, foot, a),
      f.p(out, foot, z),
      f.p(out, top - 0.22, z),
      f.p(out, top - 0.22, a),
      0xa5a39e,
      print.stone,
      0.7,
    )
  }
  for (let i = 0; i <= n; i++) {
    const z = clamp(left + i * bay, left + 0.33, right - 0.33)
    f.box(out + 0.05, (foot + top) / 2, z, 0.34, top - foot, 0.67, 0x887f73)
    f.box(out + 0.15, top + 0.44, z, 0.66, 0.88, 0.67, 0x958e83)
  }
  f.box(out + 0.13, top - 0.14, mid, 0.44, 0.17, w, 0xb7b2a5)
  f.box(out + 0.19, top + 0.4, mid, 0.42, 0.82, w, 0x958e83)
  f.box(out + 0.18, top + 0.88, mid, 0.72, 0.17, w, 0xb7b2a5)
  // Returns along the existing steps and the rear edge, then the paving.
  for (const z of [right - 0.2, left + 0.2]) {
    const x = out / 2 + 0.2,
      d = -out - 0.4
    f.box(x, (foot + top + 0.8) / 2, z, d, top + 0.8 - foot, 0.4, 0x958e83)
    f.box(x, top + 0.88, z, d, 0.17, 0.5, 0xb7b2a5)
  }
  b.paving(
    f.p(out + 0.4, top - 0.012, left),
    f.p(0, top - 0.012, left),
    f.p(0, top - 0.012, right),
    f.p(out + 0.4, top - 0.012, right),
    0x8a867d,
    print.stone,
  )
  return { frame: f, inner: out + 0.52 }
}

/** Mast positions from OSM. The heads stay above the pools handed to the ride. */
function streetLamps(b: Site) {
  for (const [x, z] of [
    [109.5, -279.1],
    [106.1, -257.6],
    [103.6, -229.6],
  ]) {
    const f = new Frame(b, [x, street - 0.1, z], 0)
    const foot = Math.min(0, f.floor(0, 0)) - 0.2
    f.drum(0, foot, 0, 0.09, 8.4 - foot, 0x5c6b67, 6, 0.055)
    f.rod([0, 8.36, 0], [1.5, 8.5, 0], 0.04, 0x5c6b67)
    f.box(1.72, 8.49, 0, 0.76, 0.12, 0.27, 0x49544f)
    const [u, y, v] = f.p(1.72, 8.4, 0)
    b.lamps.push({ x: u, y, z: v })
  }
}

function markings(b: Site) {
  const rows = cuts(north, -286, [], 8)
  // Row divider of the car park and both edges of the cycle lane.
  for (const x of [77.9, 85.3, 88.2])
    for (let i = 1; i < rows.length; i++) {
      const p = (u: number, z: number): Point => [u, b.ground(u, z) + 0.06, z]
      const [z0, z1] = [rows[i - 1], rows[i]]
      b.paving(p(x - 0.07, z0), p(x + 0.07, z0), p(x + 0.07, z1), p(x - 0.07, z1), 0xcfccc2)
    }
}

/** Stone ramp, brick quay wall and the way through to the Tonhalle. World
 * coordinates throughout, because both ends are surveyed independently of the ride. */
export function passage(b: Site) {
  slope(b)
  rampWall(b)
  brickWall(b)
  entrance(b)
  stairs(b)
  endWall(b)
  streetLamps(b)
  markings(b)
}
