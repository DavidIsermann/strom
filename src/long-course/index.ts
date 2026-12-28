import { Path, mix, offset, tangent, type XYZ } from '../world/path'
import { approach, circuit, crossings, places, turn, type Knot } from './data'
import { banks, harbour } from './water'

export type Point = XYZ

/** Same local metric frame as the city courses. */
export function project(lat: number, lon: number, y = 0): Point {
  return { x: (lon - 6.77) * 69700, z: (51.23 - lat) * 111250, y }
}

// Smoothed low-water datum in metres NHN from Rhine DGM sections.
// The simulated water stays at zero. Apply this correction once to new terrain.
export const waterProfile: readonly (readonly [north: number, nhn: number])[] = [
  [2300, 27.7],
  [3650, 27.2],
  [5400, 26.6],
  [7600, 26],
  [9500, 25.9],
  [11000, 25.2],
  [11700, 25],
  [12500, 23.9],
  [13300, 23.4],
]

export function waterLevelNHN(z: number): number {
  const d = -z
  if (d <= waterProfile[0][0]) return waterProfile[0][1]
  for (let i = 1; i < waterProfile.length; i++) {
    const [a, h] = waterProfile[i - 1]
    const [b, k] = waterProfile[i]
    if (d <= b) return mix(h, k, (d - a) / (b - a))
  }
  return waterProfile[waterProfile.length - 1][1]
}

const point = ([x, z, y]: Knot): Point => ({ x, z, y })

export const laneOffset = 1.4

/** The same surveyed dike axis is ridden in both directions. */
function lane(axis: Point[]): Point[] {
  return axis.map((p, i) => {
    const direction = tangent(axis[i - 1] ?? p, axis[i + 1] ?? p)
    return offset({ ...p, ...direction, distance: 0 }, laneOffset)
  })
}

// Periodic smoothing in travelled metres also covers the timing line.
function smooth(points: Point[]): Point[] {
  const kernel = Array.from({ length: 71 }, (_, i) => {
    const d = (i - 35) * 2
    return {
      shift: i - 35,
      plane: Math.exp(-0.5 * (d / 16) ** 2),
      height: Math.exp(-0.5 * (d / 23) ** 2),
    }
  })
  const planar = kernel.reduce((v, k) => v + k.plane, 0)
  const vertical = kernel.reduce((v, k) => v + k.height, 0)
  return points.map((_, i) => {
    let x = 0,
      z = 0,
      y = 0
    for (const { shift, plane, height } of kernel) {
      const p = points[(i + shift + points.length) % points.length]
      x += p.x * plane
      z += p.z * plane
      y += p.y * height
    }
    return { x: x / planar, z: z / planar, y: y / vertical }
  })
}

function sample(path: Path, spacing: number): Point[] {
  const count = Math.round(path.length / spacing)
  return Array.from({ length: count }, (_, i) => path.position((i * path.length) / count))
}

function build() {
  const axis = approach.map(point)
  const out = lane(axis)
  const back = lane([...axis].reverse())
  const knots = [...out, ...circuit.map(point), ...back, ...turn.map(point)]
  const source = new Path(knots)
  const rounded = new Path(smooth(sample(source, 2)))
  const route = sample(rounded, 4)
  const path = new Path(route)

  // Carry indices through the two resamplings. A nearest x/z search would
  // confuse carriageways and bridge levels at the Lohausen interchange.
  function indexAt(knot: number) {
    const dense = Math.round((source.distances[knot] * rounded.points.length) / source.length)
    return Math.round((rounded.distances[dense] * route.length) / rounded.length)
  }
  const metres = (i: number) => path.distances[indexAt(i)]
  const startBack = out.length + circuit.length
  const shared = [
    { from: 0, to: metres(out.length - 1) },
    { from: metres(startBack), to: metres(startBack + back.length - 1) },
  ]
  const sharedAxis = route
    .slice(0, indexAt(out.length - 1) + 1)
    .map((_, i) => offset(path.at(path.distances[i]), -laneOffset))

  const segments: { name: string; index: number }[] = []
  function mark(i: number, name?: string) {
    if (name) segments.push({ name, index: indexAt(i) })
  }
  approach.forEach((p, i) => mark(i, p[3]))
  circuit.forEach((p, i) => mark(out.length + i, p[3]))
  back.forEach((_, i) => {
    const label = approach[back.length - 1 - i][3]
    if (label && i < back.length - 1) mark(startBack + i, label)
  })
  turn.forEach((p, i) => mark(startBack + back.length + i, p[3]))

  function station([x, z]: [number, number]) {
    const i = circuit.findIndex(([a, b]) => a === x && b === z)
    if (i < 0) throw new RangeError('Brückenrampe fehlt im Kurs')
    return metres(out.length + i)
  }
  const spans = crossings.map(({ name, start, end }) => ({
    name,
    from: station(start),
    to: station(end),
  }))
  return { route, shared, sharedAxis, segments, spans }
}

/** One closed lap. Intervals use metres along the final three-dimensional polyline. */
export const { route, segments, spans, shared, sharedAxis } = build()

/** One pass of Chaikin subdivision, with identical cuts on both banks. */
function shore(side: 0 | 2): Point[] {
  const points = banks.map((row) => ({ x: row[side], z: row[side + 1], y: 0 }))
  const result = [points[0]]
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    for (const t of [0.25, 0.75]) result.push({ x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), y: 0 })
  }
  result.push(points[points.length - 1])
  return result
}

export const westBank = shore(0)
export const eastBank = shore(2)
export const basins: Point[][] = [harbour.map(([x, z]) => ({ x, z, y: 0 }))]
export const bridges = crossings.map(({ name, axis, towers }) => ({
  name,
  points: axis.map(point),
  pylons: towers.map(point),
}))
export const landmarks = places.map(([name, x, z, y]) => ({ name, point: { x, z, y } }))
