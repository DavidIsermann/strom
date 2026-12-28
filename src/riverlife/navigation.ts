export type Point = { x: number; y: number; z: number }
export type River = {
  eastBank: Point[]
  westBank: Point[]
  route: Point[]
  bridges: { name: string; points: Point[]; pylons: Point[] }[]
}

type Position = Pick<Point, 'x' | 'z'>
export const distance = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.z - b.z)

// One ship per direction per return trip of the Langst ferry. Use the same
// simulation clock in both renderers, including after a seek or a lap change.
export const ferryCycle = 336
export const ferryDwell = 64
export const ferryStation = { x: -3025, z: -7550 }
export function isNorthern({ bridges }: River) {
  return bridges.some((bridge) => bridge.name === 'Rheinbrücke Uerdingen')
}

function interpolate(a: Position, b: Position, t: number) {
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }
}

function resample(points: Position[], interval: number) {
  const result = [points[0]]
  let next = interval
  for (let i = 1; i < points.length; i++) {
    const length = distance(points[i - 1], points[i])
    while (next <= length) {
      result.push(interpolate(points[i - 1], points[i], next / length))
      next += interval
    }
    next -= length
  }
  return result
}

const step = 4

/**
 * Both lines run upstream, smoothed in metres. Shift the downstream lane
 * towards the old town and the upstream lane towards the central opening
 * at the crossing with two pairs of pylons.
 */
export function fairway(river: River, upstream: boolean) {
  const { eastBank, westBank, route, bridges } = river
  const long = isNorthern(river)
  const north = bridges.find((b) => b.pylons.length === 4)?.pylons[0]
  const guide = eastBank.map((east, i) => {
    // Both northern bridges have ample room either side of the centre.
    // Keep away from the piers, harbour entrance and ferry approaches.
    if (long) return interpolate(east, westBank[i], upstream ? 0.61 : 0.35)
    const centre = interpolate(east, westBank[i], 0.5)
    const atNorth = north ? Math.exp(-((distance(centre, north) / 420) ** 2)) : 0
    const oldTown = route.length ? Math.exp(-((distance(east, route[0]) / 300) ** 2)) : 0
    const fraction = upstream ? 0.55 - 0.1 * atNorth : 0.26 - 0.1 * oldTown
    return interpolate(east, westBank[i], fraction)
  })

  const samples = resample(guide, step)
  const weights = Array.from({ length: 36 }, (_, i) => Math.exp(-0.5 * ((i * step) / 46) ** 2))
  const smooth = samples.map((_, i) => {
    let x = 0,
      z = 0,
      sum = 0
    for (let j = Math.max(0, i - 35); j <= Math.min(samples.length - 1, i + 35); j++) {
      const weight = weights[Math.abs(j - i)]
      x += samples[j].x * weight
      z += samples[j].z * weight
      sum += weight
    }
    return { x: x / sum, z: z / sum }
  })
  const line = resample(smooth, step)
  const length = (line.length - 1) * step
  let start = 0
  const reference = long ? ferryStation : route[0]
  if (reference) {
    for (let i = 1; i < line.length; i++) {
      if (distance(line[i], reference) < distance(line[start], reference)) start = i
    }
  }

  function point(s: number) {
    const f = Math.max(0, Math.min(length, s)) / step
    const i = Math.min(line.length - 2, Math.floor(f))
    return interpolate(line[i], line[i + 1], f - i)
  }

  function pose(s: number, hullLength: number) {
    const span = (upstream ? 1 : -1) * hullLength * 0.42
    const bow = point(s + span)
    const stern = point(s - span)
    return { ...point(s), yaw: Math.atan2(bow.x - stern.x, bow.z - stern.z) }
  }
  return { length, start: start * step, pose }
}
