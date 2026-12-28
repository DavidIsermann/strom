import { clamp, mix, seeded } from '../world/path'
import table from './banks.csv?raw'

export type Ground = (x: number, z: number) => number
type RGB = readonly [number, number, number]
export interface Point {
  x: number
  y: number
  z: number
  /** Metres from the edge of the terrain, positive towards the water. */
  out: number
  rgb: RGB
}
export interface Station {
  x: number
  z: number
  /** Unit vector towards the water. */
  nx: number
  nz: number
  /** Distance from the edge to the water line. */
  water: number
  /** Pale stones reach this far inland. 0 on gravel. */
  stone: number
  /** Surveyed height at the edge. */
  height: number
  /** Room inland before the opposite bank. */
  inland: number
  /** 0 on loose stones, 1 on the sandy parts of the beach. */
  sand: number
}

const tables = table
  .split('#')
  .slice(1)
  .map((part) =>
    part
      .trim()
      .split('\n')
      .slice(1)
      .map((row) => row.split(',').map((n) => Number(n) / 10)),
  )

const trace = (rows: number[][]) =>
  rows.map(([x, z, water, stone, height, inland, sand], i): Station => {
    const a = rows[Math.max(0, i - 2)]
    const b = rows[Math.min(rows.length - 1, i + 2)]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    return {
      x,
      z,
      nx: (b[1] - a[1]) / length,
      nz: (a[0] - b[0]) / length,
      water,
      stone,
      height,
      inland,
      sand,
    }
  })

const [mole, head, strand] = tables
/** Both banks in metres, land on the left. */
export const banks: Station[][] = [mole, head].map(trace)
/** The low Lausward together with the sand west of it. */
export const beach = trace([...strand, ...mole])

export type Shape = 'wall' | 'shelf'

/**
 * Riprap up a steep edge, a low shelf of gravel and stones on a natural bank, or null where the
 * terrain does not have land and deep water in the places the stations expect.
 */
export function shape(bank: Station[], ground: Ground): Shape | null {
  const share = (test: (at: (out: number) => number) => boolean) =>
    bank.filter(({ x, z, nx, nz }) => test((out) => ground(x + nx * out, z + nz * out))).length /
    bank.length
  if (share((at) => at(3) < -1 && at(-3) > 3) > 0.95) return 'wall'
  // The end of the mole is only ten metres wide.
  if (share((at) => at(3) < -1 && at(-3) > 0.4 && at(-3) < 2) > 0.95) return 'shelf'
  return null
}

// Linear albedo of the finished bank. The stone pattern in stones.ts averages 0.43.
export const albedo = (r: number, g: number, b: number): RGB => [r / 0.43, g / 0.43, b / 0.43]
export const mud = albedo(0.022, 0.025, 0.022)
export const wet = albedo(0.05, 0.053, 0.045)
const algae = albedo(0.115, 0.116, 0.09)
export const pale = albedo(0.25, 0.232, 0.194)
const scrub = albedo(0.108, 0.124, 0.058)
const drift = albedo(0.112, 0.101, 0.08)
const gravel = albedo(0.222, 0.2, 0.157)
const sand = albedo(0.3, 0.246, 0.164)
const damp = albedo(0.17, 0.135, 0.09)

export const blend = (a: RGB, b: RGB, t: number): RGB => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
]

type Plan = [out: number, y: number, rgb: RGB][]

/** Both ends run out over four stations: 12 m, but 47 m on the sand in the west. */
function strength(bank: Station[], index: number) {
  const end = clamp(Math.min(index, bank.length - 1 - index) / 4, 0, 1)
  return end * end * (3 - 2 * end)
}

/** Rows from the toe under water across the shore to a seam below the ground. */
export function section(bank: Station[], index: number, ground: Ground, kind: Shape): Point[] {
  return kind === 'wall' ? wall(bank, index, ground) : shelf(bank, index, ground)
}

