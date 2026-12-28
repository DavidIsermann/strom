import { clamp, Path, type XYZ } from '../world/path'
import type { rhine } from './grid'

// Below the Rheinkniebrücke the surveyed promenade steps up by 2.4 m. The
// route climbs the same height on a gentle ramp, cut through that terrace.
// The bake clears the cut only close to the lane and blends back to the
// survey from there. This left a ridge under the outer slabs on the river
// side, up to 0.6 m high, and the lawn of the Parlamentsufer was draped over it.

/** Metres from the start of the lap, identical on city and north. */
export const cutting = { from: 956, to: 1044, ease: 12 }
/** Lateral metres right of the route. The retaining wall of the terrace stands
 * at 8 m. From 10 m on, the survey is already below the route again. */
const near = 3,
  far = 12
/** Bed below the route, as under the lane in tools/terrain/build.py. */
const bed = 0.16

/**
 * Take the leftover of the terrace down to the bed of the path, in place.
 * Only ever lowers the ground, so the river bank, the quay wall and the
 * embankment on the city side keep their surveyed heights.
 */
export function levelPromenade(heights: Int16Array, grid: typeof rhine, route: XYZ[]) {
  const { X, Z, W, H, stride } = grid
  const { from, to, ease } = cutting
  if (route.length < 2) return
  const lap = new Path(route)
  const first = lap.distances.findIndex((s) => s >= from - ease)
  const last = lap.distances.findIndex((s) => s >= to + ease)
  // Too short to reach the cutting at all.
  if (first < 0 || last < 0) return
  const points = route.slice(first, last + 1)
  const line = new Path(points, false)
  const start = lap.distances[first]
  const xs = points.map((p) => p.x),
    zs = points.map((p) => p.z)
  const x0 = Math.max(0, Math.floor(Math.min(...xs) - far - X)),
    x1 = Math.min(W, Math.ceil(Math.max(...xs) + far - X))
  const z0 = Math.max(0, Math.floor(Math.min(...zs) - far - Z)),
    z1 = Math.min(H, Math.ceil(Math.max(...zs) + far - Z))
  for (let j = z0; j <= z1; j++) {
    for (let i = x0; i <= x1; i++) {
      const x = i + X,
        z = j + Z
      const { distance, separation } = line.project({ x, z })
      if (separation < near || separation > far) continue
      const p = line.at(distance)
      if ((z - p.z) * p.dx < (x - p.x) * p.dz) continue
      const s = start + distance
      const outside = Math.max(from - s, s - to)
      if (outside >= ease) continue
      // Let the limit rise at both ends, so it fades out above the ground.
      const rise = clamp(outside / ease, 0, 1) ** 2
      const limit = Math.round(100 * (p.y - bed + rise))
      const k = i + stride * j
      if (heights[k] > limit) heights[k] = limit
    }
  }
}
