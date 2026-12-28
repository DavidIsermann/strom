import type { Circuit } from '../world/course'
import type { Path } from '../world/path'

export const quayRange = 2100

export function gaugePoint(course: Path) {
  return course.at(course.project({ x: 6.91, z: 502.18 }).distance)
}

/** Same four-metre sections for the built wall and its bed across the lap seam. */
export function quaySections(course: Circuit) {
  const count = course.points.length
  let first = 0
  while (first > -count && course.werft(course.distances[count + first - 1])) first--
  const last = course.distances.findIndex((d) => !course.werft(d))
  const sections = Array.from({ length: last - first + 1 }, (_, j) => {
    const i = first + j
    const d = i < 0 ? course.distances[count + i] - course.length : course.distances[i]
    return course.at(d, 4.4)
  })
  return { first, last, sections }
}
