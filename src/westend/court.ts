import { clamp, mix } from '../world/path'
import type { Yard } from './gardens'
import type { Batch, Front } from './geometry'
import { brick, iron, lantern, paving, spray, stone } from './material'

/** The one garage court of the officers' estate that is built after the
 * surveyed site. All positions are metres along (u) and behind (v) the
 * frontage at station 17470. See README.md for sources and estimates. */
export const site = 17470

// Kerb crossing and the two garages: Berlin street survey and LoD2. The
// bend follows the grey paving in the 2025 orthophoto.
const drive = [
  [-1.49, 53.75, 57.918],
  [0, 53.9, 57.75],
  [3, 54.35, 57.65],
  [5.2, 54.9, 57.9],
  [8, 55.65, 59.5],
  [11, 56.55, 61.6],
  [13, 57.15, 63.2],
  [14.4, 57.45, 64.25],
  [18.66, 57.45, 64.25],
]
const columns = [0, 0.189, 0.35, 0.51, 0.675, 0.84, 1]
// Sampled edge of the Eichkamp sidewalk, x/z in the shared Berlin frame.
const kerbs = [
  [-1178.7375, -1862.2375],
  [-1175.375, -1862.575],
  [-1172.0125, -1862.9125],
]
const walkKerb = [-116527.5, -186358.75, -116190, -186392.5]
// Straight walk beside the gable, in the centimetre format of plots.json.
// The door itself is on the end wall.
const walk = [6575, 130, 1156, 150.6, 150.7, 3618, 0, ...walkKerb, ...walkKerb]

// LoD2 end wall and street front of the right-hand house, front of the left
// one. The facade shader divides them into bays (width) and floors (height).
const gable = { u: 66.584, v: 11.577, end: 19.067, sill: 36.18, bay: 3.745, floor: 2.593 }
const facades = [
  { from: 66.584, bay: 2.62, count: 3, v: 11.58, sill: gable.sill, floor: gable.floor },
  { from: 52.86 - 2 * 3.163, bay: 3.163, count: 2, v: 11.55, sill: 36.32, floor: 2.93 },
]
const garages = [
  { from: 57.335, to: 60.848, v: 18.655, sill: 36.3 },
  { from: 60.848, to: 64.338, v: 18.715, sill: 36.1 },
]

const clinker = 0xa35a42,
  coping = 0xb7ae9d,
  plaster = 0xdedbcf,
  green = 0x33584c,
  gutter = 0x6d7472,
  granite = 0xa79e8e,
  slab = 0xaaa498

export type Plan = { beds: number[][]; gates: number[][] }

/** Replace the invented driveway, which ended on a lawn below two windows,
 * and close the frontage up to the surveyed openings. */
export function openCourt({ beds, gates }: Plan): Plan {
  return {
    beds: [
      ...beds.filter(([l, r]) => r <= 4223 || l >= 7717),
      [4223, 5338, 480],
      [5828, 6470, 320],
      [6678, 7717, 320],
    ],
    // A sill of zero marks a driveway.
    gates: [...gates.filter((gate) => gate[5] !== 0), walk],
  }
}
/** Position of the court itself for the order along the street. */
export const centre = 60

/** Low planting between the rider and the court. */
export function overlooked(l: number, r: number) {
  return r > 28 && l < 66
}

function edges(v: number) {
  let i = 1
  while (i < drive.length - 1 && drive[i][0] < v) i++
  const a = drive[i - 1],
    b = drive[i]
  const t = clamp((v - a[0]) / (b[0] - a[0]), 0, 1)
  return [mix(a[1], b[1], t), mix(a[2], b[2], t)]
}

// Fit to the highest nearby ground, so a cell never dips below a ridge
// of the metre grid between its own corners.
function bed(f: Front, u: number, v: number) {
  let y = -Infinity
  for (const du of [-0.55, 0, 0.55])
    for (const dv of [-0.4, 0, 0.4]) y = Math.max(y, f.floor(u + du, v + dv))
  return y + 0.055
}

