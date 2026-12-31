import { Mesh, Raycaster, Vector3 } from 'three'
import { expect, it, vi } from 'vitest'
import { offset, Path } from '../world/path'
import { createHillRoad } from './road'
import { course, field } from './site.fixture'
import { streets } from './sites.json'
import { district } from './town'

vi.mock('../pack', () => ({ baseOnly: true }))

it('ends each B7 approach at its kerb and keeps both lanes clear at Schellbergweg', async () => {
  const road = createHillRoad(course, undefined, field.ground)
  const town = await district(field, async () => {}, { buildings: [], streets }, road)
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const meshes = [...town.root.children, ...road.root.children].filter(
    (m): m is Mesh => m instanceof Mesh,
  )
  for (const m of meshes) m.geometry.computeBoundingBox()
  function top(p: { x: number; z: number }) {
    ray.ray.origin.set(p.x, 150, p.z)
    return ray.intersectObjects(meshes, false)[0]?.object.name
  }
  try {
    // Metres from the mapped start, in the original direction of each way.
    // Probe the visible layer, including the apron above the side streets.
    for (const { way, walk, lanes, mark } of [
      { way: 632, mark: [1.5, 1.5], walk: [3.5, 6, 12], lanes: [[0.2, 3]] },
      { way: 1468, mark: [5, 1.575], walk: [1, 4.2], lanes: [[4.9, 12.2]] },
      { way: 1139, mark: [6.7, 1.575], walk: [11.6, 14], lanes: [[3.6, 10.9]] },
      {
        way: 1084,
        mark: [4, 1.475],
        walk: [2, 8, 9.8],
        lanes: [
          [3.8, 6.8],
          [10.9, 16.1],
        ],
      },
    ]) {
      const [, x, z, u, v] = streets[way]
      const axis = new Path(
        [
          { x: x / 10, z: z / 10, y: 0 },
          { x: u / 10, z: v / 10, y: 0 },
        ],
        false,
      )
      // Two dashed margins on the opposite lane, none at the dirt track.
      for (const side of [-1, 1]) {
        const name = top(offset(axis.at(mark[0]), side * mark[1]))
        if (way === 632) expect(name).toBe('Nebenstraßen')
        else expect(name, String(way)).toBe('Fahrstreifen')
      }
      for (const r of [-0.85, 0, 0.85]) {
        for (const d of walk) expect(top(offset(axis.at(d), r)), [way, d, r].join()).toBe('Fußwege')
        for (const [a, b] of lanes)
          for (let d = a; d <= b; d += 0.25)
            expect(['Nebenstraßen', 'Asphalt', 'Fahrstreifen'], [way, d, r].join()).toContain(
              top(offset(axis.at(d), r)),
            )
      }
    }
    for (const [s, start, end] of [
      [12360.4, 12359.03, 12361.72],
      [12394.6, 12393.13, 12396.07],
      [12749.4, 12748.08, 12751.07],
    ]) {
      for (const mark of [start, end])
        expect(top(offset(course.at(mark, 3.8), -4.67)), String(mark)).toBe('Markierungen')
      for (const ds of [-2.4, 2.4]) expect(top(offset(course.at(s + ds, 3.8), -3))).toBe('Trennstreifen')
      expect(top(offset(course.at(s, 3.8), -3))).toBe('Pflaster')
    }
  } finally {
    town.dispose()
    road.dispose()
  }
}, 30000)
