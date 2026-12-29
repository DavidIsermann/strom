import type { Circuit } from '../world/course'
import { clamp, mix, type XYZ } from '../world/path'
import { refined, terrain } from './crossings/survey'
import grid from './relief.json'

export const { x: west, z: north, cells, step } = grid
export const width = cells[0].length - 1
/** Cells along the road and the river are drawn this many times finer in each direction. */
export const cellSplit = 8
export const depth = cells.length - 1
const height = (i: number, j: number) => Math.floor(cells[j][i] / 10) / 10
const smooth = (n: number) => n * n * (3 - 2 * n)
const key = (i: number, j: number) => j * 1024 + i

/** The bank rises over more than one ground triangle, or its edge would show the grid. */
const BANK = 6.5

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
    /** Reach at most this far past the end at a skipped edge, where the survey is steep. */
    reach = Infinity,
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
      const along = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)
      const past = Math.max(along - 1, -along) * Math.hypot(dx, dz)
      if (past > reach && skip?.[along > 1 ? k + 1 : k - 1]) continue
      const t = clamp(along, 0, 1)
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
    BANK,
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
    // Beside the two road bridges the survey is finer and already holds embankment and cutting.
    const fine = terrain(i, j, u - i, v - j)
    const verge =
      fine === undefined
        ? road.fit(x, z, cell, mix(top, bottom, v - j), 5.3, 0.09)
        : Math.min(
            road.fit(x, z, cell, fine, 4.2, 0.09, 6.5, decks, 1),
            // A slope above the path starts further out, clear of the photo camera.
            road.fit(x, z, cell, fine, 5.6, 0.09, 9, decks, 1),
          )
    if (fine !== undefined) return verge
    const bed = river.fit(x, z, cell, verge, 2.6, 0.7)
    // Keep the banks beneath the approaches, even on a diagonal crossing.
    // Inside a bridge span only the deck carries the road, leaving the water open.
    return bed < verge ? road.fit(x, z, cell, bed, 2.45, 0.09, 3.5, decks) : bed
  }
  const detailed = (i: number, j: number) =>
    road.edges.has(key(i, j)) || river.edges.has(key(i, j)) || refined(i, j)

  const corners = new Map<number, number>()
  function corner(i: number, j: number) {
    const id = Math.round(j * cellSplit) * 16384 + Math.round(i * cellSplit)
    let y = corners.get(id)
    if (y === undefined) corners.set(id, (y = ground(west + i * step, north + j * step)))
    return y
  }
  /** Height of the drawn triangles. Between the survey points they differ from `ground`. */
  function surface(x: number, z: number) {
    const u = clamp((x - west) / step, 0, width - 1e-6),
      v = clamp((z - north) / step, 0, depth - 1e-6)
    const n = detailed(Math.floor(u), Math.floor(v)) ? cellSplit : 1
    const i = Math.floor(u * n) / n,
      j = Math.floor(v * n) / n
    const s = (u - i) * n,
      t = (v - j) * n
    const at = (a: number, b: number) => corner(i + a / n, j + b / n)
    const nw = at(0, 0),
      se = at(1, 1)
    return t > s
      ? nw + (at(0, 1) - nw) * t + (se - at(0, 1)) * s
      : nw + (at(1, 0) - nw) * s + (se - at(1, 0)) * t
  }
  return { ground, detailed, surface }
}
export type Field = ReturnType<typeof createField>
