import { describe, expect, it, vi } from 'vitest'
import type { Mesh } from 'three'
import { createCity } from '../../src/city'
import { TileGeometry } from '../../src/city/geometry'
import { prepareSite, readRoofs } from '../../src/city/site'
import buildings from '../../src/city/rhine.json'
import light from '../../src/city/occlusion.json'
import { createShadowAtlas } from '../../src/city/shadows'

const point = (x: number, z: number) => ({ x, z, y: 6 })
const empty = { route: [], eastBank: [], westBank: [], landmarks: [] }
const square = [0, 0, 1, 123, 80, 4, -100, -100, -100, 100, 100, 100, 100, -100]

describe('CityGML conversion', () => {
  it('keeps roof pitch and omits the interior ridge wall', () => {
    const row = [0, 0, 1, 5, -100,
      4, -50, -50, 0, -50, 50, 0, 0, 50, 40, 0, -50, 40,
      4, 0, -50, 40, 0, 50, 40, 50, 50, 0, 50, -50, 0]
    const builder = new TileGeometry()
    builder.add(row, readRoofs(row), 6)
    const { geometry, coreCount } = builder.finish()
    expect(coreCount / 3).toBe(4 + 6 * 2)
    expect(geometry.boundingBox?.max.y).toBe(20)
    const normals = geometry.getAttribute('normal')
    expect(normals.getY(0)).toBeGreaterThan(0.7)
    expect(normals.getY(4)).toBeGreaterThan(0.7)
    geometry.dispose()
  })

  it('leaves courtyards open and closes their inner walls', () => {
    const row = [...square, -4, -30, -30, 30, -30, 30, 30, -30, 30]
    const builder = new TileGeometry()
    builder.add(row, readRoofs(row), 6)
    const { coreCount, geometry } = builder.finish()
    expect(coreCount / 3).toBe(8 + 8 * 2)
    geometry.dispose()
  })

  it('rejects crossings, close passes and enclosed points, even for sparse tracks', () => {
    const check = (route: ReturnType<typeof point>[]) =>
      prepareSite({ ...empty, route })(0, 0, readRoofs(square))
    expect(check([point(-80, 2), point(70, 2)])).toBeNull()
    expect(check([point(14, -20), point(14, 30)])).toBeNull()
    expect(check([point(1, 1)])).toBeNull()
    expect(check([point(-50, 17), point(50, 17)])).toBe(6)
  })

  it('keeps the river clear for both bank sample orders', () => {
    const westBank = [point(-120, -150), point(-120, 150)]
    const eastBank = [point(120, -150), point(120, 150)]
    for (const west of [westBank, westBank.slice().reverse()]) {
      const ground = prepareSite({ ...empty, westBank: west, eastBank })
      expect(ground(0, 0, readRoofs(square))).toBeNull()
      expect(ground(160, 0, readRoofs([160, ...square.slice(1)]))).toBe(6)
    }
  })

  it('keeps the core skyline and leaves the separately modelled sites open', () => {
    const contains = (x: number, z: number) => buildings.some(row =>
      Math.abs(row[0] - x) < 6 && Math.abs(row[1] - z) < 6 && Math.abs(row[4]) > 120)
    expect(contains(-121, 1052)).toBe(true)
    for (const [x, z] of [[75, 290], [110, 195], [177, -240], [-581, 1341], [-609, 1613],
      [-458, 1231], [-809, 1496], [-841, 1540], [-894, 1560]]) expect(contains(x, z)).toBe(false)
  })

  it('keeps the harbour basins free beyond the two main river polylines', () => {
    for (const [x, z] of [[-2004, 1183], [-1365, 1241], [-1139, 1607], [-806, 1419]]) {
      expect(buildings.some(row => Math.hypot(row[0] - x, row[1] - z) < 5)).toBe(false)
    }
  })

  it('matches baked occlusion and light patches to the generated vertices', () => {
    const { patches, texture } = createShadowAtlas()
    expect(light).toHaveLength(buildings.length)
    expect(patches.size).toBeGreaterThan(50)
    expect(texture.image.width).toBeLessThanOrEqual(2048)
    expect(texture.image.height).toBeLessThanOrEqual(2048)
    for (const [index, row] of buildings.entries()) {
      const builder = new TileGeometry()
      const shadows = patches.get(index)
      builder.add(row, readRoofs(row), 6, light[index], shadows)
      const { geometry } = builder.finish()
      if (geometry.getAttribute('position').count !== light[index].length) {
        throw new Error(`Rebake occlusion for building part ${index}`)
      }
      for (const patch of shadows ?? []) {
        expect(builder.fronts).toContain(patch.vertex)
        const uv = geometry.getAttribute('frontUV')
        expect(uv.getX(patch.vertex)).toBeGreaterThan(0)
        expect(uv.getX(patch.vertex + 1)).toBeLessThan(1)
        expect(uv.getY(patch.vertex + 2)).toBeLessThan(1)
      }
      geometry.dispose()
    }
    texture.dispose()
  })

  it('bounds submissions over both banks, culls far shadows and frees shared resources', () => {
    const city = createCity(empty)
    const tiles = city.root.children as Mesh[]
    expect(tiles.length).toBeGreaterThan(10)
    const shared = tiles[0].material
    if (Array.isArray(shared)) throw new Error('one material per tile expected')
    const dispose = vi.spyOn(shared, 'dispose')
    const geometryDispose = vi.spyOn(tiles[0].geometry, 'dispose')
    let peak = 0, calls = 0
    for (let x = -1800; x <= 250; x += 100) {
      for (let z = -2800; z <= 1700; z += 100) {
        city.update(x, z)
        let count = 0, indices = 0
        for (const tile of tiles) {
          if (!tile.visible) continue
          count++
          indices += tile.geometry.drawRange.count
        }
        peak = Math.max(peak, indices / 3)
        calls = Math.max(calls, count)
      }
    }
    expect(peak).toBeGreaterThan(50000)
    expect(peak).toBeLessThan(150000)
    expect(calls).toBeLessThan(40)
    city.update(9000, 9000)
    expect(tiles.every(m => !m.visible && !m.castShadow)).toBe(true)
    city.dispose()
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(geometryDispose).toHaveBeenCalledTimes(1)
    expect(tiles).toHaveLength(0)
  })
})
