import { Group, Mesh } from 'three'
import { describe, expect, it } from 'vitest'
import { createRiverLife } from './index'
import { landings, pier } from './landings'
import { fairway, type River } from './navigation'
import { hulls, vessel, type Vessel } from './vessels'

// Independent synthetic river. Keep this module usable without the course bundle.
const bank = (x: number) =>
  Array.from({ length: 97 }, (_, i) => {
    const z = i * 100 - 4800
    return { x: x + 90 * Math.sin(z / 600), y: 0, z }
  })
const river: River = {
  eastBank: bank(0),
  westBank: bank(-320),
  route: Array.from({ length: 401 }, (_, i) => {
    const z = 290 + (i < 300 ? i : i - 401) * 4
    return { x: 14 + 90 * Math.sin(z / 600), y: 5, z }
  }),
  bridges: [],
}

describe('Rhine traffic', () => {
  it('uses the absolute clock, stays on the water and can be replayed after a jump', () => {
    const { root, update, dispose } = createRiverLife(river)
    const salon = root.getObjectByName('Rhein · salon')!
    const start = salon.position.clone()
    const { x, z } = river.route[0]
    expect(start.x).toBeLessThan(x)
    expect(start.z).toBeGreaterThan(z)
    update(x, z, 1)
    expect(salon.position.z).toBeLessThan(start.z)
    expect(salon.position.distanceTo(start)).toBeCloseTo(5.36, 1)
    expect(salon.getObjectByName('Fahrwasser')!.getWorldPosition(start.clone()).y).toBe(0)
    update(-750, -1450, 1e5)
    update(x, z, 0)
    expect(salon.position.distanceTo(start)).toBeLessThan(1e-6)
    dispose()
  })

  it('keeps the river lanes apart through bends, with opposing headings', () => {
    const up = fairway(river, true),
      down = fairway(river, false)
    let gap = Infinity
    for (let s = 200; s < Math.min(up.length, down.length) - 200; s += 20) {
      const a = up.pose(s, 110),
        b = down.pose(s, 110)
      gap = Math.min(gap, b.x - a.x)
      expect(Math.cos(a.yaw)).toBeGreaterThan(0.9)
      expect(Math.cos(b.yaw)).toBeLessThan(-0.9)
    }
    expect(gap).toBeGreaterThan(60)
  })

  it('keeps the three gangways aligned with the quay openings when the start moves', () => {
    const sites = landings(river)
    expect(sites.map((p) => Number(p.z.toFixed(2)))).toEqual([209.37, 346.06, 507.89])
    const route = [...river.route.slice(50), ...river.route.slice(0, 50)]
    expect(landings({ ...river, route })).toEqual(sites)
  })

  it('keeps boarding fixtures inside the railing gap and off the riding surface', () => {
    for (const site of landings(river)) {
      const g = pier(site, 2)
      const points = g.getAttribute('position')
      let inland = -Infinity,
        halfWidth = 0
      for (let i = 0; i < points.count; i++) {
        const x = points.getX(i)
        inland = Math.max(inland, x)
        if (x >= 0) halfWidth = Math.max(halfWidth, Math.abs(points.getZ(i)))
      }
      expect(inland).toBeLessThanOrEqual(0.75)
      expect(halfWidth).toBeLessThan(2.2)
      g.dispose()
    }
  })

  it('routes both directions through the central opening of a paired-pylon bridge', () => {
    const pylons = [-205, -205, -30, -30].map((x, i) => ({ x, z: i % 2 ? 10 : -10, y: 18 }))
    const bridges = [{ name: 'crossing', pylons, points: [pylons[0], pylons[3]] }]
    for (const upstream of [true, false]) {
      const lane = fairway({ ...river, bridges }, upstream)
      let closest = Infinity
      for (let s = 0; s < lane.length; s += 5) {
        const { x, z, yaw } = lane.pose(s, 110)
        if (Math.abs(z) > 85) continue
        // Check the full bow-to-stern segment, including a six metre half-beam.
        for (const p of pylons) {
          const offset = (p.x - x) * Math.sin(yaw) + (p.z - z) * Math.cos(yaw)
          const dz = Math.max(0, Math.abs(offset) - 55)
          const dx = (p.x - x) * Math.cos(yaw) - (p.z - z) * Math.sin(yaw)
          closest = Math.min(closest, Math.hypot(dx, dz) - 6)
        }
        if (Math.abs(z) < 3) {
          expect(x).toBeGreaterThan(-205)
          expect(x).toBeLessThan(-30)
        }
      }
      expect(closest).toBeGreaterThan(30)
    }
  })

  it('builds metre-scale hulls with a sub-10 m air draught and finite, indexed LODs', () => {
    for (const kind of Object.keys(hulls) as Vessel[]) {
      let last = 0
      for (const detail of [0, 1, 2] as const) {
        const g = vessel(kind, detail)
        g.computeBoundingBox()
        expect(g.boundingBox!.max.y).toBeLessThan(10)
        expect(g.boundingBox!.min.y).toBeLessThan(0)
        expect(g.boundingBox!.max.z).toBeCloseTo(kind === 'salon' ? 34 : 55, 0)
        expect(g.attributes.normal.array.every(Number.isFinite)).toBe(true)
        expect(g.attributes.glazing.count).toBe(g.attributes.position.count)
        expect(g.attributes.glazing.array.some((v) => v === 1)).toBe(true)
        expect(g.index!.count).toBeGreaterThan(last)
        last = g.index!.count
        g.dispose()
      }
    }
  })

  it('stays within budget before frustum culling and releases shared resources once', () => {
    const { root, update, dispose } = createRiverLife(river)
    const scene = new Group().add(root)
    let maxCalls = 0,
      maxTriangles = 0
    for (let t = 0; t < 3000; t += 11) {
      update(56, 311, t)
      let calls = 0,
        triangles = 0
      root.traverseVisible((obj) => {
        if (obj instanceof Mesh) {
          calls++
          triangles += obj.geometry.index.count / 3
        }
      })
      maxCalls = Math.max(maxCalls, calls)
      maxTriangles = Math.max(maxTriangles, triangles)
    }
    expect(maxCalls).toBeLessThan(22)
    expect(maxTriangles).toBeLessThan(45000)
    const wake = root.getObjectByName('Fahrwasser') as Mesh
    let disposed = 0
    wake.geometry.addEventListener('dispose', () => disposed++)
    dispose()
    expect(disposed).toBe(1)
    expect(scene.children).toHaveLength(0)
    expect(root.children).toHaveLength(0)
  })
})
