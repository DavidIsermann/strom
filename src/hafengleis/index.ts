import { Group } from 'three'
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import { bridgehead } from './bridgehead'
import { freight } from './freight'
import { Harbour, type Ground } from './geometry'
import { paving } from './paving'
import { harbourRail } from './rail'
import { finish } from './surfaces'
import { workshops } from './workshops'

export function createHarbourEdge(course: Circuit, ground: Ground): Stage {
  const root = new Group()
  root.name = 'Krefeld · Bataverstraße und Hafenbahn'
  if (course.id !== 'long') {
    root.visible = false
    return {
      root,
      update() {},
      dispose() {
        root.removeFromParent()
      },
    }
  }
  const site = new Harbour(course, ground)
  paving(site)
  harbourRail(site)
  workshops(site)
  freight(site)
  bridgehead(site)
  const material = finish()
  const tiles = Array.from(site.cells, ([station, b]) => b.finish(material, 'Hafengleis · ' + station))
  site.cells.clear()
  for (const tile of tiles) root.add(tile.mesh)
  let disposed = false
  function update(x: number, z: number) {
    root.visible = !disposed && tiles.length > 0 && x > -8650 && x < -4360 && z > -13400 && z < -10900
    if (root.visible) for (const tile of tiles) tile.update(x, z)
  }
  function dispose() {
    if (disposed) return
    disposed = true
    root.visible = false
    root.removeFromParent()
    for (const { mesh } of tiles) mesh.geometry.dispose()
    tiles.length = 0
    root.clear()
    material.map?.dispose()
    material.dispose()
  }
  update(0, 0)
  return { root, update, dispose, lamps: site.lamps }
}
