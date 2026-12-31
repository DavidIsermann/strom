import * as T from 'three'
import { expect, it } from 'vitest'
import { createField } from '../paderborn/lakeField'
import grid from '../paderborn/lake-relief.json'
import { trees } from '../paderborn/lake-sites.json'
import { water } from '../paderborn/lakes.json'
import { circuits } from '../world/course'
import { stadium } from './index'

it('Seentour · separates the stand from the two pitches and from the tree layer', () => {
  const course = circuits.seentour
  const scene = stadium(createField(course, grid, water))
  try {
    const ray = new T.Raycaster()
    const down = new T.Vector3(0, -1, 0)
    const roof = scene.root.getObjectByName('Tribünendach')!
    for (const [x, z, name] of [
      [-3632, -3747, 'Ascheplatz'],
      [-3538, -3740, 'Rasenplatz'],
      [-3591, -3749, 'Tribünendach'],
    ] as const) {
      ray.set(new T.Vector3(x, 30, z), down)
      const top = ray.intersectObject(scene.root, true)[0]
      expect(top.object.name).toBe(name)
      if (top.object === roof) expect(top.point.y).toBeCloseTo(9, 0)
    }
    for (const [x, z] of trees) {
      if (Math.abs(x / 10 + 3591) > 14 || Math.abs(z / 10 + 3749) > 52) continue
      ray.set(new T.Vector3(x / 10, 30, z / 10), down)
      expect(ray.intersectObject(roof)).toHaveLength(0)
    }
    const p = course.at(14093)
    scene.update(p.x, p.z)
    expect(scene.root.visible).toBe(true)
    scene.update(0, 0)
    expect(scene.root.visible).toBe(false)
  } finally {
    scene.dispose()
  }
})
