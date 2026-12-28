import { Group, Mesh } from 'three'
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import type { Bank } from '../parlamentsufer/profile'
import { craneMaterial } from './material'
import { fittings, structure } from './model'
import { jib, locate } from './site'

/** Metres from the rider. Both inner switches happen unseen: no light mode lets
 * the crane into the shadow map beyond 92.4 m, and no camera is close enough
 * at 230 m to show a single fitting, see `arrival` in material.ts. Three culls
 * the shadow calls for as long as the crane is outside the map. */
export const ranges = { structure: 900, fittings: 230, shadow: 96 }

/** The crane of 1894 on the river side of the path at Parlamentsufer. */
export function createBilkerKran(
  course: Circuit,
  ground: (x: number, z: number) => number,
  profile?: Bank[],
): Stage {
  const root = new Group()
  root.name = 'Bilker Hafenkran'
  const site = locate(course, ground, profile)
  if (!site) return { root, update() {}, dispose: () => root.removeFromParent() }

  const { x, y, z } = site.centre
  const { material, map } = craneMaterial()
  const body = new Mesh(structure(site.footing - y), material)
  body.name = 'Bilker Hafenkran · Tragwerk und Führerhaus'
  const parts = new Mesh(fittings(), material)
  parts.name = 'Bilker Hafenkran · Rollen, Seile und Geländer'
  for (const mesh of [body, parts]) {
    mesh.receiveShadow = true
    mesh.position.set(x, y, z)
    // Local x follows the jib, local z points to its right.
    mesh.rotation.y = Math.atan2(-jib.z, jib.x)
    mesh.updateMatrix()
    mesh.matrixAutoUpdate = false
  }
  root.add(body, parts)

  let disposed = false
  function update(px: number, pz: number) {
    if (disposed) return
    const distance = Math.hypot(px - x, pz - z)
    body.visible = distance < ranges.structure
    parts.visible = distance < ranges.fittings
    body.castShadow = parts.castShadow = distance < ranges.shadow
  }
  update(course.points[0].x, course.points[0].z)
  return {
    root,
    update,
    dispose() {
      if (disposed) return
      disposed = true
      root.removeFromParent()
      root.clear()
      for (const mesh of [body, parts]) mesh.geometry.dispose()
      material.dispose()
      map.dispose()
    },
  }
}
