import type { Circuit } from '../world/course'
import type { XYZ } from '../world/path'

/** Oblique plan in a fixed 600 × 360 view. Keep the route centred as the
 * selected start moves and show the bridge decks above the bank lines. */
export function assemblyPlan(course: Circuit, start: number) {
  const angle = ((course.id === 'long' ? -28 : 23) * Math.PI) / 180
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const east = (p: XYZ) => p.x * c - p.z * s
  const south = (p: XYZ) => (p.x * s + p.z * c) * 0.61
  const count = 540
  const points = Array.from({ length: count }, (_, i) =>
    course.position(start + (course.length * i) / count),
  )
  const xs = points.map(east)
  const ys = points.map(south)
  const left = Math.min(...xs),
    top = Math.min(...ys)
  const w = Math.max(...xs) - left,
    h = Math.max(...ys) - top
  const scale = Math.min(458 / w, 236 / h)
  const x = (p: XYZ) => 300 + (east(p) - left - w / 2) * scale
  const y = (p: XYZ) => 185 + (south(p) - top - h / 2) * scale
  const floor = Math.min(...points.map((p) => p.y))
  const deck = (p: XYZ) => y(p) - 7 - Math.min(22, (p.y - floor) * 1.2)
  function path(nodes: readonly XYZ[], height = y) {
    return nodes.map((p, i) => (i ? 'L' : 'M') + x(p).toFixed(1) + ' ' + height(p).toFixed(1)).join('')
  }
  const { eastBank, westBank, basins } = course.geography
  const water = [eastBank.concat([...westBank].reverse()), ...basins]
    .filter((line) => line.length >= 3)
    .map((line) => path(line) + 'Z')
    .join('')
  const pins = points
    .filter((_, i) => i % 9 === 0)
    .map((p) => path([p]) + 'V' + deck(p).toFixed(1))
    .join('')
  return {
    water,
    base: path(points) + 'Z',
    route: path(points, deck) + 'Z',
    pins,
    start: [x(points[0]), deck(points[0])],
  }
}
