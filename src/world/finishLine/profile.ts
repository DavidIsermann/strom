import { sections, spans } from '../../havel-course'
import { roadWidth } from '../../havelweg/profile'
import type { Circuit } from '../course'
import { mix, wrap, type Section } from '../path'

/** Lateral extent of the riding surface, measured from the riding line, positive to the right. */
export type Carriageway = {
  left: number
  right: number
  /** Height of the pavement above the riding line. */
  height(right: number): number
}

const havel = roadWidth(sections, spans)
const flat = () => 0
/** Riding lines on the common dike are 2.8 m apart, 1.4 m on either side of its axis. */
const lane = 1.4
/** The dike pavement fans out at its forks. Stay on the rider's own strip there. */
const fork = 24

/** The rider going the other way on the same dike. Both lines keep their own height. */
function opposite(course: Circuit, s: number, p: Section) {
  if (!('shared' in course.geography)) return
  const { shared } = course.geography
  const i = shared.findIndex(({ from, to }) => s > from + fork && s < to - fork)
  if (i < 0) return
  const a = shared[i],
    b = shared[1 - i]
  const guess = b.to - ((s - a.from) * (b.to - b.from)) / (a.to - a.from)
  const q = course.at(guess)
  const { y } = course.position(guess + (p.x - q.x) * q.dx + (p.z - q.z) * q.dz)
  return { rise: y - p.y, outbound: !i }
}

export function carriageway(course: Circuit, metres: number, p = course.at(metres, 3.8)): Carriageway {
  const s = wrap(metres, course.length)
  if (course.id === 'havel') {
    const { left, right } = havel(s)
    return { left, right, height: flat }
  }
  if (course.id !== 'long') return { left: -2, right: 2, height: flat }
  const other = opposite(course, s, p)
  if (!other) {
    const narrow =
      'shared' in course.geography &&
      course.geography.shared.some(({ from, to }) => s > from - 2 * fork && s < to + 2 * fork)
    const half = narrow || s > course.length - 2 * fork ? 1.2 : 1.6
    return { left: -half, right: half, height: flat }
  }
  const { rise, outbound } = other
  // The axis has the height of the outbound line.
  const [from, to] = outbound ? [-2 * lane, -lane] : [-lane, 0]
  return {
    left: -4.1,
    right: 1.3,
    height: (r) => mix(rise, 0, Math.min(1, Math.max(0, (r - from) / (to - from)))),
  }
}
