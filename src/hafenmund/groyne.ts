import { clamp, mix, seeded } from '../world/path'
import table from './groyne.csv?raw'
import { albedo, blend, mud, pale, wet, type Ground, type Point } from './profile'

/**
 * Metres between two vertices. The survey has one height per metre, so 1 is the finest useful step.
 * The course never comes closer than 266 m: one static level is enough, a near one would never show.
 */
export const density = { along: 3, across: 2 }

const [first, second] = table
  .split('#')
  .slice(1)
  .map((part) =>
    part
      .trim()
      .split('\n')
      .slice(1)
      .map((row) => row.split(',').map(Number)),
  )

/** Pole on the head of the groyne: position and top above the river plane, from DOP and DOM1. */
export const beacon = { x: first[0][0], z: first[0][1], top: first[0][2] }

/** Stations from the beach to the head with heights in metres, one per metre from west to east. */
export const stations = second.map(([x, z, ...heights]) => ({
  x,
  z,
  heights: heights.map((h) => h / 100),
}))
const half = (stations[0].heights.length - 1) / 2
const last = stations[stations.length - 1]
const length = Math.hypot(last.x - stations[0].x, last.z - stations[0].z)
/** Unit vector from the beach to the head. */
const t = { x: (last.x - stations[0].x) / length, z: (last.z - stations[0].z) / length }

/** Surveyed height at a station, `across` metres east of the centre line. */
export const measured = (station: number, across: number) => stations[station].heights[across + half]

const toe = -1.1
/** Blocks stick out of the averaged survey by up to this much. */
const loose = 0.14

const steps = (end: number, step: number) => [
  ...Array.from({ length: Math.ceil(end / step) }, (_, i) => i * step),
  end,
]

/** Rows across the groyne, from its root below the beach to the submerged head. */
export function rows(ground: Ground, { along, across } = density): Point[][] {
  const columns = steps(2 * half, across).map((k) => k - half)
  return steps(stations.length - 1, along).map((i) => {
    const p = stations[i]
    const rand = seeded(Math.round(p.x * 31 + p.z * 17))
    rand()
    return columns.map((out): Point => {
      const x = p.x - t.z * out
      const z = p.z + t.x * out
      const height = measured(i, out)
      const land = Math.max(ground(x - 0.6, z), ground(x, z), ground(x + 0.6, z))
      // The model's beach is higher than the real one. A narrowing band of stones climbs over it.
      const body = i ? clamp((4 - Math.abs(out)) / 1.5, 0, 1) : 0
      const block = loose * rand() * clamp((height - toe) / 0.5, 0, 1)
      const edge = Math.abs(out) === half || i === stations.length - 1
      const y = Math.max(edge ? toe : Math.max(height + block, toe), land + mix(-0.3, 0.25, body))
      // The photo shows a dark hem of 0.3 m above the river, pale stones above it.
      const dry = clamp((y + 0.05) / 0.25, 0, 1)
      const rgb = blend(blend(mud, wet, clamp((y + 0.5) / 0.4, 0, 1)), pale, dry)
      const tone = 0.86 + 0.28 * rand()
      return { x, y, z, out, rgb: [rgb[0] * tone, rgb[1] * tone, rgb[2] * tone] }
    })
  })
}

const concrete = albedo(0.42, 0.4, 0.37)
const paint = albedo(0.2, 0.06, 0.045)

/** Concrete base of 1.2 m and a tapering pole, both open below. Rings run anticlockwise from above. */
export function pole(): { ring: Point[]; top: boolean }[] {
  const ring = (radius: number, y: number, rgb: Point['rgb']): Point[] =>
    [0, 1, 2, 3].map((k) => {
      const angle = -(k + 0.5) * (Math.PI / 2)
      return {
        x: beacon.x + radius * Math.cos(angle),
        y,
        z: beacon.z + radius * Math.sin(angle),
        out: 0,
        rgb,
      }
    })
  return [
    { ring: ring(0.85, -0.3, concrete), top: false },
    { ring: ring(0.85, 0.3, concrete), top: true },
    { ring: ring(0.17, 0.3, paint), top: false },
    { ring: ring(0.09, beacon.top, paint), top: true },
  ]
}
