import { BRAKING } from '../ride/physics'
import { horizontal, wrap, type Path } from './path'

/** Sideways acceleration most riders accept in a bend, about half of gravity. */
export const LATERAL = 4.9 // m/s²
/** Half the chord over which a bend is measured. Shorter chords would follow survey noise. */
const REACH = 7
const FREE = 40 // m/s, faster than any descent in the app

/** Radius of the circle through three points of the road, seen from above. */
function radius(path: Path, s: number) {
  const a = path.position(s - REACH),
    b = path.position(s),
    c = path.position(s + REACH)
  const area = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) / 2
  return area < 1e-6 ? Infinity : (horizontal(a, b) * horizontal(b, c) * horizontal(a, c)) / (4 * area)
}

/** Highest sensible speed for every metre of a closed loop.
 * Each bend sets its own limit. Walking backwards twice around the loop extends it
 * into the approach, so the rider brakes in time, even across the start line. */
export function cornerSpeed(path: Path) {
  const n = Math.ceil(path.length)
  const step = path.length / n
  const limits = Float64Array.from({ length: n }, (_, i) =>
    Math.min(FREE, Math.sqrt(LATERAL * radius(path, i * step))),
  )
  for (let i = 2 * n - 1; i >= 0; i--) {
    const next = limits[(i + 1) % n]
    limits[i % n] = Math.min(limits[i % n], Math.sqrt(next * next + 2 * BRAKING * step))
  }
  return (distance: number) => {
    const at = wrap(distance, path.length) / step
    const i = Math.floor(at) % n
    // Interpolate the squared speed, which is linear in distance while braking.
    const a = limits[i] ** 2,
      b = limits[(i + 1) % n] ** 2
    return Math.sqrt(a + (b - a) * (at - Math.floor(at)))
  }
}
