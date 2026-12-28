import { Group, InstancedMesh, Texture } from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Plant } from '../trees'
import { Path } from '../world/path'
import { createNorthTrees } from './index'
import { clearance, northPlan, readSites, type Options } from './plan'
import { renderTrees } from './render'
import sites from './sites.csv?raw'

vi.mock('../trees/atlas', async (original) => ({
  ...(await original<typeof import('../trees/atlas')>()),
  paintAtlas: () => new Texture(),
}))

const point = (x: number, z: number, y = 0) => ({ x, y, z })
const empty: Options = { route: [], eastBank: [], westBank: [], basins: [], bridges: [], spans: [] }
const active = (root: Group) =>
  root.children.filter((m): m is InstancedMesh => m instanceof InstancedMesh && m.visible)

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('north planting plan', () => {
  it('protects the entire closed centreline, indexing ramps by 3D metres', () => {
    const clear = clearance(
      {
        ...empty,
        route: [point(-100, 0), point(-40, 0, 80), point(0, 0, 80), point(0, -100)],
        spans: [{ name: 'ramp', from: 101, to: 136 }],
      },
      [],
    )
    expect(clear(point(-79, 4.7))).toBe(false)
    expect(clear(point(-79, 6))).toBe(true)
    expect(clear(point(-15, 11))).toBe(false)
    expect(clear(point(-50, -49))).toBe(false)
    expect(clear(point(10, -70))).toBe(true)
  })

  it('rejects banks, water, bridge axes and supports, and respects external exclusions', () => {
    const clear = clearance(
      {
        ...empty,
        eastBank: [point(10, -100), point(30, 0), point(10, 100)],
        westBank: [point(-30, -100), point(-10, 0), point(-30, 100)],
        basins: [[point(55, -30), point(115, -30), point(90, 60)]],
        bridges: [
          {
            name: 'Flughafenbrücke',
            points: [point(-190, -20), point(-110, -20)],
            pylons: [point(-185, 50)],
          },
        ],
      },
      [{ x: -70, z: 20, radius: 14 }],
    )
    for (const p of [
      point(0, -45),
      point(32, 0),
      point(88, 10),
      point(-146, 5),
      point(-179, 51),
      point(-57, 20),
    ]) {
      expect(clear(p)).toBe(false)
    }
    expect(clear(point(50, 40))).toBe(true)
    expect(clear(point(-91, 20))).toBe(true)
  })

  it('keeps the avenue, poplar rows, low shrubs and landmark views without the optional file', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<!doctype html>')))
    const plants = await northPlan(empty, () => 6, [])
    expect(plants.length).toBeGreaterThan(3000)
    expect(new Set(plants.map(({ x, z }) => x + ':' + z)).size).toBe(plants.length)
    expect(plants.filter((p) => p.kind === 'bush').length).toBeGreaterThan(300)
    const lane = new Path([point(-1000, -2365), point(-1800, -2710)], false)
    expect(
      plants.filter((p) => p.kind === 'plane' && lane.project(p).separation < 16).length,
    ).toBeGreaterThan(30)
    expect(
      plants.filter((p) => p.kind === 'poplar' && p.x < -4000 && p.z > -4600).length,
    ).toBeGreaterThan(12)
    for (const [from, to] of [
      [point(-2385, -3010), point(-2525, -3444)], // arena
      [point(-4110, -4524), point(-4431, -5296)], // A44
      [point(-7160, -12742), point(-7535, -12580)], // mill
      [point(-7952, -12774), point(-7664, -13398)], // steel bridge
      [point(-2414, -10181), point(-2190, -10144)], // St. Remigius
      [point(-2623, -7864), point(-2657, -7743)], // Kaiserpfalz
    ]) {
      const sight = new Path([from, to], false)
      expect(plants.some((p) => sight.project(p).separation < 10)).toBe(false)
    }
  })

  it('loads one optional extension, rejects corrupt data and grounds only valid sites', async () => {
    const file = 'x,z,kind,height_dm\n0,0,poplar,220\n30,0,bush,20\n'
    expect(readSites(file + '1,1,unknown,12')).toEqual([])
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(file)))
    const plants = await northPlan(empty, (x, z) => (x === 0 && z === 0 ? 8 : x < -3000 ? NaN : 0.1), [])
    expect(plants).toEqual([{ x: 0, z: 0, y: 7.72, height: 22, kind: 'poplar' }])
    expect(fetch).toHaveBeenCalledOnce()
  })

  it('returns an empty, disposable layer if the ground is flooded on an offline ride', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    const trees = await createNorthTrees(empty, () => 0, [])
    const scene = new Group().add(trees.root)
    trees.update(0, 0, 1)
    expect(trees.root.children).toHaveLength(0)
    trees.dispose()
    expect(scene.children).toHaveLength(0)
  })
})

describe('north tree batches', () => {
  it('skips distant grid cells, supports jumps, and reuses GPU buffers between updates', () => {
    const tree: Plant = { x: -200, y: 1, z: 0, kind: 'plane', height: 13 }
    const distant = {
      ...tree,
      get x() {
        return 7230
      },
    }
    const read = vi.spyOn(distant, 'x', 'get')
    const trees = renderTrees([tree, distant])
    read.mockClear()
    trees.update(-195, 0, 0)
    const [mesh] = active(trees.root)
    expect(mesh.castShadow).toBe(true)
    const version = mesh.instanceMatrix.version
    trees.update(-194.8, 0, 0.2)
    trees.update(-190, 0, 0.4)
    expect(read).not.toHaveBeenCalled()
    expect(mesh.instanceMatrix.version).toBe(version)
    trees.update(3000, 0, 0.5)
    expect(active(trees.root)).toHaveLength(0)
    trees.update(7238, 0, 0.6)
    expect(active(trees.root)[0].instanceMatrix.array[12]).toBe(7230)
    const dispose = vi.spyOn(mesh.geometry, 'dispose')
    trees.dispose()
    expect(dispose).toHaveBeenCalledOnce()
    expect(trees.root.children).toHaveLength(0)
  })

  it('caps the entire horizon at twelve batches with one shared atlas and no more than twelve casters', () => {
    const plants = readSites(sites).map((p) => ({ ...p, y: 6 }))
    const trees = renderTrees(plants)
    expect(trees.root.children).toHaveLength(12)
    expect(new Set(trees.root.children.map((m) => (m as InstancedMesh).material)).size).toBe(1)
    for (const [x, z] of [
      [-1440, -2550],
      [-4986, -5776],
      [-3856, -11738],
      [-7352, -12765],
      [-1440, -2550],
    ]) {
      trees.update(x, z, 1)
      let shadows = 0,
        middle = 0
      const visible = new Set<string>()
      for (const mesh of active(trees.root)) {
        expect(mesh.count).toBeLessThanOrEqual(mesh.instanceMatrix.count)
        if (mesh.castShadow) shadows += mesh.count
        if (mesh.name.endsWith('middle')) middle += mesh.count
        const matrix = mesh.instanceMatrix.array
        for (let i = 0; i < mesh.count; i++) visible.add(matrix[i * 16 + 12] + ':' + matrix[i * 16 + 14])
      }
      // Upload one metre beyond the shader horizon so a batch can be reused for a full step.
      const expected = plants.filter(
        (p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.kind === 'bush' ? 581 : 1451) ** 2,
      )
      expect(visible).toEqual(new Set(expected.map((p) => p.x + ':' + p.z)))
      expect(shadows).toBeLessThanOrEqual(12)
      expect(middle).toBeLessThanOrEqual(80)
    }
    trees.dispose()
  })
})
