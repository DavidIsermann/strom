import { Box3, type Mesh, type Object3D } from 'three'
import type { Circuit } from '../../src/world/course'
import { type Path } from '../../src/world/path'
import { photoRoom } from '../../src/world/photoCamera'
import { passages } from './passages'

/**
 * Calculate lateral room to either side of every actual road segment. A
 * triangle can cross the corridor even when all its vertices are outside.
 * Shrink the same grade-following prism as the normal clearance test.
 * The result is a conservative lower bound in metres, to 1/8 m precision.
 */
export function lateralRoom(path: Path) {
  const radius = 4
  const bins = path.distances.slice(0, -1).map((s) => [s, radius, radius])
  const index = new Map(bins.map((b) => [b[0], b]))
  const box = new Box3()
  let wind = 0
  const staged = passages(
    path,
    { left: radius, right: radius, floor: 0.26, height: 2.55 },
    (s, prism, triangle) => {
      const row = index.get(s)!
      box.copy(prism)
      for (const sign of [-1, 1]) {
        const col = sign < 0 ? 1 : 2
        let width = row[col] + wind
        // Only test discrete widths we could still improve. A far collision
        // with the opposite wall never reduces this side's available distance.
        while (width > 0) {
          box.min.x = sign < 0 ? -width : 0
          box.max.x = sign < 0 ? 0 : width
          if (!box.intersectsTriangle(triangle)) break
          width = Math.max(0, width - 0.125)
        }
        row[col] = Math.max(0, width - wind)
      }
    },
  )
  return {
    bins,
    observe(root: Object3D, include?: (mesh: Mesh) => boolean, foliage = false) {
      wind = foliage ? 0.25 : 0
      staged(root, include)
    },
  }
}

/** Keep the same margin for individual obstacles and complete live scenes.
 * Include a camera radius on either side of the measured road segment. */
export function obstructedOrbits(course: Circuit, room: ReturnType<typeof lateralRoom>) {
  const failures: number[] = []
  for (const [s, left, right] of room.bins) {
    for (let d = -4; d <= 8; d++) {
      if (
        photoRoom(course, s + d, false) + 0.38 > left ||
        photoRoom(course, s + d, true) + 0.38 > right
      ) {
        failures.push(Math.round(s))
        break
      }
    }
  }
  return failures
}
