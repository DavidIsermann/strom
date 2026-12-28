import crowns from './crowns.csv?raw'
import nodes from './relief.txt?raw'
import solids from './solids.json'

/** Western edge of the detailed terrain. The land beyond it is drawn here. */
export const edge = -2304
const cell = 40
const wet = -2
const rows = nodes.trim().split('\n')
const columns = rows[0].length / 5
const west = edge + 16 - (columns - 1) * cell
const north = -320

export type Ground = (x: number, z: number) => number
export interface Crown {
  x: number
  y: number
  z: number
  height: number
  width: number
}
export interface Solid {
  foot: number
  top: number
  rgb: [number, number, number]
  ring: [x: number, z: number][]
}

/** Surveyed nodes, row by row from north to south. Rivers and basins lie below y = 0. */
export const relief = {
  columns,
  rows: rows.length,
  nodes: rows.flatMap((row, j) =>
    Array.from({ length: columns }, (_, i) => {
      const code = row.slice(5 * i, 5 * i + 5)
      const height = parseInt(code.slice(0, 2), 16)
      return {
        x: west + i * cell,
        y: height ? height / 10 : wet,
        z: north + j * cell,
        rgb: [2, 3, 4].map((k) => parseInt(code[k], 16) / 15) as [number, number, number],
      }
    }),
  ),
}

/** Height on the same triangles that the mesh draws. NaN outside the survey. */
export function reliefHeight(x: number, z: number) {
  const u = (x - west) / cell
  const v = (z - north) / cell
  const i = Math.floor(u)
  const j = Math.floor(v)
  if (i < 0 || j < 0 || i >= columns - 1 || j >= rows.length - 1) return NaN
  const at = (di: number, dj: number) => relief.nodes[(j + dj) * columns + i + di].y
  const s = u - i
  const t = v - j
  return s + t <= 1
    ? at(0, 0) + s * (at(1, 0) - at(0, 0)) + t * (at(0, 1) - at(0, 0))
    : at(1, 1) + (1 - s) * (at(0, 1) - at(1, 1)) + (1 - t) * (at(1, 0) - at(1, 1))
}

export const buildings: Solid[] = solids.map(([foot, top, r, g, b, ...ring]) => ({
  foot: foot / 10,
  top: top / 10,
  rgb: [r / 255, g / 255, b / 255],
  ring: Array.from({ length: ring.length / 2 }, (_, i) => [ring[2 * i], ring[2 * i + 1]]),
}))

/** Decode the measured crowns and stand them on the ground of the running scene. */
export function plant(ground: Ground) {
  const trees: Crown[] = []
  for (const line of crowns.trim().split('\n')) {
    const [east, south, row] = line.split(',')
    for (const code of row.split(' ')) {
      const [dx, dz, height, width] = [0, 2, 4, 6].map((i) => parseInt(code.slice(i, i + 2), 16))
      const x = Number(east) + dx
      const z = Number(south) + dz
      const y = ground(x, z)
      if (y > 0.5) trees.push({ x, y, z, height, width })
    }
  }
  return trees
}
