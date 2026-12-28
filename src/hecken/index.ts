import { Group, Mesh } from 'three'
import type { Stage } from '../world/renderer'
import type { Ground } from '../deichweg/profile'
import { Path } from '../world/path'
import { foliageAtlas } from './atlas'
import { materials } from './material'
import { grow } from './plants'

export function createHedges(
  geography: Pick<typeof import('../long-course'), 'route'>,
  ground: Ground,
): Stage {
  const root = new Group()
  root.name = 'Feldhecken · Wittlaer'
  const atlas = foliageAtlas()
  const { material, depth, riderTime } = materials(atlas)
  const layers = grow(new Path(geography.route), ground).map(
    ({ geometry, select, name, castShadow }) => {
      const mesh = new Mesh(geometry, material)
      mesh.name = name
      mesh.customDepthMaterial = depth
      mesh.castShadow = castShadow
      mesh.receiveShadow = true
      mesh.matrixAutoUpdate = false
      root.add(mesh)
      return { mesh, select }
    },
  )
  function update(x: number, z: number, seconds: number) {
    riderTime.set(x, z, seconds)
    root.visible = false
    for (const { mesh, select } of layers) {
      mesh.visible = select(x, z)
      if (mesh.visible) root.visible = true
    }
  }
  update(geography.route[0].x, geography.route[0].z, 0)
  return {
    root,
    update,
    dispose() {
      if (!layers.length) return
      root.removeFromParent()
      root.clear()
      for (const { mesh } of layers) mesh.geometry.dispose()
      layers.length = 0
      material.dispose()
      depth.dispose()
      atlas.dispose()
    },
  }
}
