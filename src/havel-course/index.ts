import { Path, offset, type XYZ } from '../world/path'
import { banks, bay, controls, decks, lake, places, roadStarts, splits, underpass } from './data'

export type Point = XYZ
export type RoadSection = { kind: 'krone' | 'chaussee' | 'urban'; from: number; to: number }

export function project(lat: number, lon: number, y = 0): Point {
  return { x: (lon - 13.25) * 67900, z: (52.49 - lat) * 111270, y }
}

export function waterLevelNHN(_z: number): number {
  return 29.38
}

// Periodic cubic B-spline, three samples per control interval. The generator
// fits the coefficients in 3D arc length and includes the right-hand offset.
function sample(i: number): Point {
  const j = Math.floor(i / 3)
  const t = (i % 3) / 3
  const u = 1 - t
  const n = controls.length
  const a = controls[(j - 1 + n) % n]
  const b = controls[j]
  const c = controls[(j + 1) % n]
  const d = controls[(j + 2) % n]
  const cubic = (k: 0 | 1 | 2) =>
    (u ** 3 * a[k] +
      (4 - 6 * t ** 2 + 3 * t ** 3) * b[k] +
      (4 - 6 * u ** 2 + 3 * u ** 3) * c[k] +
      t ** 3 * d[k]) /
    6
  return { x: cubic(0) / 100, z: cubic(1) / 100, y: cubic(2) / 1000 }
}

export const route: Point[] = Array.from({ length: controls.length * 3 }, (_, i) => sample(i))
export const segments = splits.map(([name, index]) => ({ name, index }))
const path = new Path(route)

const [forest, road, city] = roadStarts.map((index) => path.distances[index])
export const sections: RoadSection[] = [
  { kind: 'urban', from: 0, to: forest },
  { kind: 'krone', from: forest, to: road },
  { kind: 'chaussee', from: road, to: city },
  { kind: 'urban', from: city, to: path.length },
]

function interval([name, start, end]: [string, number, number]) {
  return { name, from: path.distances[start], to: path.distances[end] }
}

// Include two samples of approach at the cut banks on either side of the tracks.
export const spans = decks.map(([name, a, b]) => interval([name, a - 2, b + 2]))
export const underpasses = [interval(['Stößenseebrücke', ...underpass])]
export const bridges = decks.map(([name, start, end]) => ({
  name,
  points: route.slice(start, end + 1).map((_, i) => offset(path.at(path.distances[start + i]), -0.75)),
  pylons: [] as Point[],
}))
export const landmarks = places.map(([name, x, z, y]) => ({ name, point: { x, z, y } }))
export const westBank = banks.map(([x, z]) => ({ x, z, y: 0 }))
export const eastBank = banks.map(([, z, x]) => ({ x, z, y: 0 }))
export const basins: Point[][] = [lake, bay].map((ring) => ring.map(([x, z]) => ({ x, z, y: 0 })))
