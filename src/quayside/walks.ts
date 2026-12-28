import { offset, type XYZ } from '../world/path'
import type { Walker } from '../world/quay'
import { atLevel, type Side } from './profile'
import { visitors } from './visitors'

/** Separate walking corridors on the paved shelf and the upper promenade.
 * Use the mesh stations including the lap seam. Never send actors down a stair. */
export function walks(section: (i: number) => Side, people: Walker[]) {
  function path(start: number, end: number, lateral: number, run = false, pair = false) {
    const points: XYZ[] = []
    const direction = start < end ? 1 : -1
    for (let i = start; i !== end + direction; i += direction) {
      const a = section(i)
      points.push(lateral < 0 ? atLevel(a, -lateral, 0.018) : offset(a.p, lateral))
    }
    const add = (line: XYZ[]) =>
      people.push({ ...line[0], heading: 0, action: run ? 'run' : 'walk', path: line.slice(1) })
    add(points)
    if (pair) {
      // Constant translation preserves the paired gait used by createPeople.
      const { dx, dz } = section(start).p
      add(points.map((p) => ({ x: p.x - 0.87 * dz, y: p.y, z: p.z + 0.87 * dx })))
    }
  }
  for (let i = 0; i < 16; i++) {
    const start = -134 + 20 * i
    const end = start + 13 + (i % 3)
    path(i % 2 ? start : end, i % 2 ? end : start, 3.04, false, i % 4 === 2 || i === 7)
    if (i % 2 === 0) path(start + 6, end + 4, -3.19)
  }
  // Shorter groups along the broad stretch opposite the steps and restaurants.
  path(-23, -11, 5.17)
  path(4, -9, 6.34, false, true)
  path(6, 17, 5.19)
  path(21, 11, 6.42, false, true)
  path(30, 18, 4.95, true)
  path(36, 47, 4.84)
  path(71, 55, 4.96, true)
  path(86, 102, 4.96, false, true)
  visitors(section, people)
}
