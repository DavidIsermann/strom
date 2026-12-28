import { riverFinish } from '../kaiserufer/fronts'
import { Group, Mesh, Uniform } from 'three'
import type { Box3 } from 'three'
import { TileGeometry } from './geometry'
import { createFacadeMaterial } from './material'
import { createShadowAtlas } from './shadows'
import { prepareSite, readRoofs } from './site'
import type { CityOptions } from './site'
import buildings from './rhine.json'
import occlusion from './occlusion.json'

const SIZE = 620
const RANGE = 1500

/** Düsseldorf's two riverfronts. All positions are in the course's local metre grid. */
export function createCity(options: CityOptions): {
  root: Group
  setDusk(enabled: boolean): void
  update(x: number, z: number): void
  dispose(): void
} {
  const root = new Group()
  root.name = 'Düsseldorf · Rheinufer'
  const { texture, patches } = createShadowAtlas()
  const dusk = new Uniform(false)
  const material = createFacadeMaterial(texture, dusk)
  const ground = prepareSite(options)
  const cells = new Map<string, number[]>()
  for (const [index, row] of buildings.entries()) {
    if (options.exclude?.(row[0], row[1])) continue
    const key = `${Math.floor(row[0] / SIZE)}/${Math.floor(row[1] / SIZE)}`
    let rows = cells.get(key)
    if (!rows) cells.set(key, rows = [])
    rows.push(index)
  }

  const tiles: { mesh: Mesh; box: Box3; coreCount: number; total: number }[] = []
  for (const [key, rows] of cells) {
    const builder = new TileGeometry()
    for (const index of rows) {
      const row = buildings[index]
      const roofs = readRoofs(row)
      const base = ground(row[0], row[1], roofs)
      if (base !== null) {
        builder.add(row, roofs, base, occlusion[index], patches.get(index), riverFinish(row[0], row[1]))
      }
    }
    const { geometry, coreCount } = builder.finish()
    if (!coreCount) {
      geometry.dispose()
      continue
    }
    const mesh = new Mesh(geometry, material)
    mesh.name = `Rhein ${key}`
    root.add(mesh)
    tiles.push({ mesh, box: geometry.boundingBox!, coreCount, total: geometry.index!.count })
  }

  function update(x: number, z: number) {
    for (const { mesh, box, coreCount, total } of tiles) {
      const dx = Math.max(box.min.x - x, 0, x - box.max.x)
      const dz = Math.max(box.min.z - z, 0, z - box.max.z)
      const d2 = dx * dx + dz * dz
      mesh.visible = d2 <= RANGE * RANGE
      mesh.castShadow = mesh.receiveShadow = d2 < 125 * 125
      mesh.geometry.setDrawRange(0, d2 < 480 * 480 ? total : coreCount)
    }
  }

  let disposed = false
  function dispose() {
    if (disposed) return
    disposed = true
    for (const { mesh } of tiles) mesh.geometry.dispose()
    tiles.length = 0
    texture.dispose()
    material.dispose()
    root.clear()
    root.removeFromParent()
  }

  const start = options.route[0]
  update(start?.x ?? 0, start?.z ?? 0)
  function setDusk(enabled: boolean) {
    dusk.value = enabled
  }
  return { root, update, setDusk, dispose }
}
