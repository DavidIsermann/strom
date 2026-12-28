import { circuit, crossings, northCircuit, places, shores, type Knot } from './data'

/** Local metres, with east = +x, south = +z and river level = y 0. */
export type Point = { x: number; z: number; y: number }

export function project(lat: number, lon: number, y = 0): Point {
  return { x: (lon - 6.77) * 69700, z: (51.23 - lat) * 111250, y }
}

function point([x, z, y]: Knot): Point {
  return { x, z, y }
}

function lerp(a: Point, b: Point, t: number): Point {
  return {
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    y: a.y + (b.y - a.y) * t,
  }
}

/** Uniform spacing in the horizontal plane, including the closing edge. */
function resample(loop: Point[], spacing: number): Point[] {
  const ends: number[] = []
  let length = 0
  for (const [i, a] of loop.entries()) {
    const b = loop[(i + 1) % loop.length]
    length += Math.hypot(b.x - a.x, b.z - a.z)
    ends.push(length)
  }
  const count = Math.round(length / spacing)
  let edge = 0
  return Array.from({ length: count }, (_, i) => {
    const s = i * length / count
    while (s > ends[edge]) edge++
    const start = ends[edge - 1] ?? 0
    return lerp(loop[edge], loop[(edge + 1) % loop.length], (s - start) / (ends[edge] - start))
  })
}

// Filter by travelled distance. The periodic kernel also smooths the seam.
// A wider vertical window rounds the grade transitions on the ramps.
function smooth(loop: Point[]): Point[] {
  const dense = resample(loop, 2)
  const kernel = Array.from({ length: 49 }, (_, i) => {
    const metres = (i - 24) * 2
    return {
      offset: i - 24,
      horizontal: Math.exp(-0.5 * (metres / 12) ** 2),
      vertical: Math.exp(-0.5 * (metres / 16) ** 2),
    }
  })
  const horizontalSum = kernel.reduce((sum, k) => sum + k.horizontal, 0)
  const verticalSum = kernel.reduce((sum, k) => sum + k.vertical, 0)
  return dense.map((_, i) => {
    let x = 0
    let z = 0
    let y = 0
    for (const { offset, horizontal, vertical } of kernel) {
      const p = dense[(i + offset + dense.length) % dense.length]
      x += p.x * horizontal
      z += p.z * horizontal
      y += p.y * vertical
    }
    return { x: x / horizontalSum, z: z / horizontalSum, y: y / verticalSum }
  })
}

function nearestIndex(points: Point[], target: Point): number {
  let nearest = 0
  let best = Infinity
  for (const [i, p] of points.entries()) {
    const distance = (p.x - target.x) ** 2 + (p.z - target.z) ** 2 + (p.y - target.y) ** 2
    if (distance < best) {
      nearest = i
      best = distance
    }
  }
  return nearest
}

function buildCircuit(knots: Knot[]) {
  const route = resample(smooth(knots.map(point)), 4)
  const segments = knots.flatMap((knot) => {
    const name = knot[3]
    return name ? [{ name, index: nearestIndex(route, point(knot)) }] : []
  })
  return { route, segments }
}

/** The first point doubles as the finish and is not repeated at the end. */
export const { route, segments } = buildCircuit(circuit)

/** Optional Lörick loop. Its section indices only apply to northRoute. */
export const { route: northRoute, segments: northSegments } = /* @__PURE__ */ buildCircuit(northCircuit)

// Chaikin subdivision preserves both endpoints. Applying the same cuts to
// either bank keeps corresponding east/west vertices on one river section.
function roundCorners(points: Point[], iterations: number): Point[] {
  for (let pass = 0; pass < iterations; pass++) {
    const next = [points[0]]
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]
      const b = points[i]
      next.push(lerp(a, b, 0.25), lerp(a, b, 0.75))
    }
    next.push(points[points.length - 1])
    points = next
  }
  return points
}

/** Paired from downstream to upstream. The river bends west at the harbour. */
export const westBank = roundCorners(shores.map(([x, z]) => ({ x, z, y: 0 })), 3)
export const eastBank = roundCorners(shores.map(([, , x, z]) => ({ x, z, y: 0 })), 3)

export const bridges = crossings.map(({ name, axis, towers }) => ({
  name,
  points: roundCorners(axis.map(point), 2),
  pylons: towers.map(point),
}))

export const landmarks = places.map(([name, x, z, y]) => ({ name, point: { x, z, y } }))
