import type { XYZ } from '../path'

type Segment = { a: XYZ; dx: number; dy: number; dz: number; inv: number; index: number }

/** Include the closing edge and every level at a crossing. Callers still
 * test distance to the finite segment inside the expanded bounding box. */
export function segments(points: readonly XYZ[], padding: number) {
  const cells = new Map<number, Segment[]>()
  const cell = (x: number) => Math.floor(x / 32)
  const key = (i: number, j: number) => i * 65536 + j
  points.forEach((a, index) => {
    const b = points[(index + 1) % points.length]
    const dx = b.x - a.x,
      dz = b.z - a.z
    if (!dx && !dz) return
    const edge = { a, dx, dy: b.y - a.y, dz, inv: 1 / (dx * dx + dz * dz), index }
    for (let i = cell(Math.min(a.x, b.x) - padding); i <= cell(Math.max(a.x, b.x) + padding); i++) {
      for (let j = cell(Math.min(a.z, b.z) - padding); j <= cell(Math.max(a.z, b.z) + padding); j++) {
        const k = key(i, j)
        const list = cells.get(k)
        if (list) list.push(edge)
        else cells.set(k, [edge])
      }
    }
  })
  const empty: Segment[] = []
  return (x: number, z: number) => cells.get(key(cell(x), cell(z))) ?? empty
}
