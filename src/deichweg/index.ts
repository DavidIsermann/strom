import { Group } from 'three'
import { pavement } from './material'
import { build } from './mesh'
import { profiles, type Geography, type Ground } from './profile'

/** One shared bidirectional dike, the northern circuit and the closing bend. */
export function createDikeRoad(geo: Geography, ground: Ground) {
  const root = new Group()
  root.name = 'Deichweg · Golzheim – Uerdingen'
  const material = pavement()
  const parts = profiles(geo)
    .flatMap((rows) => build(rows, ground, material))
    .map((section) => {
      const { mesh } = section
      root.add(mesh)
      const { center, radius } = mesh.geometry.boundingSphere!
      return {
        ...section,
        x: center.x,
        z: center.z,
        near: (160 + radius) ** 2,
        limit: (1250 + radius) ** 2,
      }
    })

  function update(x: number, z: number, _timeSeconds: number) {
    for (const part of parts) {
      const d2 = (x - part.x) ** 2 + (z - part.z) ** 2
      part.mesh.visible = d2 <= part.limit
      if (part.mesh.visible) {
        const g = part.mesh.geometry
        if (d2 < part.near) g.setDrawRange(0, part.nearCount)
        else g.setDrawRange(part.farStart, g.index!.count - part.farStart)
      }
    }
  }

  update(geo.route[0].x, geo.route[0].z, 0)
  return {
    root,
    update,
    dispose() {
      if (!parts.length) return
      for (const { mesh } of parts) mesh.geometry.dispose()
      material.dispose()
      root.removeFromParent()
      root.clear()
      parts.length = 0
    },
  }
}
