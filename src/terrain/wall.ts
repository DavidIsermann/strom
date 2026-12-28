import { gaugePoint, quayRange } from '../quayside/sections'
import { clamp, horizontal, mix, Path, type XYZ } from '../world/path'
import type { rhine } from './grid'

// The DGM rises behind the wall, but the diagonal of a one-metre cell can
// carry that rise across the face. The lower paving rests on a 16 cm bed.
const diagonal = Math.SQRT2
const bed = 0.16
// At the northern approach the surveyed embankment starts on the apron.
const apron = 3

/** Cut the decoded grid before both ground sampling and mesh refinement.
 * The upper promenade covers the rise on the city side of the wall. */
export function cutWall(heights: Int16Array, grid: typeof rhine, wall: XYZ[]) {
  const { X, Z, W, H, stride } = grid
  for (let i = 1; i < wall.length; i++) {
    const a = wall[i - 1], b = wall[i]
    const dx = b.x - a.x, dz = b.z - a.z
    const lengthSq = dx * dx + dz * dz
    if (!lengthSq) continue
    const x0 = Math.max(X, Math.ceil(Math.min(a.x, b.x) - apron))
    const x1 = Math.min(X + W, Math.floor(Math.max(a.x, b.x) + apron))
    const z0 = Math.max(Z, Math.ceil(Math.min(a.z, b.z) - apron))
    const z1 = Math.min(Z + H, Math.floor(Math.max(a.z, b.z) + apron))
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const u = x - a.x, v = z - a.z
        const t = clamp((u * dx + v * dz) / lengthSq, 0, 1)
        const d2 = (u - t * dx) ** 2 + (v - t * dz) ** 2
        const citySide = u * dz > v * dx
        if (d2 > (citySide ? diagonal : apron) ** 2) continue
        const k = x - X + (z - Z) * stride
        const limit = Math.round(100 * (mix(a.y, b.y, t) - bed))
        if (heights[k] > limit) heights[k] = limit
      }
    }
  }
}

/** The quay is visible only from part of the lap. Include both ends of
 * every segment that could enter its visibility disc. Distance to a wall
 * station is convex along a segment, so an endpoint bounds the entire ride. */
export function wallReach(route: XYZ[]) {
  const centre = gaugePoint(new Path(route))
  let longest = 0
  for (let i = 0; i < route.length; i++) {
    longest = Math.max(longest, horizontal(route[i], route[(i + 1) % route.length]))
  }
  const visible = route.filter(p => horizontal(p, centre) <= quayRange + longest)
  return (a: XYZ) => {
    let farthest = 0
    for (const p of visible) farthest = Math.max(farthest, (p.x - a.x) ** 2 + (p.z - a.z) ** 2)
    return Math.sqrt(farthest)
  }
}
