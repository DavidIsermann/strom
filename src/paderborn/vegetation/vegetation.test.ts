import { statSync } from 'node:fs'
import { join } from 'node:path'
import type { InstancedBufferGeometry, Mesh, MeshLambertMaterial } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { stride } from '../../waldgrund/scatter'
import { circuits } from '../../world/course'
import { buildings } from '../buildings.json'
import { covers } from '../crossings'
import { ballast, sampler } from '../crossings/survey'
import { createField } from '../field'
import { crops, drawFields, parcelAt, type Crop } from './fields'
import { carry, distance, need, plan, sites } from './plan'
import * as flora from './scatter'
import { CAPACITY, createUndergrowth } from './undergrowth'

const course = circuits.haxterberg
const { ground } = createField(course)
const all = [...sites()]
const gap = distance(course, 40)
const bytes = (name: string) => statSync(join(__dirname, name)).size

describe('Paderborn · gemessene Vegetation', () => {
  it('stays within the size of the former random plan', () => {
    expect(bytes('../trees.json')).toBeLessThan(513_661)
    expect(bytes('ground.webp')).toBeLessThan(300_000)
    expect(all.length).toBeGreaterThan(40_000)
    expect(new Set(all.map((site) => site.kind))).toEqual(new Set('LIKBTPSH'))
    for (const { height, crown, kind } of all) {
      expect(height).toBeGreaterThanOrEqual(0.9)
      expect(height).toBeLessThan(45)
      if (kind !== 'S' && kind !== 'H') expect(crown).toBeGreaterThan(0)
    }
  })

  it('leaves the road, the cameras and the crowd free without dropping a single plant', () => {
    let least = Infinity
    for (const site of all) least = Math.min(least, gap(site.x, site.z) - need(site))
    expect(least).toBeGreaterThanOrEqual(0)
    const { forest, open } = plan(course, ground, [])
    expect(forest.length + open.length).toBe(all.length)
    expect(forest.every((tree) => Number.isFinite(tree.diameter) && Number.isFinite(tree.y))).toBe(true)
  })

  it('plants nothing in a house, on a junction or on the railway', () => {
    const cell = (v: number) => Math.floor(v / 32)
    const houses = new Map<string, number[][]>()
    for (const row of buildings as number[][]) {
      const axis = (k: number) => row.slice(4).flatMap((v, i) => (i % 2 === k ? [v / 10] : []))
      const [xs, zs] = [axis(0), axis(1)]
      for (let i = cell(Math.min(...xs)); i <= cell(Math.max(...xs)); i++)
        for (let j = cell(Math.min(...zs)); j <= cell(Math.max(...zs)); j++) {
          const key = i + ',' + j
          houses.set(key, [...(houses.get(key) ?? []), row])
        }
    }
    const inside = (row: number[], x: number, z: number) => {
      let odd = false
      for (let i = 4, j = row.length - 2; i < row.length; j = i, i += 2) {
        const [ax, az, bx, bz] = [row[j], row[j + 1], row[i], row[i + 1]].map((v) => v / 10)
        if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd
      }
      return odd
    }
    const rails = sampler(ballast)
    // The drawn places, after `carry`.
    const { forest, open } = plan(course, ground, [])
    for (const { x, z } of [...forest, ...open]) {
      const place = `${x.toFixed(1)}, ${z.toFixed(1)}`
      expect(covers(x, z) || rails(x, z) !== undefined, 'junction ' + place).toBe(false)
      const near = houses.get(cell(x) + ',' + cell(z)) ?? []
      if (near.some((row) => inside(row, x, z))) throw new Error('Plant in a house at ' + place)
    }
  })

  it('keeps landmarks clear, including the spread of a hedge', () => {
    const near = all.filter((site) => gap(site.x, site.z) < 30)
    const discs = [near[0], near[Math.floor(near.length / 2)]].map(({ x, z }) => ({ x, z, radius: 9 }))
    const { forest, open } = plan(course, ground, discs)
    expect(forest.length + open.length).toBeLessThan(all.length)
    for (const { x, z } of discs) {
      for (const tree of forest) expect(Math.hypot(tree.x - x, tree.z - z)).toBeGreaterThan(9)
      for (const { kind, height, ...p } of open)
        expect(Math.hypot(p.x - x, p.z - z) - (kind === 'bush' ? height : 0)).toBeGreaterThan(9)
    }
  })

  it('carries trees in open country into the longest visible range', () => {
    for (const { x, z } of all.slice(0, 4000)) {
      const moved = carry(x, z)
      expect(Math.abs(moved - x)).toBeLessThan(1.45)
      // Same formula as in src/grunewald/render.ts.
      const seed = moved * 0.34765625 + z * 0.12890625
      expect(220 + 880 * (seed - Math.floor(seed)) ** 3).toBeGreaterThan(960)
    }
  })

  it('draws the parcels where the roadside plants look them up', () => {
    // Off the whole metres of the outlines, so that no sample sits exactly on an edge.
    const [x0, z0, texel, columns, rows] = [-4559.7, -1439.6, 24, 347, 383]
    const data = drawFields(x0, z0, texel, columns, rows)
    const seen = new Set<Crop>()
    let differences = 0
    for (let j = 0; j < rows; j += 2)
      for (let i = 0; i < columns; i += 2) {
        const parcel = parcelAt(x0 + (i + 0.5) * texel, z0 + (j + 0.5) * texel)
        const crop = crops[data[2 * (j * columns + i) + 1] / 51]
        if (crop !== (parcel?.crop ?? 'none')) differences++
        seen.add(crop)
      }
    expect(differences).toBe(0)
    expect(seen.size).toBeGreaterThan(3)
  })

  it('places every blade beside the verge and only low ones next to the crowd', () => {
    const reserved = { ...course.position(4870), radius: 14 }
    const clear = flora.clearance([reserved])
    let count = 0,
      seams = 0
    const tiles = new Set<number>()
    for (let strip = 0; strip < flora.strips; strip++) {
      const data = flora.scatter(course, strip, ground, clear, gap)
      for (let i = 0; i < data.length; i += stride) {
        const [x, y, z, h] = data.subarray(i, i + 4)
        const r = Math.hypot(data[i + 4], data[i + 5])
        const d = gap(x, z)
        count++
        tiles.add(data[i + 8])
        if (d - r - 0.055 * h < flora.VERGE.country - 1e-3)
          throw new Error(`Plant on the road at ${x}, ${z}`)
        if (d - r < flora.MOWN - 1e-3 && h > flora.MOWN_HEIGHT + 1e-3 && data[i + 8] < 12)
          throw new Error(`Tall plant beside the road at ${x}, ${z}`)
        // Where two stretches of road lie close together, the slope between them has a small seam.
        // The rounded position in the buffer can fall on its other side.
        const step = Math.abs(y - ground(x, z))
        if (step > 0.05) throw new Error(`Floating plant at ${x}, ${z}`)
        if (step > 0.005) seams++
        if (Math.hypot(x - reserved.x, z - reserved.z) < reserved.radius)
          throw new Error('Plant inside a reserved place')
      }
    }
    expect(count).toBeGreaterThan(400_000)
    expect(tiles.size).toBe(14)
    expect(seams).toBeLessThan(10)
  }, 180_000)

  it('leaves the old town paved and never exceeds the buffers on the way round', () => {
    // Michaelstraße to the market square, km 0.34 to 0.93.
    let paved = 0,
      sites = 0
    for (let i = Math.ceil(340 / flora.length); i < 930 / flora.length; i++)
      for (const side of [-1, 1]) {
        sites++
        if (flora.coverAt(i, side, 4) === 'p') paved++
      }
    expect(paved / sites).toBeGreaterThan(0.85)

    const stage = createUndergrowth(course, ground, [])
    const meshes = stage.root.children as Mesh<InstancedBufferGeometry, MeshLambertMaterial>[]
    const most = meshes.map(() => 0)
    let peak = 0
    for (let s = 0; s < course.length; s += 6) {
      const p = course.position(s)
      stage.update(p.x, p.z, 0)
      let triangles = 0
      meshes.forEach(({ geometry }, i) => {
        most[i] = Math.max(most[i], geometry.instanceCount)
        triangles += (geometry.instanceCount * geometry.index!.count) / 3
      })
      peak = Math.max(peak, triangles)
    }
    console.info('Undergrowth', JSON.stringify({ most, peak }))
    Object.values(CAPACITY).forEach((limit, i) => expect(most[i]).toBeLessThan(limit))
    expect(peak).toBeLessThan(65_000)

    const freed = meshes.map(({ geometry }) => vi.spyOn(geometry, 'dispose'))
    stage.dispose()
    for (const spy of freed) expect(spy).toHaveBeenCalledOnce()
    expect(stage.root.children).toHaveLength(0)
  }, 180_000)
})
