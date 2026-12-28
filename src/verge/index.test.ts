import {
  Group,
  InterleavedBufferAttribute,
  Mesh,
  type InstancedBufferGeometry,
  type MeshLambertMaterial,
} from 'three'
import { describe, expect, it, vi } from 'vitest'
import * as city from '../course'
import * as north from '../long-course'
import { clearance } from '../nordgruen/plan'
import { circuits } from '../world/course'
import { Path, type XYZ } from '../world/path'
import { blades, clump, flowers, range } from './forms'
import { createVerge } from './index'
import { radius, scatter, stride, strips } from './meadow'

const meadow = strips(north)
const path = new Path(north.route)
const flat = () => 6

// Independent segment projection. Include the return lane, the closing edge
// and the open shared centreline, even where they run alongside each other.
function roadTest(cityRoute?: XYZ[]) {
  const edges = new Map<number, ((x: number, z: number) => boolean)[]>()
  function protect(line: XYZ[], width: number, closed: boolean) {
    for (let i = closed ? 0 : 1; i < line.length; i++) {
      const a = line.at(i - 1)!,
        b = line[i]
      const dx = b.x - a.x,
        dz = b.z - a.z
      const limit = (width + radius) ** 2
      const blocked = (x: number, z: number) => {
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)))
        return (a.x + t * dx - x) ** 2 + (a.z + t * dz - z) ** 2 < limit
      }
      for (
        let u = Math.floor((Math.min(a.x, b.x) - 4) / 12);
        u <= Math.floor((Math.max(a.x, b.x) + 4) / 12);
        u++
      ) {
        for (
          let v = Math.floor((Math.min(a.z, b.z) - 4) / 12);
          v <= Math.floor((Math.max(a.z, b.z) + 4) / 12);
          v++
        ) {
          const key = u * 65536 + v
          if (!edges.has(key)) edges.set(key, [])
          edges.get(key)!.push(blocked)
        }
      }
    }
  }
  if (cityRoute) protect(cityRoute, 2.35, true)
  else {
    protect(north.route, 1.65, true)
    protect(north.sharedAxis, 2.7, false)
  }
  return (x: number, z: number) => {
    const bucket = edges.get(Math.floor(x / 12) * 65536 + Math.floor(z / 12))
    if (bucket) for (const blocked of bucket) if (blocked(x, z)) return false
    return true
  }
}

