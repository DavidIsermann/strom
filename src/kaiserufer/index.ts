import { Group, Mesh } from 'three'
import type { XYZ } from '../world/path'
import type { Circuit } from '../world/course'
import { Batch, type Ground } from './batch'
import { materials } from './material'
import { avenue, dyke, bend, wilhelm, friedrich, type Street } from './streets'
import { cecilien, ring, type Front } from './fronts'
import { garden, forecourts } from './gardens'
import { house } from './houses'
import { road } from './road'
import { southBend, northBend, southWilhelm, northWilhelm, luegplatz, type Plot } from './plots'
import { streetTrees } from './planting'
export { plantKaiserufer } from './planting'

export function createKaiserufer(course: Circuit, ground: Ground) {
  const root = new Group()
  root.name = 'Kaiserufer · Golzheim und Oberkassel'
  const lamps: XYZ[] = []
  const surfaces = materials()
  const tiles: { mesh: Mesh; counts: number[] }[] = []
  function block(
    name: string,
    street: Street,
    start: number,
    end: number,
    sites: Front[],
    plots?: Plot[],
  ) {
    const g = new Batch()
    const gates = plots?.map((plot) => plot[2]) ?? []
    for (const site of sites) {
      const at = street.project({ x: site.a[0], z: site.a[1] }).distance
      if (at < start || at >= end) continue
      house(g, site, ground)
      const gate = garden(g, street, site, ground)
      if (gate !== undefined) gates.push(gate)
    }
    if (plots) forecourts(g, street, ground, plots)
    road(g, street, ground, start, end, lamps, gates)
    const { geometry, counts } = g.build()
    const mesh = new Mesh(geometry, surfaces.material)
    mesh.customDepthMaterial = surfaces.depth
    mesh.name = name + ' · ' + start
    mesh.matrixAutoUpdate = false
    root.add(mesh)
    tiles.push({ mesh, counts })
  }
  if (course.id !== 'long') {
    for (const tree of streetTrees(ground)) surfaces.shade.canopy(tree, tree.height)
    const add = (name: string, street: Street, splits: number[], sites: Front[]) => {
      for (let i = 1; i < splits.length; i++) block(name, street, splits[i - 1], splits[i], sites)
    }
    add('Cecilienallee', avenue, [0, 126, 237, 369, avenue.length], cecilien)
    add('Kaiser-Friedrich-Ring', dyke, [0, 139, 286, 428, 578, dyke.length], ring)
    block('Bogen am Kaiser-Friedrich-Ring', bend, 0, 186, [], southBend)
    block('Bogen am Kaiser-Friedrich-Ring', bend, 186, bend.length, [], northBend)
    block('Kaiser-Wilhelm-Ring', wilhelm, 0, 264, [], southWilhelm)
    block('Kaiser-Wilhelm-Ring', wilhelm, 264, wilhelm.length, [], northWilhelm)
    block('Luegplatz', friedrich, 0, friedrich.length, [], luegplatz)
  }
  surfaces.shade.lights(lamps)
  function update(x: number, z: number) {
    for (const { mesh, counts } of tiles) {
      const { min, max } = mesh.geometry.boundingBox!
      const d2 = Math.max(0, min.x - x, x - max.x) ** 2 + Math.max(0, min.z - z, z - max.z) ** 2
      mesh.visible = d2 < 510 ** 2
      if (!mesh.visible) continue
      mesh.receiveShadow = mesh.castShadow = d2 < 62 ** 2
      mesh.geometry.setDrawRange(0, counts[d2 < 96 ** 2 ? 2 : d2 < 240 ** 2 ? 1 : 0])
    }
  }
  let disposed = false
  function dispose() {
    if (disposed) return
    disposed = true
    for (const { mesh } of tiles) mesh.geometry.dispose()
    tiles.length = 0
    surfaces.dispose()
    root.removeFromParent()
    root.clear()
  }
  function setDusk(enabled: boolean) {
    surfaces.dusk.value = enabled
  }
  update(course.points[0].x, course.points[0].z)
  return { root, lamps, update, setDusk, dispose }
}
