import * as T from 'three'
import { disposeGroup } from '../world/geometry'
import type { Checkpoint } from '../world/assembly'
import type { Field } from './lakeField'
import { tile, grain } from './terrainTile'
export async function landscape(field: Field, step: Checkpoint) {
  const root = new T.Group()
  root.name = 'Paderborn · Gelände'
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    map: grain(438, 0.52),
  })
  material.userData.roadLight = true
  const { width, depth } = field
  const span = 24
  try {
    for (let j = 0; j < depth; j += span) {
      for (let i = 0; i < width; i += span) root.add(tile(field, i, j, span, material, true))
      if (j % (span * 3) === 0) await step()
    }
    return {
      root,
      update() {},
      dispose() {
        disposeGroup(root)
      },
    }
  } catch (e) {
    disposeGroup(root)
    throw e
  }
}
