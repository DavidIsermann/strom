import { azimuth, Batch, type P } from '../messe/geometry'
import { circuits, type Circuit } from '../world/course'
import { offset, seeded } from '../world/path'

export type Ground = (x: number, z: number) => number
export const steel = 1,
  timber = 2,
  lens = 3,
  canvas = 4,
  turf = 5

/** Stations before the seam are negative. u runs along the avenue, v to
 * the rider's right. Only the small rigid objects use a tangent plane. */
export function site(course: Circuit, ground: Ground, start: number) {
  function foot(s: number, r: number): P {
    const { x, z } = offset(course.at(s), r)
    return [x, ground(x, z), z]
  }
  function frame(s: number, r: number, turn = 0) {
    const [x, y, z] = foot(s, r)
    const { dx, dz } = course.at(s)
    const yaw = Math.atan2(-dz, dx) + turn
    const local = azimuth(yaw, x, z)
    return {
      p: (u: number, h: number, v: number) => local(u, h + y, v),
      box(
        u: number,
        v: number,
        w: number,
        d: number,
        low: number,
        high: number,
        color: number,
        kind = 0,
      ) {
        const [a, , b] = local(u, 0, v)
        body.box(a, b, w, d, y + low, y + high, color, kind, yaw)
      },
    }
  }
  const body = new Batch()
  const leaves = new Batch()
  return { ground, body, leaves, foot, frame, rand: seeded(1560 + start) }
}

export type Site = ReturnType<typeof site>

// Keep the existing tree at the corner of the restaurant, and leave the
// waiting areas and the forest path (OSM 25507959) to their own stages.
export const treeExclusions = [
  [-65.5, 14.2, 3.4],
  [-61.5, 17.8, 2.7],
  [-17, 7.9, 1.4],
  [-8, 10.1, 1.2],
  [10, 9.2, 1.35],
  [18.4, 9.7, 1.2],
  [27.5, -41, 0.6],
  // Only the shrubs that poke through the steel or across the footway.
  ...[-2.4, 2.1, 7.9, 111.3, 191.7, 202.4, 264].map((s) => [s, -7.5, 0.38]),
].map(([s, r, radius]) => {
  const { x, z } = offset(circuits.havel.at(s), r)
  return { x, z, radius }
})
