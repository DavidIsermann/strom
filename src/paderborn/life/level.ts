import type { Circuit } from '../../world/course'
import { clamp, mix, type XYZ } from '../../world/path'
import { paved as junctions } from '../crossings/survey'
import type { Field } from '../field'
import { EDGE, laneAt } from '../lanes'
import { streetPieces } from '../streets'
import { streets } from '../streets.json'
import { covered, LIFT } from './yards'

const { ring, alme } = junctions
const CELL = 24
const key = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)

type Triangle = readonly number[]

/** Height of the drawn surface: the triangles of the terrain, the cross-section of the road, the
 * side streets, the two junctions with their bridges and the paving in front of the houses.
 * `field.ground` interpolates between the corners in another way, which would leave shoes and
 * tyres a few centimetres off. */
export function createLevel(course: Circuit, field: Field) {
  const lane = laneAt(course.length)
  const road = new Map<number, number[]>()
  const { points, distances } = course
  const reach = 40
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]
    for (let x = Math.min(a.x, b.x) - reach; x < Math.max(a.x, b.x) + reach + CELL; x += CELL)
      for (let z = Math.min(a.z, b.z) - reach; z < Math.max(a.z, b.z) + reach + CELL; z += CELL) {
        const cell = key(x, z)
        const list = road.get(cell)
        if (list) list.push(i)
        else road.set(cell, [i])
      }
  })

  /** Station, signed offset to the right and distance of the nearest place on the loop. */
  function locate(x: number, z: number) {
    let best = Infinity,
      distance = 0,
      lateral = 0,
      y = 0
    for (const i of road.get(key(x, z)) ?? []) {
      const a = points[i],
        b = points[(i + 1) % points.length]
      const dx = b.x - a.x,
        dz = b.z - a.z,
        flat = Math.hypot(dx, dz) || 1
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / flat ** 2, 0, 1)
      const u = x - a.x - t * dx,
        v = z - a.z - t * dz
      const gap = Math.hypot(u, v)
      if (gap >= best) continue
      best = gap
      distance = mix(distances[i], distances[i + 1], t)
      lateral = Math.sign(v * dx - u * dz) * gap
      y = mix(a.y, b.y, t)
    }
    return { distance, lateral, separation: best, y }
  }

  const paved = new Map<number, Triangle[]>()
  for (const row of streets) {
    // Only the pieces where the loop comes by. Their ends decide, longer streets run on.
    let near = false
    for (let i = 1; i < row.length; i += 2) near ||= road.has(key(row[i] / 10, row[i + 1] / 10))
    if (near) streetPieces(row, field.surface, slab)
  }
  function slab([a, b, c, d]: readonly XYZ[]) {
    const cells = new Set([a, b, c, d].map(({ x, z }) => key(x, z)))
    for (const triangle of [
      [a, b, c],
      [c, d, a],
    ])
      for (const cell of cells) {
        const flat = triangle.flatMap(({ x, y, z }) => [x, y, z])
        const list = paved.get(cell)
        if (list) list.push(flat)
        else paved.set(cell, [flat])
      }
  }

  const yard = covered()
  function level(x: number, z: number) {
    let y = field.surface(x, z)
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of paved.get(key(x, z)) ?? []) {
      const det = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
      const u = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / det,
        v = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / det
      if (u >= 0 && v >= 0 && u + v <= 1) y = Math.max(y, ay + (by - ay) * u + (cy - ay) * v)
    }
    y = Math.max(y, ring(x, z) ?? y, alme(x, z) ?? y)
    const { separation, lateral, distance, y: deck } = locate(x, z)
    if (yard(distance, lateral)) y += LIFT
    if (separation > EDGE + 0.27) return y
    // The cross-section of `createValleyRoad`: a level strip, then a sloping rim.
    const { kind, left, right, walkLeft, walkRight } = lane(distance)
    const walled = kind === 'square' || (lateral < 0 ? walkLeft : walkRight) > 0.5
    const edge = walled ? EDGE : (lateral < 0 ? left : right) + 0.4
    const verge = walled ? 0 : -0.065
    const beyond = separation - edge
    if (beyond > 0.27) return y
    return Math.max(
      y,
      deck + (beyond > 0 ? mix(verge, -0.22, beyond / 0.27) : verge * clamp(1 + beyond / 0.4, 0, 1)),
    )
  }
  return Object.assign(level, { locate, lane })
}
export type Level = ReturnType<typeof createLevel>
