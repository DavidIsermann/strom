import { anchor } from '../../src/quayside/profile'
import type { Circuit } from '../../src/world/course'
import { offset, type XYZ } from '../../src/world/path'
import { pool, type Lamp } from './model'

/** Share of full light from which a place counts as lit. */
export const LIT = 0.35
/** Below this share a place counts as out of reach. */
export const UNLIT = 0.02
/** Radius of a luminous globe in metres. Closer to the plane of a surface
 * than this, a lamp proves neither light nor darkness. */
export const GLOBE = 0.3
/** Height in metres up to which other surfaces hide the flood wall in the picture. */
export const FOOT = 1.4

/** Metres of a lamp in front of the plane of a surface, negative behind it. */
export const ahead = (l: XYZ, p: XYZ, n: XYZ) =>
  (l.x - p.x) * n.x + (l.y - p.y) * n.y + (l.z - p.z) * n.z

/** What a clip has to show at a place near this lamp. This follows from the
 * position of the lamps alone, so it also judges a shader that ignores walls.
 * - licht: the lamp shines on it
 * - dunkel: the lamp is close enough, but every lamp in reach stands behind the surface */
export function expected(l: Lamp, lamps: readonly Lamp[], p: XYZ, n: XYZ) {
  if (pool(l, p) <= LIT) return
  if (ahead(l, p, n) > GLOBE) return 'licht'
  if (lamps.every((o) => pool(o, p) < UNLIT || ahead(o, p, n) < -GLOBE)) return 'dunkel'
}

/** River face of the flood wall at a metre of the course, `h` above the quay. */
export function wallFace(course: Circuit, m: number, h: number) {
  const foot = (at: number) => {
    const p = course.at(at, 4.4)
    return offset(p, anchor(p).wall + 0.05, h)
  }
  const [a, b] = [foot(m - 0.5), foot(m + 0.5)]
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  // The river lies to the right of the wall, as in offset().
  return { p: foot(m), n: { x: (a.z - b.z) / length, y: 0, z: (b.x - a.x) / length } }
}
