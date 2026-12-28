import * as T from 'three'
import type { Post } from './kerbs'
import type { Well } from './tree-wells'
import type { Circuit } from '../world/course'
import { disposeGroup } from '../world/geometry'
import type { Stage } from '../world/renderer'
import { buildPavement, streetLevel, type Ground } from './pavement'
import { avus } from './avus'
import { streets } from './street'
import { traffic } from './traffic'
import survey from './streets.json'

export { treeExclusions } from './street'

export function createEichkamp(
  course: Circuit,
  ground: Ground,
  wells: readonly Well[] = [],
  posts: readonly Post[] = [],
): Stage {
  const root = new T.Group()
  root.name = 'Berlin · Heerstraße und Eichkamp'
  const level = streetLevel(course, ground)
  const { motorway, opening } = avus(level)
  const pavement = buildPavement(root, level, ground, motorway, course, survey.spaces, wells, posts)
  const props = streets(root, level, opening)
  const cars = traffic(root, course, level, motorway)
  const tiles = [...pavement, ...props.meshes].map((mesh) => {
    const { center, radius } = mesh.geometry.boundingSphere!
    const street = mesh.geometry.userData.distantCount as number | undefined
    return {
      mesh,
      x: center.x,
      z: center.z,
      street,
      near: (radius + 82) ** 2,
      max: (radius + (street ? 255 : 185)) ** 2,
    }
  })
  let disposed = false
  function update(x: number, z: number, time: number) {
    if (disposed) return
    let visible = false
    for (const t of tiles) {
      const d = (x - t.x) ** 2 + (z - t.z) ** 2
      t.mesh.visible = d < t.max
      if (t.street && t.mesh.visible) t.mesh.geometry.setDrawRange(0, d < t.near ? Infinity : t.street)
      visible ||= t.mesh.visible
    }
    visible = props.update(x, z) || visible
    root.visible = visible
    if (visible) cars.update(x, z, time)
  }
  update(course.points[0].x, course.points[0].z, 0)
  return {
    root,
    update,
    pendants: props.pendants,
    setDusk(enabled) {
      props.setDusk(enabled)
      cars.setDusk(enabled)
    },
    dispose() {
      if (disposed) return
      disposed = true
      disposeGroup(root)
    },
  }
}
