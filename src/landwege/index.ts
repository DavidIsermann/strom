import { Group, Mesh, type BufferGeometry } from 'three'
import { Path, type XYZ } from '../world/path'
import type { Stage } from '../world/renderer'
import type { Ground } from '../deichweg/profile'
import { layout } from './layout'
import { printSigns, setLettering } from './signs'
import { fittingsMaterial, pathMaterial, samples } from './surfaces'
import type { Clearing } from './tracks'

type Geography = { route: readonly XYZ[] }
type CountryDetails = Stage & { vergeExclusions: Clearing[] }

export function createCountryDetails(geography: Geography, ground: Ground): CountryDetails {
  const root = new Group()
  root.name = 'Landwege · Meerbusch und Duisburger Süden'
  const { fittings, surfaces, clear, extended } = layout(new Path(geography.route), ground)
  const map = samples(),
    lettering = printSigns()
  const solids = fittingsMaterial(map, lettering),
    paths = pathMaterial(map)
  const tiles: { mesh: Mesh; counts?: number[]; limit: number; pathCount: number }[] = []
  function add(s: number, geometry: BufferGeometry, counts?: number[], pathCount = 0) {
    const mesh = new Mesh(geometry, counts ? solids : paths)
    const { radius } = geometry.boundingSphere!
    mesh.name = (counts ? 'Landwege · Ausstattung ' : 'Landwege · Abzweige ') + s
    mesh.matrixAutoUpdate = false
    mesh.receiveShadow = true
    root.add(mesh)
    const farm = counts && extended.has(s)
    tiles.push({
      mesh,
      counts,
      pathCount,
      limit: (radius + (farm ? 480 : counts ? 225 : pathCount ? 155 : 48)) ** 2,
    })
  }
  for (const [s, builder] of fittings) {
    const { geometry, counts } = builder.build()
    setLettering(geometry)
    add(s, geometry, counts)
  }
  for (const [s, tracks] of surfaces) add(s, tracks.build(), undefined, tracks.pathCount)
  function update(x: number, z: number, _timeSeconds: number) {
    root.visible = false
    for (const { mesh, counts, limit, pathCount } of tiles) {
      const { center, radius } = mesh.geometry.boundingSphere!
      const d = (center.x - x) ** 2 + (center.z - z) ** 2
      mesh.visible = d < limit
      if (!mesh.visible) continue
      root.visible = true
      if (!counts) {
        mesh.geometry.setDrawRange(0, d < (48 + radius) ** 2 ? Infinity : pathCount)
        continue
      }
      mesh.castShadow = d < (65 + radius) ** 2
      const level = d < (36 + radius) ** 2 ? 2 : d < (104 + radius) ** 2 ? 1 : 0
      mesh.geometry.setDrawRange(0, counts[level])
    }
  }
  update(geography.route[0].x, geography.route[0].z, 0)
  return {
    root,
    update,
    vergeExclusions: clear,
    dispose() {
      if (!tiles.length) return
      root.removeFromParent()
      root.clear()
      for (const { mesh } of tiles) mesh.geometry.dispose()
      tiles.length = 0
      map.dispose()
      lettering.dispose()
      solids.dispose()
      paths.dispose()
    },
  }
}
