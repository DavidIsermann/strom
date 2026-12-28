import type { Circuit } from '../../world/course'
import { clamp, mix } from '../../world/path'
import { depth, north, step, west, width, type Field } from '../field'
import { EDGE, laneAt } from '../lanes'
import { streets } from '../streets.json'
import { covered, LIFT } from './yards'

const CELL = 24
/** Side streets lie this far above the terrain, see src/paderborn/town.ts */
const STREET = 0.042
const key = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)

type Triangle = readonly number[]

/** Height of the drawn surface: the triangles of the terrain, the cross-section of the
 * road, the side streets and the paving in front of the houses. `field.ground` interpolates between the corners in another
 * way, which would leave shoes and tyres a few centimetres off. */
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

  const corners = new Map<number, number>()
  function corner(i: number, j: number) {
    const id = Math.round(j * 8) * 16384 + Math.round(i * 8)
    let y = corners.get(id)
    if (y === undefined) corners.set(id, (y = field.ground(west + i * step, north + j * step)))
    return y
  }
  /** The two triangles of each cell share the diagonal from north-west to south-east. */
  function terrain(x: number, z: number) {
    const u = clamp((x - west) / step, 0, width - 1e-6),
      v = clamp((z - north) / step, 0, depth - 1e-6)
    const n = field.detailed(Math.floor(u), Math.floor(v)) ? 8 : 1
    const i = Math.floor(u * n) / n,
      j = Math.floor(v * n) / n,
      d = 1 / n
    const s = (u - i) * n,
      t = (v - j) * n
    const nw = corner(i, j),
      se = corner(i + d, j + d)
    if (t > s) {
      const sw = corner(i, j + d)
      return nw + (sw - nw) * t + (se - sw) * s
    }
    const ne = corner(i + d, j)
    return nw + (ne - nw) * s + (se - ne) * t
  }

  const paved = new Map<number, Triangle[]>()
  for (const [w, ...p] of streets) {
    // The same four metre sections as in the town, only where the loop comes by.
    const nodes: [number, number][] = []
    for (let i = 0; i < p.length; i += 2) nodes.push([p[i] / 10, p[i + 1] / 10])
    if (nodes.some(([x, z]) => road.has(key(x, z)))) street(nodes, w / 2)
  }
  function street(nodes: [number, number][], half: number) {
    for (let i = 1; i < nodes.length; i++) {
      const [ax, az] = nodes[i - 1],
        [bx, bz] = nodes[i]
      const length = Math.hypot(bx - ax, bz - az)
      if (length < 0.05) continue
      const rx = (-(bz - az) / length) * half,
        rz = ((bx - ax) / length) * half
      const n = Math.ceil(length / 4)
      const at = (k: number, side: number) => {
        const x = mix(ax, bx, k / n) + side * rx,
          z = mix(az, bz, k / n) + side * rz
        return [x, field.ground(x, z) + STREET, z]
      }
      for (let k = 0; k < n; k++) {
        const a = at(k, -1),
          b = at(k, 1),
          c = at(k + 1, 1),
          d = at(k + 1, -1)
        for (const triangle of [
          [...a, ...b, ...c],
          [...c, ...d, ...a],
        ])
          for (const cell of new Set([a, b, c, d].map(([x, , z]) => key(x, z)))) {
            const list = paved.get(cell)
            if (list) list.push(triangle)
            else paved.set(cell, [triangle])
          }
      }
    }
  }

  const yard = covered()
  function level(x: number, z: number) {
    let y = terrain(x, z)
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of paved.get(key(x, z)) ?? []) {
      const det = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
      const u = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / det,
        v = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / det
      if (u >= 0 && v >= 0 && u + v <= 1) y = Math.max(y, ay + (by - ay) * u + (cy - ay) * v)
    }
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
