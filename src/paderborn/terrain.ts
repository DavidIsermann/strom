import * as T from 'three'
import { disposeGroup, Surface } from '../world/geometry'
import type { Circuit } from '../world/course'
import type { Checkpoint } from '../world/assembly'
import type { XYZ } from '../world/path'
import { depth, width, type Field } from './field'
import { groundMaterial } from './vegetation/ground'
import { tile } from './terrainTile'

export { grain } from './terrainTile'

export async function landscape(course: Circuit, field: Field, step: Checkpoint) {
  const root = new T.Group()
  root.name = 'Paderborn · Gelände'
  const soil = await groundMaterial()
  const span = 24
  try {
    for (let j = 0; j < depth; j += span) {
      for (let i = 0; i < width; i += span) root.add(tile(field, i, j, span, soil.material))
      if (j % (span * 3) === 0) await step()
    }
    const { westBank: left, eastBank: right } = course.geography
    const stream = new Surface(6)
    // Reach below both banks, so that the ground alone draws the water's edge.
    const wide = (a: XYZ, b: XYZ) => ({ x: a.x + (a.x - b.x) * 0.2, y: a.y, z: a.z + (a.z - b.z) * 0.2 })
    for (let i = 1; i < left.length; i++)
      stream.quad(
        wide(left[i - 1], right[i - 1]),
        wide(right[i - 1], left[i - 1]),
        wide(right[i], left[i]),
        wide(left[i], right[i]),
        0,
        i,
        12.6,
        1,
      )
    stream.build(
      root,
      new T.MeshStandardMaterial({ color: 0x537a78, roughness: 0.27, side: T.DoubleSide }),
      'Alme',
    )
    return {
      root,
      update() {},
      dispose() {
        disposeGroup(root)
        soil.dispose()
      },
    }
  } catch (e) {
    disposeGroup(root)
    soil.dispose()
    throw e
  }
}
