import { mix, Path, type XYZ } from '../world/path'
import { covers } from './crossings'

/** Clearance of the side streets above the drawn ground, and the least that may be left
 * between two of their points before a piece is divided again. */
const LIFT = 0.055
const COVER = 0.015
const DIVISIONS = 3

type Quad = [XYZ, XYZ, XYZ, XYZ]
type Patch = [u: number, v: number, width: number, length: number]

/** The drawn pieces of one row of streets.json. The app builds the asphalt from them, and
 * `life/level.ts` stands cars and people on them. */
export function streetPieces(
  [w, ...coords]: readonly number[],
  surface: (x: number, z: number) => number,
  add: (corners: Quad, patch: Patch) => void,
) {
  const nodes = []
  for (let i = 0; i < coords.length; i += 2)
    nodes.push({ x: coords[i] / 10, z: coords[i + 1] / 10, y: 0 })
  const sections = new Path(nodes, false).sections(4)
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i]
    if (covers((a.x + b.x) / 2, (a.z + b.z) / 2)) continue
    const at = (t: number, r: number) => {
      const x = mix(a.x - a.dz * r, b.x - b.dz * r, t),
        z = mix(a.z + a.dx * r, b.z + b.dx * r, t)
      return { x, z, y: surface(x, z) + LIFT }
    }
    // A flat piece may not dip into a bump of the ground. Halve it only where it would.
    const piece = (t0: number, t1: number, r0: number, r1: number, depth: number) => {
      const corners: Quad = [at(t0, r0), at(t0, r1), at(t1, r1), at(t1, r0)]
      const middle = (p: number, q: number, t: number, r: number) =>
        (corners[p].y + corners[q].y) / 2 - at(t, r).y + LIFT
      const t = (t0 + t1) / 2,
        r = (r0 + r1) / 2
      const least = Math.min(
        middle(0, 1, t0, r),
        middle(2, 3, t1, r),
        middle(0, 3, t, r0),
        middle(1, 2, t, r1),
        middle(0, 2, t, r),
      )
      if (least < COVER && depth < DIVISIONS) {
        for (const [from, to] of [
          [t0, t],
          [t, t1],
        ]) {
          piece(from, to, r0, r, depth + 1)
          piece(from, to, r, r1, depth + 1)
        }
        return
      }
      const long = b.distance - a.distance
      add(corners, [r0, a.distance + t0 * long, r1 - r0, (t1 - t0) * long])
    }
    piece(0, 1, -w / 2, w / 2, 0)
  }
}