function kerbLevel(f: Front, u: number) {
  const [x] = f.point(u, 0, drive[0][0])
  const i = x < kerbs[1][0] ? 0 : 1
  const [a, b] = [kerbs[i], kerbs[i + 1]]
  const t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1)
  return mix(f.ground(a[0], a[1]), f.ground(b[0], b[1]), t) + 0.236
}

/** Rows of [u, height, v] from the granite kerb to the garage doors. */
export function courtSurface(f: Front) {
  const first = drive[0][0],
    last = drive[drive.length - 1][0]
  const n = 28
  return Array.from({ length: n + 1 }, (_, i) => {
    const v = mix(first, last, i / n)
    const [l, r] = edges(v)
    return columns.map((t) => {
      const u = mix(l, r, t)
      if (i === 0) return [u, kerbLevel(f, u), v]
      // Leave the pavement level, then join the rising ground at v = 3.
      const [a, b] = edges(3)
      const start = kerbLevel(f, mix(drive[0][1], drive[0][2], t))
      const ramp = v < 3 ? mix(start, bed(f, mix(a, b, t), 3), (v - first) / (3 - first)) : -Infinity
      return [u, Math.max(bed(f, u, v), ramp), v]
    })
  })
}

function surface({ f, body, close }: Yard) {
  const rows = courtSurface(f)
  const at = ([u, y, v]: number[], du = 0, dy = 0) => f.point(u + du, y + dy, v)
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1],
      b = rows[i]
    for (let j = 1; j < columns.length; j++)
      body.quad(at(a[j - 1]), at(a[j]), at(b[j]), at(b[j - 1]), slab, paving, 0.5, 0.5)
    for (const [k, out] of [
      [0, -0.11],
      [columns.length - 1, 0.11],
    ]) {
      const p = a[k],
        q = b[k]
      const low = Math.min(f.floor(p[0] + out, p[2]), f.floor(q[0] + out, q[2]), p[1], q[1]) - 0.3
      // Let the raised edging fade out at the sidewalk.
      const h = i === 1 ? 0.004 : 0.05
      body.quad(at(p, 0, h), at(p, out, h), at(q, out, 0.05), at(q, 0, 0.05), granite)
      body.quad(
        f.point(p[0] + out, low, p[2]),
        f.point(q[0] + out, low, q[2]),
        at(q, out, 0.05),
        at(p, out, h),
        granite,
        stone,
        1,
        1,
        0.5,
      )
      close.quad(at(p), at(q), at(q, 0, 0.05), at(p, 0, h), granite, stone, 1, 1, 0.7)
    }
  }
  // Channel across the foot of the garage doors.
  const foot = rows[rows.length - 1]
  const [l, r] = [foot[0], foot[columns.length - 1]]
  const high = Math.max(...foot.map((p) => p[1]))
  close.box(l[0] + 0.05, r[0] - 0.05, 18.2, 18.34, high - 0.12, high + 0.012, 0x4b4f4d, stone)
  return high
}

function pier(f: Front, body: Batch, close: Batch, u: number, level: number) {
  const top = level + 1.12
  body.box(u - 0.2, u + 0.2, -0.2, 0.2, f.floor(u) - 0.5, top, clinker, brick)
  body.box(u - 0.235, u + 0.235, -0.235, 0.235, top, top + 0.075, coping)
  close.box(u - 0.212, u + 0.212, -0.212, 0.212, top - 0.084, top - 0.052, 0x81786b)
}

// Two up-and-over doors. The recessed solid stays within both LoD2 garages
// and stands in for them where only the simplified buildings are available.
function garageDoors({ body, close }: Yard, level: number) {
  body.box(57.45, 64.24, 18.86, 24.2, level - 0.6, 38.2, clinker, brick)
  for (const { from, to, v, sill } of garages) {
    const u = (from + to) / 2,
      top = sill + 2.13
    const foot = level - 0.08
    body.box(u - 1.24, u + 1.24, v - 0.05, v + 0.21, foot, top, green, stone, true)
    for (const x of [u - 1.29, u + 1.29])
      body.box(x - 0.06, x + 0.06, v - 0.1, v + 0.21, foot, top, plaster, stone, true)
    body.box(u - 1.41, u + 1.41, v - 0.13, v + 0.21, top, top + 0.13, coping, stone, true)
    for (let i = 1; i < 6; i++) {
      const y = mix(level, top, i / 6)
      close.box(u - 1.22, u + 1.22, v - 0.066, v - 0.05, y - 0.012, y + 0.012, 0x24443a, stone, true)
    }
    close.box(u - 0.09, u + 0.09, v - 0.085, v - 0.05, level + 0.92, level + 0.955, gutter)
  }
}

