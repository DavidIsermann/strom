import { Group, Mesh } from 'three'
import { materials, reach } from '../ackerbogen/material'
import { fittingsMaterial, pathMaterial, samples } from '../landwege/surfaces'
import type { Clearing } from '../landwege/tracks'
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import { Places } from './places'
import { access } from './access'
import { dueker } from './dueker'
import { fields, ditch, banks } from './ground'
import { groves } from './groves'
import { flock, paddock } from './pasture'
import { enamel, print } from './signs'

type Lohausen = Stage & { vergeExclusions: Clearing[] }

export function createLohausen(course: Circuit, ground: (x: number, z: number) => number): Lohausen {
  const root = new Group()
  root.name = 'Lohausen · Deich und Feldmark'
  root.visible = false
  if (course.id !== 'long')
    return {
      root,
      vergeExclusions: [],
      update() {},
      dispose() {
        root.removeFromParent()
      },
    }
  const site = new Places(course, ground)
  const { vergeExclusions, lamps } = access(site)
  dueker(site)
  paddock(site)
  const trees = groves(site)
  const { tops, stalks } = fields(site)
  const { bed, reeds } = ditch(site)
  flock(site, bed)
  const grain = samples(),
    letters = enamel()
  const solids = fittingsMaterial(grain, letters),
    paths = pathMaterial(grain)
  const plants = materials()
  const batches = [
    tops.build('Lohausen · Ackerstreifen', plants.stands, reach.stand),
    ...stalks.map((b, i) => b.build('Lohausen · Feldränder ' + i, plants.edges, reach.edge)),
    bed.build('Lohausen · Graben und Schafe', plants.stands, reach.stand, true),
    reeds.build('Lohausen · Seggen', plants.edges, reach.edge),
    banks(site).build('Lohausen · Brückensäume', plants.edges, reach.edge),
    ...Array.from(trees, ([key, batch]) =>
      batch.build('Lohausen · Kronen ' + key, plants.hedges, reach.trees, true),
    ),
  ]
  for (const { mesh } of batches) {
    if (mesh.material === plants.hedges) mesh.customDepthMaterial = plants.depth
    root.add(mesh)
  }
  const tiles: { mesh: Mesh; counts?: number[]; limit: number; pathCount: number }[] = []
  for (const [key, builder] of site.fittings) {
    const { geometry, counts } = builder.build()
    print(geometry)
    const mesh = new Mesh(geometry, solids)
    mesh.matrixAutoUpdate = false
    mesh.name = 'Lohausen · Ausstattung ' + key
    mesh.receiveShadow = true
    root.add(mesh)
    const { radius } = geometry.boundingSphere!
    tiles.push({ mesh, counts, limit: (radius + 395) ** 2, pathCount: 0 })
  }
  for (const [key, tracks] of site.surfaces) {
    const mesh = new Mesh(tracks.build(), paths)
    mesh.matrixAutoUpdate = false
    mesh.receiveShadow = true
    mesh.name = 'Lohausen · Wege ' + key
    root.add(mesh)
    tiles.push({
      mesh,
      pathCount: tracks.pathCount,
      limit: (mesh.geometry.boundingSphere!.radius + (tracks.pathCount ? 154 : 48)) ** 2,
    })
  }
  return {
    root,
    vergeExclusions,
    lamps,
    update(x, z, seconds) {
      plants.viewer.set(x, z, seconds)
      root.visible = false
      for (const batch of batches) if (batch.select(x, z)) root.visible = true
      for (const { mesh, counts, limit, pathCount } of tiles) {
        const { center, radius } = mesh.geometry.boundingSphere!
        const d = (x - center.x) ** 2 + (z - center.z) ** 2
        mesh.visible = d < limit
        if (!mesh.visible) continue
        root.visible = true
        mesh.castShadow = !!counts && d < (radius + 56) ** 2
        const near = d < (radius + 48) ** 2
        mesh.geometry.setDrawRange(
          0,
          counts ? counts[near ? 2 : d < (radius + 124) ** 2 ? 1 : 0] : near ? Infinity : pathCount,
        )
      }
    },
    dispose() {
      if (!tiles.length) return
      root.removeFromParent()
      root.visible = false
      root.clear()
      for (const { mesh } of [...tiles, ...batches]) mesh.geometry.dispose()
      tiles.length = batches.length = 0
      for (const resource of [solids, paths, grain, letters, plants]) resource.dispose()
    },
  }
}