describe('surveyed Rhine meadows', () => {
  it('only accepts the surveyed alignments, including the shared road and river geometry', () => {
    expect(new Set(meadow.map((s) => s.index)).size).toBeGreaterThan(5100)
    expect(strips(city).length).toBeGreaterThan(400)
    expect(strips({ ...city, route: city.northRoute }).length).toBeGreaterThan(1400)
    const shifted = north.sharedAxis.slice()
    shifted[20] = { ...shifted[20], z: shifted[20].z + 0.5 }
    expect(strips({ ...north, sharedAxis: shifted })).toHaveLength(0)
    expect(strips({ ...north, basins: [] })).toHaveLength(0)
    expect(strips({ ...north, route: [...north.route].reverse() })).toHaveLength(0)
  })

  it('checks every possible north tuft against both lanes, bridges, Rhine and harbour', () => {
    const clear = roadTest()
    const dry = clearance({ ...north, route: [], spans: [] }, [])
    let tufts = 0,
      bloom = 0,
      unsafe = 0,
      maxWidth = 0,
      maxHeight = 0
    const blocked = [
      ...north.spans,
      { from: 810, to: 2750 },
      { from: 13700, to: 19500 },
      { from: 33400, to: 35250 },
    ]
    for (const strip of meadow) {
      const d = path.distances[strip.index]
      if (blocked.some((b) => d >= b.from && d <= b.to)) throw new Error('Forbidden strip at ' + d)
      const plants = scatter(north.route, strip, flat, [])
      for (let i = 0; i < plants.length; i += stride) {
        const x = plants[i],
          z = plants[i + 2]
        if (!clear(x, z) || !dry({ x, z })) unsafe++
        tufts++
        if (plants[i + 10]) bloom++
        maxWidth = Math.max(maxWidth, Math.hypot(plants[i + 4], plants[i + 5]))
        maxHeight = Math.max(maxHeight, plants[i + 3])
      }
    }
    expect(unsafe).toBe(0)
    expect(tufts).toBeGreaterThan(750000)
    expect(bloom / tufts).toBeGreaterThan(0.001)
    expect(bloom / tufts).toBeLessThan(0.04)
    // Worst possible gust with both harmonics in phase and no distance fade.
    for (const geometry of [clump(), blades(), flowers()]) {
      const p = geometry.getAttribute('position')
      let extent = 0
      for (let i = 0; i < p.count; i++) {
        const bend = Math.max(0, Math.min(1.4, p.getY(i)))
        const wind = 1.36 * 0.068 * maxHeight * bend * (0.13 + 0.59 * bend)
        extent = Math.max(extent, maxWidth * Math.hypot(p.getX(i), p.getZ(i)) + wind)
      }
      expect(extent + 0.002).toBeLessThan(radius)
      geometry.dispose()
    }
    expect(0.37 * maxWidth + 0.002).toBeLessThan(radius)
  }, 15000)

  it('keeps the complete wind envelope outside both city pavements', () => {
    for (const route of [city.route, city.northRoute]) {
      const clear = roadTest(route)
      let roots = 0
      for (const strip of strips({ ...city, route })) {
        const plants = scatter(route, strip, flat, [])
        for (let i = 0; i < plants.length; i += stride) {
          if (!clear(plants[i], plants[i + 2])) throw new Error('Road overlap at ' + strip.index)
          roots++
        }
      }
      expect(roots).toBeGreaterThan(100000)
    }
  }, 10000)

  it('fills the cut edge and taller interior without creating a seam at each route knot', () => {
    const edge: number[] = [],
      interior: number[] = []
    const occupied = new Set<number>()
    for (const strip of meadow) {
      const s = path.distances[strip.index]
      if (s < 25536 || s >= 25555) continue
      const roots = scatter(north.route, strip, flat, [])
      const p = path.at(s, 4)
      for (let i = 0; i < roots.length; i += stride) {
        const x = roots[i] - p.x,
          z = roots[i + 2] - p.z
        const d = Math.abs(z * p.dx - x * p.dz)
        if (d < 2.9) {
          edge.push(roots[i + 3])
          occupied.add(strip.side * Math.floor(s + x * p.dx + z * p.dz))
        }
        if (d > 4.5 && d < 6.5) interior.push(roots[i + 3])
      }
    }
    const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length
    expect(occupied.size).toBeGreaterThanOrEqual(31)
    expect(mean(edge)).toBeGreaterThan(0.1)
    expect(mean(interior)).toBeGreaterThan(1.45 * mean(edge))
    expect(Math.max(...edge)).toBeLessThan(0.33)
  })

  it('grounds deterministic clusters, follows slopes and only removes plants inside protected circles', () => {
    const strip = meadow.find((s) => s.outer - s.inner > 9)!
    const origin = north.route[strip.index]
    const slope = (x: number, z: number) => 7 + 0.21 * (x - origin.x) - 0.16 * (z - origin.z)
    const all = scatter(north.route, strip, slope, [])
    expect(all.length).toBeGreaterThan(20 * stride)
    const circle = { x: all[0], z: all[2], radius: 0.8 }
    const expected: number[] = []
    for (let i = 0; i < all.length; i += stride) {
      expect(all[i + 1]).toBeCloseTo(slope(all[i], all[i + 2]), 3)
      expect(all[i + 6]).toBeCloseTo(0.21, 5)
      expect(all[i + 7]).toBeCloseTo(-0.16, 5)
      if (Math.hypot(all[i] - circle.x, all[i + 2] - circle.z) > circle.radius + 3)
        expected.push(...all.slice(i, i + stride))
    }
    expect(expected.length).toBeLessThan(all.length)
    expect(scatter(north.route, strip, slope, [circle])).toEqual(new Float32Array(expected))
    for (const ground of [() => NaN, () => 0.1, (x: number) => x - origin.x + 20])
      expect(scatter(north.route, strip, ground, [])).toHaveLength(0)
  })
})