// Rendered walls tie the garages to both houses and screen the rear gardens.
function screens({ f, body, close }: Yard) {
  const wall = (l: number, r: number, v: number) => {
    const low = Math.min(f.floor(l, v), f.floor(r, v)) - 0.4
    const top = Math.max(f.floor(l, v), f.floor(r, v)) + 1.86
    body.box(l, r, v - 0.12, v + 0.12, low, top, plaster)
    body.box(l, r, v - 0.16, v + 0.16, top, top + 0.06, coping, stone, true)
    return top
  }
  wall(52.88, 57.32, 18.82)
  const v = 18.88
  const top = wall(65.62, 66.555, v)
  wall(64.36, 64.6, v)
  const foot = Math.max(f.floor(64.6, v), f.floor(65.62, v)) + 0.06
  body.quad(
    f.point(64.62, foot, v),
    f.point(65.6, foot, v),
    f.point(65.6, top - 0.1, v),
    f.point(64.62, top - 0.1, v),
    0x3b514e,
    iron,
    1,
    1,
  )
  for (const u of [64.63, 65.59])
    close.box(u - 0.02, u + 0.02, v - 0.03, v + 0.03, foot, top - 0.1, 0x3b514e)
}

/** Clinker entrance wall, recessed door and flat canopy on two steel posts. */
function porch({ f, body, close }: Yard) {
  const { u, sill } = gable
  const ground = Math.max(
    ...[64.3, 65.4, 66.5].flatMap((x) => [11.6, 13.4, 15.3].map((v) => f.floor(x, v))),
  )
  const level = Math.max(sill - 0.07, ground + 0.045)
  const front = u - 0.2
  body.box(64.28, u + 0.02, 11.57, 15.36, ground - 0.55, level, granite, paving)
  close.box(64.25, 64.33, 11.55, 15.38, level - 0.035, level + 0.006, 0xcac1b2)

  const head = sill + 2.16,
    top = sill + 2.42
  // The two cheeks and the lintel cover the complete painted ground-floor
  // window, including its shutters, behind the new entrance.
  body.box(front, u + 0.03, 11.8, 12.35, level - 0.2, top, clinker, brick)
  body.box(front, u + 0.03, 13.45, 15.04, level - 0.2, top, clinker, brick)
  body.box(front, u + 0.03, 12.35, 13.45, head, top, clinker, brick, true)
  body.box(u - 0.1, u + 0.03, 12.35, 13.45, level, head, green, stone, true)
  close.box(u - 0.27, front, 12.33, 13.47, level, level + 0.075, 0xcac1b2)
  close.box(u - 0.115, u - 0.1, 12.42, 12.47, level + 0.98, level + 1.13, 0x9b7750, stone, true)
  for (let i = 0; i < 3; i++) {
    const y = level + 1.32 + i * 0.25
    close.box(u - 0.108, u - 0.1, 12.72, 13.08, y, y + 0.15, 0x68726c, lantern, true)
  }
  for (const y of [level + 0.12, level + 0.66])
    close.box(u - 0.112, u - 0.1, 12.58, 13.22, y, y + 0.44, 0x2b4d42, stone, true)
  // Narrow cloakroom window beside the door.
  body.box(front - 0.012, front, 13.85, 14.6, sill + 0.95, sill + 2, green, stone, true)
  body.box(front - 0.02, front - 0.012, 13.91, 14.54, sill + 1.01, sill + 1.94, 0x35424a, stone, true)
  close.box(front - 0.032, front - 0.02, 14.205, 14.245, sill + 1.01, sill + 1.94, green, stone, true)
  close.box(front - 0.09, front, 13.79, 14.66, sill + 0.88, sill + 0.95, coping, stone, true)

  const roof = sill + 2.46
  body.box(64.82, u + 0.03, 11.6, 15.4, roof, roof + 0.13, 0x4a4b47, stone, true)
  close.box(64.79, u, 11.57, 15.43, roof + 0.13, roof + 0.155, gutter, stone, true)
  for (const v of [11.74, 15.24])
    body.box(64.92, 64.98, v - 0.03, v + 0.03, level, roof, 0x3b514e, stone, true)
  close.box(65.55, 65.85, 12.75, 13.05, roof - 0.06, roof, 0xf5dfb0, lantern, true)

  // Clipped shrub in a square tub at the open end of the canopy.
  const tub = level + 0.4
  close.box(64.42, 64.8, 14.75, 15.13, level, tub, 0x77736a)
  for (const [du, dv] of [
    [0.27, 0.12],
    [-0.12, 0.27],
  ])
    close.quad(
      f.point(64.61 - du, tub - 0.05, 14.94 - dv),
      f.point(64.61 + du, tub - 0.05, 14.94 + dv),
      f.point(64.61 + du, tub + 0.62, 14.94 + dv),
      f.point(64.61 - du, tub + 0.62, 14.94 - dv),
      0x588332,
      spray,
      1,
      1,
      0.5,
    )
}

