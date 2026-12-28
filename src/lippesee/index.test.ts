import * as T from 'three'
import { expect, it } from 'vitest'
import { lakeGeometry } from '../paderborn/lakes'
import { water } from '../paderborn/lakes.json'
import { boats, piers } from '../paderborn/shores.json'
import { circuits } from '../world/course'
import { lippesee } from './index'

const course = circuits.seentour

it('Seentour · moors the boats beside actual pontoons on the Lippesee water plane', () => {
  const shore = lippesee(course)
  const { geo } = lakeGeometry(water)
  const lake = new T.Mesh(geo, new T.MeshBasicMaterial())
  try {
    const deck = shore.root.getObjectByName('Stege')!
    const marina = shore.root.getObjectByName('Segelboote in Sande')!
    const ray = new T.Raycaster()
    const down = new T.Vector3(0, -1, 0)
    expect(piers.length).toBeGreaterThan(90)
    expect(boats.length).toBeGreaterThan(30)
    for (const [x, z, y, yaw] of boats) {
      shore.update(x / 10, z / 10)
      expect(marina.visible).toBe(true)
      for (const along of [-2.7, 0, 2.7]) {
        ray.set(new T.Vector3(x / 10 + along * Math.sin(yaw), 50, z / 10 + along * Math.cos(yaw)), down)
        expect(ray.intersectObject(deck)).toHaveLength(0)
        expect(ray.intersectObject(lake)[0].point.y).toBeCloseTo(y / 10, 3)
      }
    }
    const span = course.geography.spans.find((s) => s.name === 'Franz Dirksmeyer-Brücke')!
    const bridge = shore.root.getObjectByName(span.name)!
    const p = course.at((span.from + span.to) / 2)
    shore.update(p.x, p.z)
    expect(bridge.visible).toBe(true)
    expect(shore.lamps).toHaveLength(5)
    for (const lamp of shore.lamps) {
      const { distance, separation } = course.project(lamp)
      expect(distance).toBeGreaterThan(span.from)
      expect(distance).toBeLessThan(span.to)
      expect(separation).toBeCloseTo(3.01, 1)
    }
    shore.update(0, 0)
    expect(marina.visible).toBe(false)
    expect(bridge.visible).toBe(false)
  } finally {
    lake.material.dispose()
    geo.dispose()
    shore.dispose()
  }
})
