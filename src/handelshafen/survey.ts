import type { Circuit } from '../world/course'
import { clamp, mix, offset, type Section } from '../world/path'

/**
 * Both footbridges at the Handelshafen, measured in the laser scan of NRW (2022) and in the
 * orthophoto of 2025. Metres of the scene, heights above its river plane (27.7 m above NHN).
 * Geobasis NRW, dl-de/zero-2-0. See README.md.
 */
export type Ground = (x: number, z: number) => number
export type Vec = readonly [x: number, y: number, z: number]
type Plan = readonly [x: number, z: number]

/** Axis of a bridge: s along it, t to the right of it. */
export class Axis {
  readonly dx: number
  readonly dz: number
  readonly length: number
  constructor(
    readonly from: Plan,
    to: Plan,
  ) {
    this.length = Math.hypot(to[0] - from[0], to[1] - from[1])
    this.dx = (to[0] - from[0]) / this.length
    this.dz = (to[1] - from[1]) / this.length
  }
  at(s: number, t: number, y: number): Vec {
    return [this.from[0] + this.dx * s - this.dz * t, y, this.from[1] + this.dz * s + this.dx * t]
  }
}

/** Harbour entrance bridge of 1992, from the Parlamentsufer to the Lausward. */
export const entrance = {
  axis: new Axis([-892.8, 1367.4], [-959.3, 1288.3]),
  /** Centre of the deck beside the axis, and half the distance between the railings. */
  centre: -0.34,
  half: 1.87,
  deck: (s: number) => Math.max(15.82, 16.325 - 0.00024 * (s - 52) ** 2),
  /** Tube axes: feet, crown and cross beams. t is measured from `centre`. */
  foot: [3.3, 99.4],
  footY: 15.3,
  footT: 2.79,
  crown: { s: 51.44, y: 36.16, t: 0.73 },
  tube: 0.625,
  ties: [27.3, 75],
  /** Outriggers of the four pairs of cables. */
  cables: [22.4, 41.4, 61.5, 80.8],
  cableT: 2.78,
  /** Viewing platforms at both ends as (s, t), open towards the ramp between the last two points. */
  east: [
    [1.5, 1.53],
    [1.4, 3.9],
    [-2.7, 4.1],
    [-3.3, 3.5],
    [-6.9, -0.2],
    [-4, -3.25],
    [1.4, -3.3],
    [1.5, -2.21],
  ] as Plan[],
  west: [
    [101.3, -2.21],
    [101.4, -4.3],
    [105.5, -4.4],
    [110, -0.5],
    [106.5, 3.2],
    [101.4, 3],
    [101.3, 1.53],
  ] as Plan[],
}

export interface Station {
  x: number
  z: number
  y: number
  /** Unit vector to the right in the direction of increasing `c`. */
  rx: number
  rz: number
  c: number
  half: number
}

interface Ramp {
  line: Plan[]
  /** Distance along the line, deck height. */
  profile: [c: number, y: number][]
  /** Distance along the line, half the width across the railings. */
  width: [c: number, half: number][]
  piers: number[]
}

/** Up from the Parlamentsufer. Three landings, the last one is the platform. */
export const east: Ramp = {
  line: [
    [-793.8, 1321.8],
    [-843.8, 1344.6],
    [-862.9, 1353.5],
    [-889, 1365.65],
  ],
  profile: [
    [0.8, 8.3],
    [53.2, 12.35],
    [56.6, 12.36],
    [74.6, 13.73],
    [77.6, 13.75],
    [104.6, 15.8],
  ],
  width: [
    [0, 1.12],
    [52.7, 1.2],
    [53.2, 1.62],
    [56.6, 1.62],
    [57.1, 1.18],
    [74.1, 1.22],
    [74.6, 1.62],
    [77.6, 1.62],
    [78.1, 1.24],
    [104.6, 1.86],
  ],
  piers: [34, 54.9, 76.1, 95],
}

/** Down through the wood on the Lausward. */
export const west: Ramp = {
  line: [
    [-962.6, 1290.2],
    [-965.9, 1290.9],
    [-990, 1293.7],
    [-1010, 1293.9],
    [-1029.9, 1294.3],
    [-1058.5, 1294.7],
  ],
  profile: [
    [0, 15.82],
    [2, 15.82],
    [26, 13.9],
    [29, 13.88],
    [46, 12.57],
    [49, 12.55],
    [66, 11.24],
    [69, 11.22],
    [95.8, 9.2],
  ],
  width: [
    [0, 1.6],
    [25.5, 1.25],
    [26, 1.6],
    [29, 1.6],
    [29.5, 1.2],
    [45.5, 1.2],
    [46, 1.6],
    [49, 1.6],
    [49.5, 1.2],
    [65.5, 1.2],
    [66, 1.6],
    [69, 1.6],
    [69.5, 1.2],
    [95.8, 1.15],
  ],
  piers: [6, 27.5, 47.5, 67.5, 84],
}

