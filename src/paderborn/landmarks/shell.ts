import type { Builder, P } from '../../kaiserswerth/fabric'
import data from './shells.json'

export type Site = keyof typeof data
export type XZ = readonly [x: number, z: number]
type Part = { id: string; roof?: number[][]; walls?: number[][]; round?: number[] }
type Shell = { x: number; z: number; base: number; circles: number[][]; parts: Part[] }
export const shells = data as Record<Site, Shell>

export interface Coat {
  wall: number
  roof: number
  /** Single LoD2 parts by the end of their id, for a second roof covering or plaster. */
  parts?: Record<string, { wall?: number; roof?: number } | null>
}

/** Walls and roofs as surveyed, in course coordinates. Heights are NHN minus 100. */
export function shell(m: Builder, site: Site, coat: Coat) {
  const { x, z, parts } = shells[site]
  for (const part of parts) {
    const own = coat.parts?.[part.id]
    if (own === null) continue
    const wall = own?.wall ?? coat.wall
    const roof = own?.roof ?? coat.roof
    if (part.round) {
      const [cx, cz, r, base, eaves, tip] = part.round.map((v) => v / 100)
      m.round(x + cx, z + cz, base, eaves, r, r, wall, 16)
      m.round(x + cx, z + cz, eaves, tip, r + 0.22, 0, roof, 16)
      continue
    }
    for (const face of part.roof!) {
      const p: P[] = []
      for (let i = 0; i < face.length; i += 3)
        p.push([x + face[i] / 100, face[i + 1] / 100, z + face[i + 2] / 100])
      for (const [a, b, c] of triangles(p)) m.face(roof, p[a], p[b], p[c])
    }
    for (const w of part.walls!) {
      const [ax, az, bx, bz, base, top, end] = w.map((v) => v / 100)
      m.face(
        wall,
        [x + ax, base, z + az],
        [x + bx, base, z + bz],
        [x + bx, end, z + bz],
        [x + ax, top, z + az],
      )
    }
  }
}

/** Ear clipping in plan. LoD2 roofs are simple rings without holes. */
function triangles(points: P[]) {
  const ring = points.map((_, i) => i)
  const cross = (a: P, b: P, c: P) => (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])
  let area = 0
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]
    area += p[0] * q[2] - q[0] * p[2]
  })
  const sign = Math.sign(area) || 1
  const result: [number, number, number][] = []
  while (ring.length > 3) {
    let best = -1
    for (let i = 0; i < ring.length && best < 0; i++) {
      const [a, b, c] = [ring.at(i - 1)!, ring[i], ring[(i + 1) % ring.length]]
      if (sign * cross(points[a], points[b], points[c]) <= 1e-4) continue
      const inside = ring.some(
        (k) =>
          k !== a &&
          k !== b &&
          k !== c &&
          sign * cross(points[a], points[b], points[k]) > 1e-6 &&
          sign * cross(points[b], points[c], points[k]) > 1e-6 &&
          sign * cross(points[c], points[a], points[k]) > 1e-6,
      )
      if (!inside) best = i
    }
    // Only slivers on a straight edge are left without an ear.
    if (best < 0) best = 1
    result.push([ring.at(best - 1)!, ring[best], ring[(best + 1) % ring.length]])
    ring.splice(best, 1)
  }
  result.push([ring[0], ring[1], ring[2]])
  return result
}

/** Work on one wall. Local x runs from a on the left to b on the right, zero in the middle,
 * +z points at the viewer outside, y stays absolute. */
export function wall(m: Builder, a: XZ, b: XZ, build: (length: number) => void) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1]
  m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, Math.atan2(dz, dx), () => build(Math.hypot(dx, dz)))
}
