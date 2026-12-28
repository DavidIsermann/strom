import { Group } from 'three'
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import { Batch, type Ground } from './batch'
import { fields } from './crops'
import { farm } from './stock'
import { animateHorses } from './grazing'
import { margins, pollards, pastureEdges } from './margins'
import { materials, reach } from './material'

export function createFields(course: Circuit, ground: Ground): Stage {
  const root = new Group()
  root.name = 'Ackerbogen · Mündelheim bis Bockum'
  root.visible = false
  if (course.id !== 'long')
    return {
      root,
      update() {},
      dispose() {
        root.removeFromParent()
      },
    }
  const m = materials()
  const surface = new Batch(false, 100000),
    rim = new Batch(true, 42000),
    close = new Batch(true, 135000)
  fields(course, ground, surface, rim, close)
  const solid = new Batch(false, 13000),
    foliage = new Batch(true, 18000)
  margins(course, ground, surface, rim, close)
  pastureEdges(course, ground, surface, close)
  const horses = farm(course, ground, solid, surface)
  pollards(course, ground, solid, foliage)
  const batches = [
    solid.build('Ackerbogen · Weiden und Ballen', m.objects, reach.farm, true),
    foliage.build('Ackerbogen · Gehölze', m.hedges, reach.trees, true),
    surface.build('Ackerbogen · Schläge', m.stands, reach.stand),
    rim.build('Ackerbogen · Feldränder', m.edges, reach.edge),
    close.build('Ackerbogen · Ähren', m.close, reach.close),
  ]
  const animals = batches[0].mesh
  const pose = animateHorses(horses, animals.geometry)
  animals.customDepthMaterial = m.solidDepth
  batches[1].mesh.customDepthMaterial = m.depth
  for (const { mesh } of batches) root.add(mesh)
  function update(x: number, z: number, seconds: number) {
    m.viewer.set(x, z, seconds)
    root.visible = false
    for (const batch of batches) if (batch.select(x, z)) root.visible = true
    if (root.visible && animals.visible) pose(x, z, seconds)
  }
  return {
    root,
    update,
    dispose() {
      if (!batches.length) return
      root.removeFromParent()
      root.clear()
      for (const { mesh } of batches) mesh.geometry.dispose()
      batches.length = 0
      m.dispose()
    },
  }
}