function plinth({ f, body }: Yard) {
  const { u, v, end, sill } = gable
  const top = sill + 0.33
  const low = Math.min(f.floor(u, v), f.floor(u, end), f.floor(74.4, v)) - 0.4
  body.box(u - 0.055, u + 0.02, 15.04, end, low, top, clinker, brick)
  body.box(u - 0.055, u + 0.02, v - 0.1, 11.8, low, top, clinker, brick)
  body.box(u + 0.02, 74.4, v - 0.1, v + 0.02, low, top, clinker, brick)
}

// Give the painted shutters and stone sills their actual depth. The mask
// has 256 columns per bay, the lower edge of every pane is at 23.8 %.
function relief({ close }: Yard) {
  type Slab = (a: number, b: number, low: number, high: number, depth: number, color: number) => void
  const pane = (at: (t: number) => number, sill: number, floor: number, slab: Slab) => {
    for (const [a, b] of [
      [24, 74],
      [182, 232],
    ])
      slab(at(a / 256), at(b / 256), sill + 0.234 * floor, sill + 0.809 * floor, 0.045, green)
    slab(at(64 / 256), at(192 / 256), sill + 0.16 * floor, sill + 0.2 * floor, 0.1, coping)
  }
  for (const [bay, storey] of [
    [1, 0],
    [0, 1],
    [1, 1],
  ])
    pane(
      (t) => gable.v + gable.bay * (bay + t),
      gable.sill + storey * gable.floor,
      gable.floor,
      (a, b, low, high, depth, color) =>
        close.box(gable.u - depth, gable.u + 0.01, a, b, low, high, color, stone, true),
    )
  for (const { from, bay, count, v, sill, floor } of facades)
    for (let i = 0; i < 2 * count; i++)
      pane(
        (t) => from + bay * ((i % count) + t),
        sill + (i < count ? 0 : floor),
        floor,
        (a, b, low, high, depth, color) =>
          close.box(a, b, v - depth, v + 0.03, low, high, color, stone, true),
      )
  // Rainwater pipe at the street corner, from the eaves to the plinth.
  close.box(66.68, 66.77, gable.v - 0.11, gable.v - 0.02, gable.sill + 0.33, 42.2, gutter, stone, true)
}

/** The simplified terrain is flat here and goes with houses that have other
 * window axes. Only the surveyed bank tells both data sets apart. */
export function measured(f: Front) {
  return Math.abs(f.floor(50, 14) - 36.7) < 0.25
}

export function court(yard: Yard) {
  const { f, body, close } = yard
  const level = surface(yard)
  for (const u of [53.6, 58.05]) pier(f, body, close, u, bed(f, u, 0))
  garageDoors(yard, level)
  screens(yard)
  porch(yard)
  plinth(yard)
  if (measured(f)) relief(yard)
}