function wall(bank: Station[], index: number, ground: Ground): Point[] {
  const p = bank[index]
  // Room for a slope up to 3.85 m where the survey shows a flat beach.
  const water = Math.max(p.water, 3.2)
  const stone = Math.max(p.stone, 2.5)
  const rand = seeded(Math.round(p.x * 31 + p.z * 17))
  rand()
  const at = (out: number) => ground(p.x + p.nx * out, p.z + p.nz * out)
  // Clear the metre cells and steep walls between two rows as well.
  const floor = (out: number) => Math.max(at(out - 0.6), at(out), at(out + 0.6))
  const crest = Math.max(floor(-1), 3)
  const line = (out: number) => (crest * (water - out)) / (water + 1)
  const upper = (out: number) => {
    // Overgrown slopes behind the stones, straight between the edge and the measured foot.
    const surveyed = p.height * clamp(1 - out / water, 0, 1)
    return Math.max(line(out), surveyed, floor(out) + 0.12)
  }
  const scale = p.inland / 9
  const damp = water - (0.62 * (water + 1)) / crest
  const plan: Plan = [
    [water + 2.2, -1.1, mud],
    [water + 0.25 * (rand() - 0.5), 0, wet],
    [damp, 0.62, algae],
    [damp * 0.52, upper(damp * 0.52), pale],
    [0, upper(0), pale],
    ...[-1.4, -3.4, -5, -6.6].map((out): [number, number, RGB] => [
      out * scale,
      floor(out * scale) + 0.16,
      pale,
    ]),
    // Two banks that meet on the mole share their seam. Elsewhere it dips below the ground.
    [-p.inland, at(-p.inland) + (scale < 0.97 ? 0.1 : -0.3), pale],
  ]
  const full = strength(bank, index)
  return plan.map(([out, y, rgb], row) => {
    const loose = row > 2 && row < plan.length - 1 ? 1 : 0
    const height = y + loose * 0.2 * rand()
    const spread = stone + 1.6 * (rand() - 0.5)
    const colour = blend(rgb, scrub, out < 0 ? clamp((-out - spread) / 1.5 + 0.5, 0, 1) : 0)
    const tone = 0.86 + 0.28 * rand()
    const reach = row < 5 ? mix(Math.min(0, out), out, full) : out
    return {
      x: p.x + p.nx * reach,
      z: p.z + p.nz * reach,
      y: mix(Math.min(y, at(reach) - 0.3), height, full),
      out: reach,
      rgb: [colour[0] * tone, colour[1] * tone, colour[2] * tone],
    }
  })
}

/** The river's edge wanders by up to 0.45 m on gravel. */
const wander = (x: number, z: number) =>
  0.6 * Math.sin(0.37 * x + 0.21 * z) + 0.4 * Math.sin(0.13 * x - 0.29 * z)

/** 0 on gravel, 1 on riprap. */
const rough = (p: Station) => clamp(p.stone / 2.5, 0, 1)

/** How often the stone pattern repeats. Gravel shows it at less than half the size. */
export const grain = (p: Station, kind: Shape) => (kind === 'wall' ? 1 : mix(2.4, 1, rough(p)))

function shelf(bank: Station[], index: number, ground: Ground): Point[] {
  const p = bank[index]
  const rand = seeded(Math.round(p.x * 31 + p.z * 17))
  rand()
  const at = (out: number) => ground(p.x + p.nx * out, p.z + p.nz * out)
  const floor = (out: number) => Math.max(at(out - 0.6), at(out), at(out + 0.6)) + 0.08
  const stony = rough(p)
  const wave = wander(p.x, p.z) * (1 - stony)
  const water = p.water + 0.45 * wave
  // The survey has stones at the river's level of that day, where the terrain dips to the water.
  const top = mix(0.36, p.height - 0.1, stony)
  const upper = (out: number) => Math.max(top * clamp((water - out) / (water + 0.8), 0, 1), floor(out))
  const reach = Math.min(mix(3.8 + 0.8 * wave, 6.6, stony), p.inland)
  const shade = (stones: RGB, loose: RGB) => blend(loose, stones, stony)
  const fine = (stones: RGB, grains: RGB) => blend(stones, grains, p.sand)
  // Vegetation starts behind the stones, but the end of the mole is bare.
  const turf = clamp((at(-7) - 1.25) / 0.3, 0, 1) * clamp((reach - p.stone) / 1.5 + 0.5, 0, 1)
  const plan: Plan = [
    [water + 2.2, -1.1, mud],
    [water, 0, wet],
    [0.45 * water, upper(0.45 * water), shade(algae, fine(drift, damp))],
    [-0.8, upper(-0.8), shade(pale, fine(gravel, blend(damp, sand, 0.6)))],
    [-0.55 * reach, upper(-0.55 * reach), shade(pale, fine(blend(gravel, sand, 0.4), sand))],
    // Stones cover the whole end of the mole. Elsewhere the seam dips below the ground.
    [
      -reach,
      at(-reach) + (reach < p.inland ? -0.12 : 0.06),
      blend(shade(pale, sand), scrub, turf * stony),
    ],
  ]
  const full = strength(bank, index)
  return plan.map(([out, y, rgb], row) => {
    const loose = row > 1 && row < plan.length - 1 ? mix(0.04, 0.16, stony) * rand() : 0
    const tone = 1 + mix(0.14, 0.28, stony) * (rand() - 0.5)
    const x = p.x + p.nx * out
    const z = p.z + p.nz * out
    return {
      x,
      z,
      y: mix(Math.min(y, at(out) - 0.3), y + loose, full),
      out,
      rgb: [rgb[0] * tone, rgb[1] * tone, rgb[2] * tone],
    }
  })
}
