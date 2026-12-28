import { sites } from '../grunewald/plan'
import { sections, spans, underpasses } from '../havel-course'
import { roadWidth } from '../havelweg/profile'
import { exclusions as fittings } from '../waldsaum/exclusions'
import { arms, stairs } from '../waldsaum/sites'
import { rows } from '../waldsaum/tracks'
import type { Circuit } from '../world/course'
import { clamp } from '../world/path'

export type Exclusion = { x: number; z: number; radius: number }
export type Ground = (x: number, z: number) => number

export const profile = roadWidth(sections, spans)
const start = sections.find((s) => s.kind === 'krone')!.from
const end = sections.find((s) => s.kind === 'chaussee')!.to
const bridges = [...spans, ...underpasses]

export function forest(s: number) {
  return s > start + 25 && s < end - 25 && !bridges.some((b) => s > b.from - 24 && s < b.to + 24)
}

type Road = { x: number; z: number; dx: number; dz: number; left: number; right: number }
type Cell<T> = { roads: Road[]; obstacles: T }
const pitch = 16
const cell = (x: number) => Math.floor(x / pitch)
const key = (i: number, j: number) => i * 65536 + j

/** Query a whole swept plant disc, including the moving tips. Build the
 * spatial index only along the forest part of the route. */
export function clearance(course: Circuit, exclusions: readonly Exclusion[]) {
  const grid = new Map<number, Cell<number[]>>()
  for (let k = 0; k < course.points.length; k++) {
    const s = course.distances[k]
    if (s < start - 24 || s > end + 24) continue
    const a = course.points[k],
      b = course.points[k + 1]
    const first = profile(s),
      last = profile(course.distances[k + 1])
    const road = {
      x: a.x,
      z: a.z,
      dx: b.x - a.x,
      dz: b.z - a.z,
      left: Math.max(3.2, first.shoulder - first.left, last.shoulder - last.left),
      right: Math.max(2.65, first.shoulder + first.right, last.shoulder + last.right),
    }
    // Cover the outer meadow to 20 m. Only record road segments within
    // 12 m of the cell (6.63 m shoulder + 1 m plant + 3.61 m segment).
    for (let i = cell(a.x - 20); i <= cell(a.x + 20); i++) {
      for (let j = cell(a.z - 20); j <= cell(a.z + 20); j++) {
        const id = key(i, j)
        let block = grid.get(id)
        if (!block) grid.set(id, (block = { roads: [], obstacles: [] }))
        if (
          Math.abs(a.x - pitch * (i + 0.5)) < 12 + pitch / 2 &&
          Math.abs(a.z - pitch * (j + 0.5)) < 12 + pitch / 2
        )
          block.roads.push(road)
      }
    }
  }

  function exclude({ x, z, radius }: Exclusion) {
    const range = radius + 1
    for (let i = cell(x - range); i <= cell(x + range); i++)
      for (let j = cell(z - range); j <= cell(z + range); j++)
        grid.get(key(i, j))?.obstacles.push(x, z, radius)
  }
  for (const disc of new Set([...fittings, ...exclusions])) exclude(disc)
  for (const { x, z, diameter, height, species } of sites()) {
    if (!grid.has(key(cell(x), cell(z)))) continue
    exclude({ x, z, radius: species === 'S' ? height * 0.47 : 0.12 + diameter * 0.82 })
  }

  // At oblique junctions the mouth of a path is wider than its nominal
  // width. Cover the actual sheared cross sections, including both lips.
  for (const arm of arms) {
    for (const row of rows(course, () => 0, arm)) {
      const a = row[0],
        b = row[row.length - 1]
      exclude({
        x: (a.x + b.x) * 0.5,
        z: (a.z + b.z) * 0.5,
        radius: 0.5 * Math.hypot(a.x - b.x, a.z - b.z) + 0.16,
      })
    }
  }
  for (const [[x, z], [a, b]] of stairs) {
    const n = Math.ceil(Math.hypot(a - x, b - z))
    for (let k = 0; k <= n; k++)
      exclude({ x: x + ((a - x) * k) / n, z: z + ((b - z) * k) / n, radius: 1.16 })
  }
  // The lower Stößensee landing turns through 90°.
  const [x, z] = stairs[1][0]
  exclude({ x, z, radius: 3.6 })

  // The triples share one compact representation after construction.
  const cells: Map<number, Cell<number[] | Float32Array>> = grid
  for (const cell of cells.values()) cell.obstacles = new Float32Array(cell.obstacles)
  function clear(x: number, z: number, radius: number) {
    const block = cells.get(key(cell(x), cell(z)))
    if (!block) return false
    const margin = radius + 0.045
    const discs = block.obstacles
    for (let i = 0; i < discs.length; i += 3)
      if ((x - discs[i]) ** 2 + (z - discs[i + 1]) ** 2 < (margin + discs[i + 2]) ** 2) return false
    for (const road of block.roads) {
      const u = x - road.x,
        v = z - road.z,
        { dx, dz } = road
      const t = clamp((u * dx + v * dz) / (dx * dx + dz * dz), 0, 1)
      const width = dx * v - dz * u > 0 ? road.right : road.left
      if ((u - t * dx) ** 2 + (v - t * dz) ** 2 < (margin + width) ** 2) return false
    }
    return true
  }
  clear.dispose = () => cells.clear()
  return clear
}
