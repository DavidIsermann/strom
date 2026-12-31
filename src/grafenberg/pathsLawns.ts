import { ShapeUtils, Vector2 } from 'three'
import { circuits, type Circuit } from '../world/course'
import { offset, type XYZ } from '../world/path'
import { bridgeLawns } from '../zoopark/banks'
import type { Field } from './field'
import { apronStart, apronEnd } from './fahneburg'
import { plots, yards } from './streets.json'

const tile = 8
const cell = (x: number, z: number) => x + z * 16384

/** Index the same triangles as streetLife, including the longest-edge
 * splits of mapped lawns. Query with one tile of padding for long edges. */
export function lawns(ground: Field['ground']) {
  const tiles = new Map<number, XYZ[][]>()
  function add(a: XYZ, b: XYZ, c: XYZ) {
    const k = cell(Math.floor(a.x / tile), Math.floor(a.z / tile))
    const part = tiles.get(k) ?? []
    part.push([a, b, c])
    tiles.set(k, part)
  }

  const at = (p: Vector2) => ({ x: p.x, z: p.y, y: ground(p.x, p.y) + 0.024 })
  function split(a: Vector2, b: Vector2, c: Vector2): void {
    const u = a.distanceToSquared(b),
      v = b.distanceToSquared(c),
      w = c.distanceToSquared(a)
    if (Math.max(u, v, w) <= 16) return add(at(a), at(c), at(b))
    if (v > u && v >= w) return split(b, c, a)
    if (w > u) return split(c, a, b)
    const mid = a.clone().lerp(b, 0.5)
    split(a, mid, c)
    split(mid, b, c)
  }
  // The park lawns follow every terrain triangle. The normal path lift
  // already clears them, so they need no second layer of paving.
  const onBank = bridgeLawns(circuits.grafenberg)
  for (const [type, ...points] of plots) {
    if (type !== 2 || onBank(points)) continue
    const polygon: Vector2[] = []
    for (let i = 0; i < points.length; i += 2)
      polygon.push(new Vector2(points[i] / 10, points[i + 1] / 10))
    for (const [a, b, c] of ShapeUtils.triangulateShape(polygon, []))
      split(polygon[a], polygon[b], polygon[c])
  }
  // A clipped edge and the continuous edge beneath it round independently
  // in Float32. Give the projection a millimetre of overlap at the boundary
  // of each yard. The street outline still clips it to the surveyed width.
  frontages(
    circuits.grafenberg,
    ground,
    (_s, _green, a, b, c, d) => {
      add(a, b, c)
      add(a, c, d)
    },
    0.001,
  )
  return (x0: number, x1: number, z0: number, z1: number, visit: (face: XYZ[]) => void) => {
    for (let j = Math.floor((z0 - tile) / tile); j * tile < z1 + tile; j++)
      for (let i = Math.floor((x0 - tile) / tile); i * tile < x1 + tile; i++) {
        const faces = tiles.get(cell(i, j))
        if (faces) for (const face of faces) visit(face)
      }
  }
}

/** Shared corners and diagonal for the actual yards and the road projection. */
export function frontages(
  course: Circuit,
  ground: Field['ground'],
  visit: (s: number, green: number, a: XYZ, b: XYZ, c: XYZ, d: XYZ) => void,
  overlap = 0,
) {
  // Continuous parking strip up to the gardens on the Fahneburgstraße.
  frontage(apronStart, apronEnd, 1, 7.8, 0)
  // DOP 349/5678 shows paving right up to the side streets on Benderstraße.
  // At junctions the façade rays miss. Carry only the shallower of the two
  // paved frontages underneath the crossing road, leaving mapped lawns alone.
  for (const [i, yard] of yards.entries()) {
    const [from, to, side, end, green] = yard
    if (side === 1 && from >= apronStart && from < apronEnd) continue
    const next = yards[i + 1]
    if (
      to >= 8331 &&
      to < 8493 &&
      !green &&
      next?.[2] === side &&
      !next[4] &&
      next[0] > to &&
      next[0] - to <= 12
    )
      frontage(to, next[0], side, Math.min(end, next[3]), 0)
    frontage(from, to, side, end, green)
  }
  function frontage(from: number, to: number, side: number, end: number, green: number) {
    const n = Math.ceil((end - 3.75) / 2)
    for (let s = from; s < to; s += 3) {
      const row = (distance: number) => {
        const p = course.at(distance, 3.8)
        const forward = distance === from ? -overlap : distance === to ? overlap : 0
        return Array.from({ length: n + 1 }, (_, i) => {
          const r = 3.75 + ((end - 3.75) * i) / n
          const extra = i === 0 ? -overlap : i === n ? overlap : 0
          const { x, z } = offset(p, side * (r + extra), 0, forward)
          return { x, z, y: ground(x, z) + 0.029 }
        })
      }
      const a = row(s),
        b = row(s + 3)
      for (let i = 0; i < n; i++) visit(s, green, a[i], a[i + 1], b[i + 1], b[i])
    }
  }
}
