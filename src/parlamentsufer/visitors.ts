import type { Pedestrian } from '../promenade-people'
import { seat } from '../promenade-people/rig'
import { offset, type XYZ } from '../world/path'
import { benches } from './details'
import { walkWidth, type Bank } from './profile'

/** Paving, seats and pedestrians use the same finished section elevations.
 * The underlying height map can sit more than two metres below this walkway. */
export function riversideVisitors(list: Bank[], upper: XYZ[][]): Pedestrian[] {
  const people: Pedestrian[] = []
  function walk(points: XYZ[], action: 'walk' | 'run' = 'walk') {
    if (points.length < 2) return
    const [start, ...path] = points
    people.push({
      ...start,
      action,
      path,
      heading: Math.atan2(start.x - path[0].x, start.z - path[0].z),
    })
  }
  // Two friends from the Landtag, a runner coming from the harbour.
  for (const column of [1, 3]) walk(upper.slice(6, 27).map((row) => row[column]))
  walk(
    upper
      .slice(35, -5)
      .map((row) => row[2])
      .reverse(),
    'run',
  )

  for (const [from, to] of [
    [980, 1010],
    [1148, 1190],
    [1240, 1276],
    [1310, 1348],
  ]) {
    const path = list.filter((b) => b.p.distance >= from && b.p.distance <= to && b.strength === 1)
    walk(path.map(({ p, edge, level }) => ({ ...offset(p, edge - 1.18), y: level + 0.007 })))
  }
  for (const b of list) {
    if (b.strength !== 1) continue
    const { p, edge, level } = b
    // At zero yaw the rig looks down -Z. Everyone on the bench faces the Rhine.
    const facing = Math.atan2(p.dz, -p.dx)
    if (p.distance === benches[0] || p.distance === benches[2] || p.distance === benches[4]) {
      const pair = p.distance === benches[2]
      for (const along of pair ? [-0.46, 0.44] : [0.2]) {
        people.push({
          ...offset(p, edge - walkWidth + 0.42, 0, along),
          y: level + 0.45 - seat,
          heading: facing + (pair ? along * 0.4 : 0.08),
          action: 'sit',
        })
      }
    }
    if (p.distance === 1092 || p.distance === 1292) {
      people.push({
        ...offset(p, edge - 1.02),
        y: level + 0.005,
        heading: facing - 0.18,
        action: 'stand',
      })
    }
  }
  return people
}
