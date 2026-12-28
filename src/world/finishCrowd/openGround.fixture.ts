import { crossings } from '../../eichkamp/footprint'
import { data } from '../../eichkamp/pavement'
import type { RouteId } from '../course'

type Point = readonly [x: number, z: number]

// Excerpt around both seams in the local metres of the courses.
// © OpenStreetMap contributors, ODbL 1.0. Way and node numbers are given in README.md.
/** Meadow between the path and the river wall in Golzheim, cut to 50 m on either side of the line. */
const meadow: readonly Point[] = [
  [-935.3, -2332.78],
  [-998.65, -2361.54],
  [-1002.15, -2353.27],
  [-910.04, -2314.34],
  [-907.61, -2320.09],
]
/** Lawn between Eichkampstraße and the bus loop. */
const island: readonly Point[] = [
  [684.72, 88.15],
  [663.17, 93.67],
  [661.12, 94.75],
  [657.26, 97.57],
  [654.91, 101.3],
  [654.13, 105.27],
  [655.27, 108.82],
  [657.38, 111.54],
  [660.4, 113.76],
  [663.23, 113.88],
  [665.83, 113.46],
]
type Obstacle = { name: string; line: readonly Point[]; clear: number }
/** What is really there and has no model, or none with its full extent. `clear` is the distance to a person. */
const obstacles: Partial<Record<RouteId, readonly Obstacle[]>> = {
  long: [
    {
      name: 'Rheinweg',
      line: [
        [-876.42, -2307.7],
        [-934.46, -2334.63],
        [-1011.42, -2369.21],
      ],
      clear: 2.6,
    },
    {
      name: 'Radweg Rotterdamer Straße',
      line: [
        [-996.29, -2370.62],
        [-929.92, -2340.64],
        [-876.42, -2316.17],
      ],
      clear: 1.85,
    },
    {
      name: 'Ufermauer',
      line: [
        [-1026.42, -2370.54],
        [-975.18, -2347.11],
        [-937.21, -2329.79],
        [-938.65, -2326.6],
      ],
      clear: 0.9,
    },
    {
      name: 'Ufermauer',
      line: [
        [-886.08, -2307.43],
        [-903.2, -2315.34],
        [-925.06, -2325.07],
        [-935.15, -2329.75],
        [-936.95, -2325.79],
      ],
      clear: 0.9,
    },
    {
      name: 'Uferpfad',
      line: [
        [-1013.61, -2364.08],
        [-984.09, -2350.72],
        [-981.43, -2347.41],
        [-976.08, -2343.53],
        [-960.95, -2336.58],
        [-950.84, -2331.39],
      ],
      clear: 1.5,
    },
    // Chestnuts of the avenue, on the river side.
    ...(
      [
        [-907.42, -2319.46],
        [-925.06, -2326.88],
        [-933.64, -2330.59],
        [-950.94, -2338.56],
        [-959.94, -2342.37],
        [-977.47, -2350.2],
        [-986.85, -2355.17],
      ] as const
    ).map((p) => ({ name: 'Kastanie', line: [p], clear: 1.1 })),
  ],
}

function inside(ring: readonly Point[], x: number, z: number) {
  let odd = false
  ring.forEach(([a, b], i) => {
    const [c, d] = ring[(i + 1) % ring.length]
    if (b > z !== d > z && x < a + ((c - a) * (z - b)) / (d - b)) odd = !odd
  })
  return odd
}

/** Distance to an open line, or to a single point. */
function distance(line: readonly Point[], x: number, z: number) {
  let least = Infinity
  line.forEach(([a, b], i) => {
    const [c, d] = line[i + 1] ?? line[i]
    const u = c - a,
      v = d - b
    const t = Math.min(1, Math.max(0, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)))
    least = Math.min(least, Math.hypot(x - a - t * u, z - b - t * v))
  })
  return least
}

const paved = [data.asphalt, data.sidewalk, data.mosaic].map(crossings)

/**
 * Unpaved ground on which somebody may stand beside the seam, from the surveyed outlines. Replaces the
 * strips of the verge and the limits of the forest there. Always false away from the seam.
 */
export function soil(id: RouteId, x: number, z: number) {
  if (id === 'havel')
    return (
      x >= 654 &&
      x <= 685 &&
      z >= 88 &&
      z <= 114 &&
      inside(island, x, z) &&
      !paved.some((surface) => surface(x, z))
    )
  return id === 'long' && x >= -1003 && x <= -907 && z >= -2362 && z <= -2314 && inside(meadow, x, z)
}
/** Name of the first real object that is too close to a person. */
export const obstacle = (id: RouteId, x: number, z: number) =>
  obstacles[id]?.find(({ line, clear }) => distance(line, x, z) < clear)?.name
