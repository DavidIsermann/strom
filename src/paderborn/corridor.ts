import { clamp, mix, type XYZ } from '../world/path'

export interface Grid {
  x: number
  z: number
  step: number
  cells: number[][]
}
const smooth = (n: number) => n * n * (3 - 2 * n)
export const key = (i: number, j: number) => j * 1024 + i

/** Only the survey cells touching the road or river need extra vertices.
 * Index complete edges, including the closing edge at Maspernplatz. */
export function corridor(
  { x: west, z: north, step }: Grid,
  points: readonly XYZ[],
  closed: boolean,
  padding: number,
  openDeck = false,
) {
  const edges = new Map<number, number[]>()
  for (let k = 0; k < points.length - (closed ? 0 : 1); k++) {
    const a = points[k],
      b = points[(k + 1) % points.length]
    const x0 = Math.floor((Math.min(a.x, b.x) - padding - west) / step)
    const x1 = Math.floor((Math.max(a.x, b.x) + padding - west) / step)
    const z0 = Math.floor((Math.min(a.z, b.z) - padding - north) / step)
    const z1 = Math.floor((Math.max(a.z, b.z) + padding - north) / step)
    for (let j = z0; j <= z1; j++)
      for (let i = x0; i <= x1; i++) {
        const cell = key(i, j)
        const list = edges.get(cell)
        if (list) list.push(k)
        else edges.set(cell, [k])
      }
  }

  function fit(
    x: number,
    z: number,
    cell: number,
    original: number,
    shelf: number,
    drop: number,
    radius = padding,
    skip?: readonly boolean[],
    /** Reach at most this far past the end at a skipped edge, where the survey is steep. */
    reach = Infinity,
  ) {
    const list = edges.get(cell)
    if (!list) return original
    let best = radius * radius,
      y = original
    for (const k of list) {
      if (skip?.[k] && !openDeck) continue
      const a = points[k],
        b = points[(k + 1) % points.length]
      const dx = b.x - a.x,
        dz = b.z - a.z
      const along = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)
      const past = Math.max(along - 1, -along) * Math.hypot(dx, dz)
      if (past > reach && skip?.[along > 1 ? k + 1 : k - 1]) continue
      const t = clamp(along, 0, 1)
      const d = (x - a.x - t * dx) ** 2 + (z - a.z - t * dz) ** 2
      if (d < best) {
        best = d
        // Short bridges can have overlapping approach shelves. Preserve the bed
        // inside their end posts, even when the nearest edge is on the bridge.
        y = skip?.[k] && t > 0 && t < 1 ? original : mix(a.y, b.y, t) - drop
      }
    }
    return mix(y, original, smooth(clamp((Math.sqrt(best) - shelf) / (radius - shelf), 0, 1)))
  }
  return { edges, fit }
}
