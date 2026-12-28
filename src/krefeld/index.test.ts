import { Group, Mesh, Points, type BufferGeometry, type MeshStandardMaterial } from 'three'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { createPort, exclusions, type Options } from './index'
import { berths, waterside } from './berths'
import { Yard } from './geometry'
import { paint } from './paint'

// Run against the final alignment when integrated. This feature branch also
// runs in isolation, using an approach to the terminal and one test basin.
const [course] = Object.values(import.meta.glob<Options>('../long-course/index.ts', { eager: true }))
const options = course ?? {
  route: Array.from({ length: 60 }, (_, i) => ({ x: -7040 - 3.68 * i, z: -12691 - 1.56 * i, y: 8.7 })),
  basins: [
    [
      { x: -7684, z: -12876, y: 0 },
      { x: -7580, z: -12876, y: 0 },
      { x: -7580, z: -12752, y: 0 },
      { x: -7684, z: -12752, y: 0 },
    ],
  ],
}
const port = createPort(options, () => 8)
// The trees at the roundabout have their own batches and tests.
const solid = (root: Group) => root.children.filter((m): m is Mesh => m instanceof Mesh)
const tiles = solid(port.root) as Mesh<BufferGeometry, MeshStandardMaterial>[]
afterAll(() => port.dispose())

function draw(x: number, z: number) {
  port.update(x, z, 0)
  return port.root.visible
    ? tiles.filter((m) => m.visible).reduce((n, m) => n + m.geometry.drawRange.count / 3, 0)
    : 0
}

describe('Krefelder Hafen', () => {
  it('reserves the independently modelled sites in the building layer', () => {
    for (const [x, z] of [
      [-7566, -12556],
      [-7474, -12502],
      [-7574, -12993],
      [-7708, -13086],
      [-6019, -13904],
    ]) {
      expect(exclusions.some((p) => Math.hypot(p.x - x, p.z - z) < p.radius)).toBe(true)
    }
    expect(exclusions.every((p) => p.radius > 0 && p.radius < 40)).toBe(true)
    expect(exclusions.some((p) => Math.hypot(p.x + 7460, p.z + 12695) < p.radius)).toBe(false)
  })

  it('keeps the buffers finite, indexed and within the static budget', () => {
    expect(new Set(tiles.map((m) => m.material)).size).toBe(1)
    let triangles = 0,
      bytes = 0
    for (const { geometry: g } of tiles) {
      const ids = g.getIndex()!
      for (const attr of [...Object.values(g.attributes), ids]) {
        expect(attr.array.every(Number.isFinite)).toBe(true)
        bytes += attr.array.byteLength
      }
      expect(ids.array.every((i) => i < g.attributes.position.count)).toBe(true)
      expect(g.groups).toHaveLength(0)
      triangles += ids.count / 3
    }
    expect(triangles).toBeLessThan(80000)
    expect(bytes).toBeLessThan(6e6)
  })

  it('culls distant tiles and changes the index range without reallocating', () => {
    const geometries = tiles.map((m) => m.geometry)
    expect(draw(0, 0)).toBe(0)
    const close = draw(-7461, -12695)
    expect(close).toBeGreaterThan(12000)
    expect(close).toBeLessThan(42000)
    expect(tiles.filter((m) => m.visible).length).toBeLessThan(36)
    const far = draw(-7150, -14030)
    expect(far).toBeGreaterThan(0)
    expect(far).toBeLessThan(close)
    expect(draw(-7461, -12695)).toBe(close)
    expect(tiles.every((m, i) => m.geometry === geometries[i])).toBe(true)
    expect(draw(-350, -2800)).toBe(0)
  })

  it('keeps both sides of the route clear, including the quay approaches', () => {
    const bins = new Map<number, Options['route']>()
    const cell = (x: number, z: number) => Math.floor(x / 10) * 10000 + Math.floor(z / 10)
    for (const p of options.route) {
      for (const dx of [-10, 0, 10])
        for (const dz of [-10, 0, 10]) {
          const key = cell(p.x + dx, p.z + dz)
          if (!bins.has(key)) bins.set(key, [])
          bins.get(key)!.push(p)
        }
    }
    let nearest = Infinity
    for (const m of tiles) {
      const p = m.geometry.getAttribute('position')
      for (let j = 0; j < p.count; j++) {
        const x = p.getX(j) + m.position.x,
          z = p.getZ(j) + m.position.z
        // Paving meets the lane at the roundabout, see roundabout.test.ts.
        if (Math.hypot(x + 7969.4, z + 12829.8) < 125) continue
        for (const a of bins.get(cell(x, z)) ?? [])
          nearest = Math.min(nearest, Math.hypot(x - a.x, z - a.z))
      }
    }
    expect(nearest).toBeGreaterThan(4.5)
    expect(nearest).toBeLessThan(7.5)
  })

  it('only moors ships in water and keeps their waterline independent of terrain', () => {
    const material = paint()
    const yard = new Yard(() => 30)
    waterside(yard, [])
    expect(yard.finish(material)).toHaveLength(0)
    waterside(yard, options.basins)
    const wet = yard.finish(material)
    const hulls = berths.filter(([x, z, , length]) =>
      wet.some(({ mesh }) => {
        const pos = mesh.geometry.attributes.position
        for (let i = 0; i < pos.count; i++)
          if (
            Math.abs(pos.getY(i) + 0.55) < 0.001 &&
            Math.hypot(x - mesh.position.x - pos.getX(i), z - mesh.position.z - pos.getZ(i)) <
              length / 2 + 1
          )
            return true
        return false
      }),
    )
    expect(hulls.length).toBe(course ? berths.length : 1)
    for (const { mesh } of wet) mesh.geometry.dispose()
    material.dispose()
  })

  it('releases the shared material and each tile once', () => {
    const local = createPort({ route: [], basins: [] }, () => 8)
    const parent = new Group().add(local.root)
    const first = local.root.children[0] as Mesh<BufferGeometry, MeshStandardMaterial>
    const released = vi.spyOn(first.material, 'dispose')
    const freed = local.root.children.map((child) => vi.spyOn((child as Mesh).geometry, 'dispose'))
    local.dispose()
    local.dispose()
    expect(released).toHaveBeenCalledTimes(1)
    expect(freed.every((fn) => fn.mock.calls.length === 1)).toBe(true)
    expect(local.root.children).toHaveLength(0)
    expect(parent.children).toHaveLength(0)
  })
})

