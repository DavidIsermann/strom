import { shoreline, type Lake } from './shore'
import type { Circuit } from '../world/course'
import { clamp, mix } from '../world/path'
import { corridor, key, type Grid } from './corridor'

export function createField(course: Circuit, grid: Grid, water: Lake[]) {
  const lakes = shoreline(grid, water)
  const { x: west, z: north, cells, step } = grid
  const width = cells[0].length - 1
  const depth = cells.length - 1
  const height = (i: number, j: number) => Math.floor(cells[j][i] / 10) / 10
  const road = corridor(grid, course.points, true, 16, true)
  // DGM1 at 24 m spacing picks up the B 1 embankment between samples
  // of Dubelohstraße. The two carriageways run together under the bridge.
  // Median positions from OSM, adjacent road heights from DGM1 (NHN − 100 m).
  const cutting = corridor(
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
    if (cutting.edges.has(cell)) {
      const lower = cutting.fit(x, z, cell, verge, 10.4, 0.04)
      verge = road.fit(x, z, cell, lower, 2.45, 0.09, 3.75)
    }

    const bed = lakes.bed(x, z, verge)
    if (bed === verge) return bed
    // The bank can be higher than the path. On a 3 m terrain mesh the
    // neighbouring vertices also carry triangles over the road edge.
    if (bed > verge) return road.fit(x, z, cell, bed, 5.3, 0.09, 9)
    // The approach carries the rider up to the first post, then the
    // bridge alone spans the water. Keep all other banks unpaved.
    return road.fit(x, z, cell, bed, 2.45, 0.09, 3.5, decks)
  }
  function subdivisions(i: number, j: number) {
    const cell = key(i, j)
    // Keep the 1.5 m grid across the narrow verge between PB 1 and the two lanes.
    if (cutting.edges.has(cell)) return 16
    return road.edges.has(cell) || lakes.detailed(i, j) ? 8 : 1
  }
  return { grid, width, depth, ground, subdivisions }
}
export type Field = ReturnType<typeof createField>
