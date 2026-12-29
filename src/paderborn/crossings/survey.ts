import survey from './survey.json'

/** Ground refined from the DGM1 with 3 m between the points, in cells of the relief grid. */
const SIDE = 9
const key = (i: number, j: number) => j * 1024 + i
const bytes = Uint8Array.from(atob(survey.ground), (c) => c.charCodeAt(0))
const view = new DataView(bytes.buffer)
const cells = new Map<number, number>()
for (let k = 0; k < survey.cells.length; k += 2)
  cells.set(key(survey.cells[k], survey.cells[k + 1]), k / 2)

export const refined = (i: number, j: number) => cells.has(key(i, j))

/** Height in a cell, `u` and `v` from 0 to 1. Undefined where the coarse relief applies. */
export function terrain(i: number, j: number, u: number, v: number) {
  const cell = cells.get(key(i, j))
  if (cell === undefined) return
  const a = u * (SIDE - 1),
    b = v * (SIDE - 1)
  const c = Math.min(SIDE - 2, Math.floor(a)),
    r = Math.min(SIDE - 2, Math.floor(b))
  const at = (x: number, y: number) =>
    view.getUint16((cell * SIDE * SIDE + y * SIDE + x) * 2, true) / 1000
  const s = a - c,
    t = b - r
  return (
    (at(c, r) * (1 - s) + at(c + 1, r) * s) * (1 - t) +
    (at(c, r + 1) * (1 - s) + at(c + 1, r + 1) * s) * t
  )
}

export type Mesh = { points: Float32Array; triangles: number[] }
function unpack({ points, triangles }: { points: number[]; triangles: number[] }): Mesh {
  const out = new Float32Array(points.length)
  const at = [0, 0, 0]
  points.forEach((d, i) => {
    at[i % 3] += d
    out[i] = at[i % 3] / (i % 3 === 2 ? 1000 : 100)
  })
  // Stored as x, z and height.
  for (let i = 0; i < out.length; i += 3) [out[i + 1], out[i + 2]] = [out[i + 2], out[i + 1]]
  return { points: out, triangles }
}
export const surfaces = { ring: unpack(survey.surface.ring), alme: unpack(survey.surface.alme) }
export const ballast = unpack(survey.ballast)
export const water = unpack(survey.water)

const CELL = 8
const cell = (v: number) => Math.floor(v / CELL)
/** Height of the drawn triangles, or undefined beside them. */
export function sampler({ points, triangles }: Mesh) {
  const grid = new Map<number, number[]>()
  const slot = (i: number, j: number) => i * 65536 + j
  for (let t = 0; t < triangles.length; t += 3) {
    const [xs, zs] = [0, 2].map((o) => [0, 1, 2].map((k) => points[triangles[t + k] * 3 + o]))
    for (let i = cell(Math.min(...xs)); i <= cell(Math.max(...xs)); i++)
      for (let j = cell(Math.min(...zs)); j <= cell(Math.max(...zs)); j++) {
        const list = grid.get(slot(i, j))
        if (list) list.push(t)
        else grid.set(slot(i, j), [t])
      }
  }
  return (x: number, z: number) => {
    for (const t of grid.get(slot(cell(x), cell(z))) ?? []) {
      const [a, b, c] = [0, 1, 2].map((k) => triangles[t + k] * 3)
      const bx = points[b] - points[a],
        bz = points[b + 2] - points[a + 2],
        cx = points[c] - points[a],
        cz = points[c + 2] - points[a + 2],
        px = x - points[a],
        pz = z - points[a + 2]
      const det = bx * cz - bz * cx
      const u = (px * cz - pz * cx) / det,
        v = (bx * pz - bz * px) / det
      if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001)
        return points[a + 1] + (points[b + 1] - points[a + 1]) * u + (points[c + 1] - points[a + 1]) * v
    }
  }
}

/** Height of the carriageway at one of the two sites, undefined beside it. */
export const paved = { ring: sampler(surfaces.ring), alme: sampler(surfaces.alme) }

type Point = [x: number, y: number, z: number]
const metres = ([x, z, y]: number[]): Point => [x / 100, y / 1000, z / 100]
export const islands = survey.islands.map(([paint, ring]) => ({
  paint: paint as number,
  ring: (ring as number[][]).map(metres),
}))
export const decks = survey.decks.map(([name, depth, ring]) => ({
  name: name as string,
  depth: (depth as number) / 100,
  ring: (ring as number[][]).map(metres),
}))
export const lines = survey.lines.map(([kind, points]) => ({
  kind: kind as number,
  points: (points as number[][]).map(([x, z]) => [x / 100, z / 100] as [number, number]),
}))
export const rails = survey.rails.map(([wire, points]) => ({
  wire: wire === 1,
  points: (points as number[][]).map(metres),
}))
export const masts = survey.masts.map(([x, z, y, height]) => ({
  x: x / 100,
  y: y / 1000,
  z: z / 100,
  height: height / 100,
}))