describe('verge streaming', () => {
  it('bounds the entire draw even with full buffers and fades shadows before their roots leave', () => {
    const verge = createVerge(north, flat, [])
    const meshes = verge.root.children as Mesh<InstancedBufferGeometry>[]
    const budget = meshes.reduce(
      (sum, { geometry: g }) => sum + (g.index!.count / 3) * g.getAttribute('origin').count,
      0,
    )
    expect(budget).toBeLessThan(65000)
    const low = meshes.find((m) => m.geometry.getAttribute('reach')?.getX(0) === range.clump)!
    for (const s of [23635, 24514, 25544, 26664, 27745]) {
      const { x, z } = path.position(s)
      verge.update(x, z, 2)
      const { geometry } = low
      const pigment = geometry.getAttribute('pigment')
      let closestLimit = Infinity,
        furthestLimit = 0
      for (let i = 0; i < geometry.instanceCount; i++) {
        const limit = pigment.getW(i) * range.clump
        closestLimit = Math.min(closestLimit, limit)
        furthestLimit = Math.max(furthestLimit, limit)
      }
      expect(closestLimit).toBeGreaterThan(range.shade)
      expect(furthestLimit).toBeGreaterThan(48)
      for (const { geometry: g } of meshes)
        expect(g.instanceCount).toBeLessThan(g.getAttribute('origin').count)
    }
    verge.dispose()
  })

  it('plants both city meadows and leaves the quayside and bridge decks empty', () => {
    for (const circuit of [circuits.city, circuits.north]) {
      const verge = createVerge(circuit.geography, flat, [])
      for (const metres of [4200, 420, 2860, circuit.length - 2000]) {
        const { x, z } = circuit.position(metres)
        verge.update(x, z, 0)
        expect(verge.root.children.some((mesh) => mesh.visible)).toBe(metres === 4200)
      }
      verge.dispose()
    }
  })

  it('uses four shared batches, reuses buffers, handles jumps and releases everything exactly once', () => {
    const ground = vi.fn(flat)
    const verge = createVerge(north, ground, [])
    const scene = new Group().add(verge.root)
    const meshes = verge.root.children as Mesh<InstancedBufferGeometry, MeshLambertMaterial>[]
    expect(meshes.length).toBe(4)
    expect(meshes.every((m) => !m.castShadow)).toBe(true)
    const low = meshes.find((m) => m.material.map)!
    const attr = low.geometry.getAttribute('origin') as InterleavedBufferAttribute
    const p = path.position(10000)
    verge.update(p.x, p.z, 1)
    expect(low.geometry.instanceCount).toBeGreaterThan(1000)
    const snapshot = () => attr.data.array.slice(0, low.geometry.instanceCount * stride)
    const first = snapshot()
    const version = attr.data.version
    ground.mockClear()
    verge.update(p.x + 0.2, p.z, 2)
    verge.update(Infinity, p.z, 2)
    expect(attr.data.version).toBe(version)
    expect(ground).not.toHaveBeenCalled()
    for (const d of [1600, 5360, 14900, 16780, 18100, 28200, 34400]) {
      const point = path.position(d)
      verge.update(point.x, point.z, d)
      expect(meshes.some((m) => m.visible)).toBe(false)
    }
    verge.update(p.x, p.z, 3)
    expect(snapshot()).toEqual(first)
    const resources = new Set([
      ...meshes.map((m) => m.geometry),
      ...meshes.map((m) => m.material),
      low.material.map!,
    ])
    const releases = [...resources].map((r) => vi.spyOn(r, 'dispose'))
    verge.dispose()
    verge.dispose()
    verge.update(p.x, p.z, 4)
    expect(scene.children).toHaveLength(0)
    expect(verge.root.children).toHaveLength(0)
    for (const release of releases) expect(release).toHaveBeenCalledOnce()
  })
})
