import * as T from 'three'
import type { Stage } from '../world/renderer'
import { disposeGroup, Surface } from '../world/geometry'
import type { Field } from './field'
import { streets } from './streets.json'
import { streetPieces } from './streets'
import { grain } from './terrain'

export { replaced } from './simpleHouses'

/** Side streets from OpenStreetMap, with and without the data package. */
export function sideStreets({ surface }: Field): Stage {
  const root = new T.Group()
  root.name = 'Paderborn · Nebenstraßen'
  const roads = new Surface(6)
  for (const row of streets)
    streetPieces(row, surface, ([a, b, c, d], uv) => roads.quad(a, b, c, d, ...uv))
  const material = new T.MeshStandardMaterial({
    color: 0x696963,
    roughness: 0.9,
    side: T.DoubleSide,
    map: grain(95, 0.45),
  })
  // Street lamps light these streets like the main road.
  material.userData.roadLight = true
  roads.build(root, material, 'Nebenstraßen')
  return {
    root,
    update() {},
    dispose() {
      disposeGroup(root)
    },
  }
}
