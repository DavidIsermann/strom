import type { Pedestrian } from '../promenade-people'
import type { Circuit } from '../world/course'
import { offset, type XYZ } from '../world/path'

export type Ground = (x: number, z: number) => number
export const seatPad = 0.018
export type Point = [x: number, y: number, z: number]
export type Picnic = 'basket' | 'match' | 'tea'

// Coordinates on the blanket, in metres. Forward is -Z, as for the shared people.
export function patch(course: Circuit, ground: Ground, station: number, right: number, yaw: number) {
  const section = course.at(station)
  const { x, z } = offset(section, right)
  const y = ground(x, z)
  const heading = Math.atan2(-section.dx, -section.dz) + yaw
  const c = Math.cos(heading),
    s = Math.sin(heading)
  function world(u: number, v: number) {
    return { x: x + u * c + v * s, z: z - u * s + v * c }
  }
  function floor(u: number, v: number) {
    const p = world(u, v)
    return ground(p.x, p.z) - y
  }
  function guest(u: number, v: number, angle: number, seat = false): Pedestrian {
    return {
      ...world(u, v),
      y: y + floor(u, v) + (seat ? seatPad : 0),
      action: seat ? 'sit' : 'stand',
      heading: heading + angle,
    }
  }
  return { x, y, z, heading, floor, guest }
}
export type Patch = ReturnType<typeof patch>

// Short segments of mapped paths (© OpenStreetMap contributors, ODbL 1.0, README).
// A constant translation per partner lets groupSpeeds link the pair.
// Heights are independent, including on the way back and across the camber.
function pair(ground: Ground, action: 'walk' | 'run', line: [number, number][]): Pedestrian[] {
  const [x0, z0] = line[0],
    [xn, zn] = line.at(-1)!
  const heading = Math.atan2(x0 - xn, z0 - zn)
  const dx = Math.sin(heading),
    dz = Math.cos(heading)
  return [-1, 1].map((side) => {
    const points: XYZ[] = []
    function add(x: number, z: number) {
      x += side * (0.55 * dz + 0.17 * dx)
      z += side * (-0.55 * dx + 0.17 * dz)
      points.push({ x, y: ground(x, z), z })
    }
    add(x0, z0)
    for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i - 1],
        [u, v] = line[i]
      const n = Math.ceil(Math.hypot(u - x, v - z) / 0.8)
      for (let j = 1; j <= n; j++) add(x + ((u - x) * j) / n, z + ((v - z) * j) / n)
    }
    return { ...points[0], heading, action, path: points.slice(1) }
  })
}

export function trails(course: Circuit, ground: Ground) {
  const people = [
    // The worn path leading away from the riding line on the Oberkassel meadow.
    ...pair(ground, 'walk', [
      [-412, -293.06],
      [-402, -302.79],
    ]),
    // Golzheim, under the avenue, running towards the rider.
    ...pair(ground, 'run', [
      [-51.96, -1133.22],
      [-59.77, -1163.79],
      [-64.25, -1178.05],
    ]),
  ]
  if (course.id === 'north')
    people.push(
      ...pair(ground, 'run', [
        [-525.44, -675.74],
        [-521.8, -655.06],
      ]),
      ...pair(ground, 'walk', [
        [-2702.92, -2482],
        [-2708.42, -2491.8],
        [-2715, -2501.7],
        [-2718.11, -2507.34],
      ]),
      ...pair(ground, 'run', [
        [-1835.57, -1932.2],
        [-1852.97, -1941.22],
        [-1865.38, -1946.86],
      ]),
    )
  return people
}
