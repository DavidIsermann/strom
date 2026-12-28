import type { Circuit } from '../world/course'
import { clamp, mix, type XYZ } from '../world/path'
import grid from './relief.json'

export const { x: west, z: north, cells, step } = grid
export const width = cells[0].length - 1
export const depth = cells.length - 1
const height = (i: number, j: number) => Math.floor(cells[j][i] / 10) / 10
const smooth = (n: number) => n * n * (3 - 2 * n)
const key = (i: number, j: number) => j * 1024 + i

/** Only the survey cells touching the road or river need extra vertices.
 * Index complete edges, including the closing edge at Maspernplatz. */
function corridor(points: readonly XYZ[], closed: boolean, padding: number) {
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
  ) {
    const list = edges.get(cell)
    if (!list) return original
    let best = radius * radius,
      y = original
    for (const k of list) {
      if (skip?.[k]) continue
      const a = points[k],
        b = points[(k + 1) % points.length]
      const dx = b.x - a.x,
        dz = b.z - a.z
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1)
      const d = (x - a.x - t * dx) ** 2 + (z - a.z - t * dz) ** 2
      if (d < best) {
        best = d
        y = mix(a.y, b.y, t) - drop
      }
    }
    return mix(y, original, smooth(clamp((Math.sqrt(best) - shelf) / (radius - shelf), 0, 1)))
  }
  return { edges, fit }
}

export function createField(course: Circuit) {
  const road = corridor(course.points, true, 16)
  const { eastBank, westBank } = course.geography
  const river = corridor(
    eastBank.map((p, i) => ({
      x: (p.x + westBank[i].x) / 2,
      z: (p.z + westBank[i].z) / 2,
      y: p.y,
    })),
    false,
    4.5,
  )
  const decks = course.points.map((_, i) =>
    course.viaduct((course.distances[i] + course.distances[i + 1]) / 2),
  )
  function ground(x: number, z: number) {
    const u = clamp((x - west) / step, 0, width),
      v = clamp((z - north) / step, 0, depth)
    const i = Math.min(width - 1, Math.floor(u)),
      j = Math.min(depth - 1, Math.floor(v))
    const cell = key(i, j)
    const top = mix(height(i, j), height(i + 1, j), u - i)
    const bottom = mix(height(i, j + 1), height(i + 1, j + 1), u - i)
    const verge = road.fit(x, z, cell, mix(top, bottom, v - j), 5.3, 0.09)
    const bed = river.fit(x, z, cell, verge, 2.4, 0.7)
    // Keep the banks beneath the approaches, even on a diagonal crossing.
    // Inside a bridge span only the deck carries the road, leaving the water open.
    return bed < verge ? road.fit(x, z, cell, bed, 2.45, 0.09, 3.5, decks) : bed
  }
  const detailed = (i: number, j: number) => road.edges.has(key(i, j)) || river.edges.has(key(i, j))
  return { ground, detailed }
}
export type Field = ReturnType<typeof createField>
