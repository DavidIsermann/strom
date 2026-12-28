import { Group } from 'three'
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import { groves } from './groves'
import { skyline } from './skyline'

/** Berlin DGM1, Vegetationshöhen 2020, Forstbetriebskarte, LoD2 and
 * © OpenStreetMap contributors (ODbL). See tools/fernhain/README.md. */
export function createFernhain(course: Circuit, ground: (x: number, z: number) => number): Stage {
  const root = new Group()
  root.name = 'Berlin · Fernhain'
  const wood = groves(ground)
  const city = skyline(ground)
  root.add(wood.mesh, city.mesh)
  const start = course.points[0]
  wood.update(start.x, start.z)
  let disposed = false
  return {
    root,
    update: wood.update,
    setDusk(enabled) {
      city.dusk.value = enabled
    },
    dispose() {
      if (disposed) return
      disposed = true
      root.removeFromParent()
      root.clear()
      wood.dispose()
      city.dispose()
    },
  }
}
