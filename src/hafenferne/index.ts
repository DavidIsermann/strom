import { Group } from 'three'
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import { edge, plant, reliefHeight, type Ground } from './data'
import { land } from './land'
import { trees } from './trees'

/**
 * Far bank at Düsseldorf harbour for both city laps: the wooded Lausward, its power station
 * and, where the detailed terrain ends at the harbour, the river bend west of it.
 * DGM1, DOM1, DOP and LoD2, Geobasis NRW, dl-de/zero-2-0. See tools/hafenferne/README.md.
 */
export function createHafenferne(course: Circuit, ground: Ground): Stage {
  const root = new Group()
  root.name = 'Hafenferne'
  root.matrixAutoUpdate = false
  const stage = { root, update() {}, dispose() {} }
  // The Große Rheinschleife stays 2.3 km away from these trees, and Berlin has other coordinates.
  if (!course.downtownRhine) return stage

  // The terrain of the Rheinrunde answers 0 beyond its edge. The wider terrain of the
  // Löricker Runde and the fallback model have their own land there. Never draw it twice.
  const terrainEnds = ground(edge - 320, 700) === 0
  const surface: Ground = (x, z) => (terrainEnds && x < edge ? reliefHeight(x, z) : ground(x, z))
  const parts = [land(surface, terrainEnds), trees(plant(surface))]
  root.add(...parts.map((part) => part.mesh))
  let disposed = false
  return {
    ...stage,
    dispose() {
      if (disposed) return
      disposed = true
      root.removeFromParent()
      root.clear()
      for (const part of parts) part.dispose()
    },
  }
}
