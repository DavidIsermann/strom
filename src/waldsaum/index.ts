import { Group, Mesh } from 'three'
import { Builder } from '../kaiserswerth/fabric'
import { fittingsMaterial, samples } from '../landwege/surfaces'
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import { atlas, setUV } from './atlas'
import { flight, furnish } from './furniture'
import { junction, station, way } from './schildhorn'
import { arms, places, stairs } from './sites'
import { Tracks, pathMaterial } from './tracks'
import type { Ground } from './types'

export { exclusions } from './exclusions'

/** Side paths and incidental detail along Königsweg and Havelchaussee. */
export function createWaldsaum(course: Circuit, ground: Ground): Stage {
  const root = new Group()
  root.name = 'Grunewald · Waldsaum'
  const grain = samples(),
    labels = atlas()
  const timber = fittingsMaterial(grain, labels)
  timber.name = 'Grunewald · Holz, Metall und Schilder'
  const soil = pathMaterial(grain)
  // The street lamp on the corner at Schildhorn reaches this one tile.
  const lit = [fittingsMaterial(grain, labels), pathMaterial(grain)]
  lit[0].userData.roadLight = 'figure'
  lit[1].userData.roadLight = true
  const corner = Math.floor(station / 110)
  const tiles: { mesh: Mesh; limit: number; counts?: number[]; paths?: number }[] = []
  const patches = new Map<number, Tracks>()
  const models = new Map<number, Builder>()
  function batch<T>(map: Map<number, T>, s: number, make: new () => T) {
    const number = Math.floor(s / 110)
    let target = map.get(number)
    if (!target) map.set(number, (target = new make()))
    return target
  }
  for (const arm of arms) if (arm[0] !== way) batch(patches, arm[1], Tracks).append(course, ground, arm)
  junction(batch(models, station, Builder), batch(patches, station, Tracks), course, ground)
  for (const place of places)
    furnish(batch(models, place[2], Builder), batch(patches, place[2], Tracks), ground, place)
  stairs.forEach((axis, i) =>
    flight(batch(models, i === 0 ? 8285 : 15232, Builder), ground, axis, i === 1),
  )

  function add(mesh: Mesh, s: number, limit: number, counts?: number[], paths?: number) {
    mesh.name = 'Waldsaum · ' + (counts ? 'Ausstattung ' : 'Wege ') + s * 110
    mesh.matrixAutoUpdate = false
    mesh.receiveShadow = true
    root.add(mesh)
    const r = mesh.geometry.boundingSphere!.radius
    tiles.push({ mesh, limit: (r + limit) ** 2, counts, paths })
  }
  for (const [s, tile] of patches)
    add(
      new Mesh(tile.build(), s === corner ? lit[1] : soil),
      s,
      tile.pathCount ? 149 : 55,
      undefined,
      tile.pathCount,
    )
  for (const [s, tile] of models) {
    const { geometry, counts } = tile.build()
    setUV(geometry)
    add(new Mesh(geometry, s === corner ? lit[0] : timber), s, 198, counts)
  }
  patches.clear()
  models.clear()

  function update(x: number, z: number) {
    root.visible = false
    for (const { mesh, limit, counts, paths } of tiles) {
      const { center, radius: r } = mesh.geometry.boundingSphere!
      const d = (x - center.x) ** 2 + (z - center.z) ** 2
      mesh.visible = d < limit
      if (!mesh.visible) continue
      root.visible = true
      if (counts) {
        mesh.castShadow = d < (63 + r) ** 2
        mesh.geometry.setDrawRange(0, counts[d < (36 + r) ** 2 ? 2 : d < (104 + r) ** 2 ? 1 : 0])
      } else mesh.geometry.setDrawRange(0, d < (55 + r) ** 2 ? Infinity : paths!)
    }
  }
  update(course.points[0].x, course.points[0].z)
  return {
    root,
    update,
    dispose() {
      if (!tiles.length) return
      root.removeFromParent()
      root.clear()
      for (const { mesh } of tiles) mesh.geometry.dispose()
      tiles.length = 0
      timber.dispose()
      soil.dispose()
      for (const material of lit) material.dispose()
      labels.dispose()
      grain.dispose()
    },
  }
}