it('keeps gate lamps separate from crane lenses and bakes the spill into the same tiles', () => {
  const local = createPort(options, () => 8)
  const { lamps, reflectionLights: buffer } = local
  expect(lamps.length).toBeGreaterThanOrEqual(3)
  for (const p of lamps) {
    const junction = Math.hypot(p.x + 7930, p.z + 12790) < 110
    expect(p.y - 8).toBeCloseTo(junction ? 7.9 : 5.35)
  }
  const geometry = solid(local.root).map((m) => m.geometry)
  expect(
    geometry.some((g) => g.attributes.harbourLight.array.some((v, i) => i % 3 === 0 && v > 0)),
  ).toBe(true)
  expect(
    geometry.some((g) => g.attributes.harbourLight.array.some((v, i) => i % 3 === 2 && v > 0)),
  ).toBe(true)
  local.update(-7321, -12783, 0)
  local.setDusk(true)
  expect(solid(local.root)).toHaveLength(geometry.length)
  const beads = local.root.children.filter((m) => m instanceof Points)
  expect(beads).toHaveLength(1)
  expect(buffer.every(Number.isFinite)).toBe(true)
  const marker = []
  for (let i = 0; i < buffer.length; i += 6) {
    const [x, y, z, r, g] = buffer.subarray(i, i + 6)
    if (r > 10 * g && Math.hypot(x + 7379, z + 12827) < 50) marker.push(y)
    if (r > 0) expect(lamps.every((p) => Math.hypot(p.x - x, p.z - z) > 0.2)).toBe(true)
  }
  expect(marker).toEqual([27.25, 27.25])
  local.update(0, 0, 0)
  expect(buffer.every((v) => v === 0)).toBe(true)
  local.setDusk(false)
  expect(solid(local.root).every((m, i) => m.geometry === geometry[i])).toBe(true)
  local.dispose()
})
