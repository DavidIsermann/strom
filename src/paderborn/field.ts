import { shoreline, type Lake } from './shore'
import type { Circuit } from '../world/course'
import { clamp, mix, type XYZ } from '../world/path'
export interface Grid {
  x: number
  z: number
  step: number
  cells: number[][]
}
const smooth = (n: number) => n * n * (3 - 2 * n)
const key = (i: number, j: number) => j * 1024 + i

/** Only the survey cells touching the road or river need extra vertices.
 * Index complete edges, including the closing edge at Maspernplatz. */
function corridor(
  { x: west, z: north, step }: Grid,
  points: readonly XYZ[],
  closed: boolean,
  padding: number,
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
    openDeck = false,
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
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1)
      const d = (x - a.x - t * dx) ** 2 + (z - a.z - t * dz) ** 2
      if (d < best) {
        best = d
        // On very short bridges both approach shelves can overlap.
        // Leave the bed alone between the end posts of a lake crossing.
        y = skip?.[k] && t > 0 && t < 1 ? original : mix(a.y, b.y, t) - drop
      }
    }
    return mix(y, original, smooth(clamp((Math.sqrt(best) - shelf) / (radius - shelf), 0, 1)))
  }
  return { edges, fit }
}

export function createField(course: Circuit, grid: Grid, water?: Lake[]) {
  const lakes = water && shoreline(grid, water)
  const { x: west, z: north, cells, step } = grid
  const width = cells[0].length - 1
  const depth = cells.length - 1
  const height = (i: number, j: number) => Math.floor(cells[j][i] / 10) / 10
  const road = corridor(grid, course.points, true, 16)
  // DGM1 at 24 m spacing picks up the B 1 embankment between samples
  // of Dubelohstraße. The two carriageways run together under the bridge.
  // Median positions from OSM, adjacent road heights from DGM1 (NHN − 100 m).
  const cutting =
    course.id === 'seentour' &&
    corridor(
      grid,
      [
        { x: -1259, z: -2008, y: 5.1 },
        { x: -1273, z: -2037, y: 4.9 },
        { x: -1290, z: -2075, y: 4.8 },
        { x: -1305, z: -2112, y: 4.65 },
        { x: -1321, z: -2150, y: 4.45 },
      ],
      false,
      15,
    )
  const { eastBank, westBank } = course.geography
  const river = corridor(
    grid,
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
    let verge = road.fit(x, z, cell, mix(top, bottom, v - j), 5.3, 0.09)
    if (cutting && cutting.edges.has(cell)) {
      const lower = cutting.fit(x, z, cell, verge, 10.4, 0.04)
      verge = road.fit(x, z, cell, lower, 2.45, 0.09, 3.75)
    }
    if (lakes) {
      const bed = lakes.bed(x, z, verge)
      if (bed === verge) return bed
      // The bank can be higher than the path. On a 3 m terrain mesh the
      // neighbouring vertices also carry triangles over the road edge.
      if (bed > verge) return road.fit(x, z, cell, bed, 5.3, 0.09, 9)
      // The approach carries the rider up to the first post, then the
      // bridge alone spans the water. Keep all other banks unpaved.
      return road.fit(x, z, cell, bed, 2.45, 0.09, 3.5, decks, true)
    }
    const bed = river.fit(x, z, cell, verge, 2.4, 0.7)
    // Keep the banks beneath the approaches, even on a diagonal crossing.
    // Inside a bridge span only the deck carries the road, leaving the water open.
    return bed < verge ? road.fit(x, z, cell, bed, 2.45, 0.09, 3.5, decks) : bed
  }
  function subdivisions(i: number, j: number) {
    const cell = key(i, j)
    // Keep the 1.5 m grid across the narrow verge between PB 1 and the two lanes.
    if (cutting && cutting.edges.has(cell)) return 16
    return road.edges.has(cell) || river.edges.has(cell) || lakes?.detailed(i, j) ? 8 : 1
  }
  return { grid, width, depth, ground, subdivisions }
}
export type Field = ReturnType<typeof createField>