/** The Living Bridge of the inner harbour. t is measured from the axis. */
export const living = {
  axis: new Axis([-1093.6, 1629.9], [-1200.4, 1528.7]),
  deck: [
    [0, 8.38],
    [13, 8.72],
    [25, 9.27],
    [37, 9.74],
    [49, 10.11],
    [61, 10.36],
    [73, 10.49],
    [85, 10.54],
    [97, 10.43],
    [109, 10.24],
    [121, 9.92],
    [133, 9.51],
    [147.1, 8.95],
  ] as [number, number][],
  centre: -0.24,
  half: 5.65,
  /** Box girder. */
  girder: 2.42,
  pier: 109,
  /** Glazed part of the bridge house, eight metres beside the deck. */
  house: { s: [40.4, 55.4], t: [-23.8, -7.6], base: 4.2, top: 16.5 },
}

export function interpolate(line: readonly (readonly [number, number])[], at: number) {
  if (at <= line[0][0]) return line[0][1]
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]]
    if (at <= b[0]) return mix(a[1], b[1], (at - a[0]) / (b[0] - a[0]))
  }
  return line[line.length - 1][1]
}

/** Clear width beside the ridden line, measured to the axis of the ramp. */
export const verge = 6.45

/**
 * Places a point of the eastern ramp. The simplified route runs along the foot of the real
 * ramp for fifty metres. There the ramp moves sideways towards the river, everywhere else it
 * keeps its surveyed place.
 */
function beside(course: Circuit, [x, z]: Plan): { x: number; z: number; p: Section } {
  const p = course.at(course.project({ x, z }).distance, 4.4)
  const right = (z - p.z) * p.dx - (x - p.x) * p.dz
  if (right > verge + 1) return { x, z, p }
  // Smooth maximum of the real offset and the clear width.
  const blend = clamp((right - verge + 1) / 2, 0, 1)
  const q = offset(p, mix(verge, right, blend) + blend * (1 - blend))
  return { x: q.x, z: q.z, p }
}

export function stations(ramp: Ramp, course?: Circuit): Station[] {
  const { line, profile, width } = ramp
  const at: number[] = [0]
  for (let i = 1; i < line.length; i++)
    at.push(at[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))
  const [first, last] = [profile[0][0], profile[profile.length - 1][0]]
  const xs = line.map((p, i): [number, number] => [at[i], p[0]])
  const zs = line.map((p, i): [number, number] => [at[i], p[1]])
  // Every kink of plan, profile and width, and about three metres between them.
  const kinks = [
    ...new Set([first, ...at, ...profile.map((p) => p[0]), ...width.map((p) => p[0]), last]),
  ]
    .filter((c) => c >= first && c <= last)
    .sort((a, b) => a - b)
  const cs = kinks.flatMap((c, i) => {
    if (!i) return [c]
    const n = Math.max(1, Math.round((c - kinks[i - 1]) / 3))
    return Array.from({ length: n }, (_, k) => mix(kinks[i - 1], c, (k + 1) / n))
  })
  const points = cs.map((c) => {
    const p: Plan = [interpolate(xs, c), interpolate(zs, c)]
    return course ? beside(course, p) : { x: p[0], z: p[1] }
  })
  return points.map(({ x, z }, i) => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]]
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    return {
      x,
      z,
      c: cs[i],
      y: interpolate(profile, cs[i]),
      half: interpolate(width, cs[i]),
      rx: -(b.z - a.z) / length,
      rz: (b.x - a.x) / length,
    }
  })
}

const wet = (ground: Ground, axis: Axis, list: number[]) =>
  list.every((s) => {
    const [x, , z] = axis.at(s, 0, 0)
    return ground(x, z) < -0.5
  })
const dry = (ground: Ground, axis: Axis, list: number[]) =>
  list.every((s) => {
    const [x, , z] = axis.at(s, 0, 0)
    return ground(x, z) > 2.5
  })

/** The surveyed terrain has the harbour below each bridge. The simplified model has a meadow. */
export const fits = {
  entrance: (ground: Ground) =>
    wet(ground, entrance.axis, [28, 40, 52, 64, 74]) && dry(ground, entrance.axis, [2.6, 100.2]),
  living: (ground: Ground) =>
    wet(ground, living.axis, [12, 40, 70, 100, 124]) && dry(ground, living.axis, [0, 147]),
}
