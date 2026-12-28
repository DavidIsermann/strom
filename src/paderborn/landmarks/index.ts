import { Group, Mesh } from 'three'
import { Builder, fabric } from '../../kaiserswerth/fabric'
import type { Circuit } from '../../world/course'
import type { Stage } from '../../world/renderer'
import type { Field } from '../field'
import {
  abdinghof,
  busdorf,
  chapels,
  herzJesu,
  kirchborchen,
  marktkirche,
  michaelskloster,
  nordborchen,
  wewer,
} from './churches'
import { cathedral } from './dom'
import { paderDusk } from './dusk'
import { hamborn } from './hamborn'
import { gaukirche, market } from './markt'
import { shells } from './shell'

/** Metres from the middle of a site: fittings, façade ornament, silhouette. */
export const ranges = {
  /** Towers that stand above the roofs of the town. */
  tower: [125, 420, 3000],
  church: [110, 330, 1900],
  /** Low buildings that only show from their own street. */
  street: [95, 260, 700],
  castle: [100, 320, 1000],
} as const
/** Beyond the footprint of a site, shadows of its details are lost anyway. */
const SHADOW_MARGIN = 55

type Model = (m: Builder, ground: Field['ground']) => void
const sites: [name: string, ranges: readonly [number, number, number], build: Model][] = [
  ['Hoher Dom', ranges.tower, cathedral],
  ['Gaukirche und Gleseker-Haus', ranges.tower, gaukirche],
  ['Markt und Neptunbrunnen', ranges.street, market],
  ['Abdinghofkirche', ranges.church, abdinghof],
  ['Kirche des Michaelsklosters', ranges.street, michaelskloster],
  ['Alexius- und Bartholomäuskapelle', ranges.street, chapels],
  ['Marktkirche', ranges.church, marktkirche],
  ['Busdorfkirche', ranges.church, busdorf],
  ['Herz-Jesu-Kirche', ranges.church, herzJesu],
  ['Schloß Hamborn', ranges.castle, hamborn],
  ['Nordborchen · St. Laurentius', ranges.church, nordborchen],
  ['Kirchborchen · St. Michael', ranges.church, kirchborchen],
  ['Wewer · St. Johannes Baptist', ranges.church, wewer],
]

/** Houses replaced by these models. A building is left out if its centre, or the centre
 * of a single LoD2 part, lies within a circle. */
export const exclusions: { x: number; z: number; radius: number }[] = [
  ...Object.values(shells).flatMap((site) => site.circles),
  // Centres of the OSM outlines of cathedral, Gleseker-Haus and monastery church.
  [284.3, 460.8, 1.5],
  [279.9, 544.7, 1.5],
  [99, 323.9, 1.5],
].map(([x, z, radius]) => ({ x, z, radius }))

/** Filter for the rows of buildings.json: height, kind, then x and z in decimetres. */
export function replaced(row: number[]) {
  const n = (row.length - 2) / 2
  let x = 0,
    z = 0
  for (let i = 2; i < row.length; i += 2) {
    x += row[i] / 10 / n
    z += row[i + 1] / 10 / n
  }
  return exclusions.some((c) => Math.hypot(x - c.x, z - c.z) < c.radius)
}

export function createLandmarks(course: Circuit, field: Field): Stage {
  const root = new Group()
  root.name = 'Paderborn · Wahrzeichen'
  const { material, map } = fabric()
  material.name = 'Paderborn · Kalkstein, Schiefer, Kupfer und Glas'
  const setDusk = paderDusk(material)
  const batches = sites.map(([name, range, build]) => {
    const m = new Builder()
    build(m, field.ground)
    const { geometry, counts } = m.build()
    const mesh = new Mesh(geometry, material)
    mesh.name = name
    mesh.receiveShadow = true
    root.add(mesh)
    const { center, radius } = geometry.boundingSphere!
    return { mesh, x: center.x, z: center.z, radius, counts, range }
  })

  function update(x: number, z: number) {
    for (const { mesh, x: u, z: v, radius, counts, range } of batches) {
      const d = Math.hypot(x - u, z - v)
      mesh.visible = d < range[2]
      if (!mesh.visible) continue
      mesh.castShadow = d < radius + SHADOW_MARGIN
      mesh.geometry.setDrawRange(0, counts[d < range[0] ? 2 : d < range[1] ? 1 : 0])
    }
  }
  update(course.points[0].x, course.points[0].z)
  return {
    root,
    update,
    setDusk,
    dispose() {
      root.removeFromParent()
      for (const { mesh } of batches) mesh.geometry.dispose()
      batches.length = 0
      material.dispose()
      map.dispose()
      root.clear()
    },
  }
}
