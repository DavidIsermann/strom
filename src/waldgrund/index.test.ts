import type { InstancedBufferGeometry, Mesh, MeshLambertMaterial } from 'three'
import { describe, it, expect } from 'vitest'
import { sections, spans, underpasses } from '../havel-course'
import { arms, stairs } from '../waldsaum/sites'
import { rows } from '../waldsaum/tracks'
import { circuits } from '../world/course'
import { offset } from '../world/path'
import { clearance, forest, profile } from './clearance'
import { createWaldgrund } from './index'
import { fern, litter, scatter, stride } from './scatter'

const course = circuits.havel
const flat = () => 6
const reserved = { ...offset(course.at(880), 5), radius: 3 }
const clear = clearance(course, [reserved])

describe('Grunewald · Waldgrund', () => {
  it('reserves the changing shoulder on the left and the camera on the right', () => {
    for (const s of [700, 2750, 6638, 6653, 6661, 6950, 11184, 15310]) {
      const p = course.at(s)
      const w = profile(s)
      for (const cross of [w.left - w.shoulder - 0.1, 2.7]) {
        const v = offset(p, cross)
        expect(clear(v.x, v.z, 0.18)).toBe(false)
      }
    }
    for (const section of sections.filter((section) => section.kind === 'urban')) {
      for (let s = section.from; s < section.to; s += 3) expect(forest(s)).toBe(false)
    }
    for (const { from, to } of [...spans, ...underpasses]) {
      for (let s = from - 10; s < to + 10; s++) expect(forest(s)).toBe(false)
    }
  })

  it('respects turned steps, angled mouths, and the complete radius of an exclusion', () => {
    for (const arm of arms) {
      for (const row of rows(course, flat, arm).slice(0, 12)) {
        for (const p of [row[0], row[Math.floor(row.length / 2)], row.at(-1)!]) {
          expect(clear(p.x, p.z, 0.12)).toBe(false)
        }
      }
    }
    for (const [[x, z], [a, b]] of stairs) {
      for (let i = 0; i < 20; i++)
        expect(clear(x + ((a - x) * i) / 20, z + ((b - z) * i) / 20, 0.1)).toBe(false)
    }
    expect(clear(reserved.x + 3.1, reserved.z, 0.2)).toBe(false)
    const data = scatter(course, 884, flat, clear)
    for (let i = 0; i < data.length; i += stride) {
      const radius = Math.hypot(data[i + 4], data[i + 5]) + 0.055 * data[i + 3]
      expect(Math.hypot(data[i] - reserved.x, data[i + 2] - reserved.z) - radius).toBeGreaterThan(
        reserved.radius,
      )
    }
  })

  it('keeps low meadow on the tower side, with plants on both sides of both roads', () => {
    const types = new Set<number>()
    for (const s of [884, 4300, 7140, 11188, 11228, 13572]) {
      const data = scatter(course, s, flat, clear)
      const p = course.at(s)
      const sides = new Set<number>()
      for (let n = 0; n < data.length; n += stride) {
        const side = Math.sign((data[n + 2] - p.z) * p.dx - (data[n] - p.x) * p.dz)
        const tile = data[n + 8]
        types.add(tile)
        sides.add(side)
        if (side < 0 && s > 11100 && s < 11400) {
          expect(tile === fern || tile === fern + 1).toBe(false)
          if (tile < litter) expect(data[n + 3]).toBeLessThan(0.7)
        }
      }
      expect(sides.size).toBe(2)
    }
    expect(types.size).toBe(14)
  })

  it('rejects invalid terrain, steep banks and water without shifting neighbouring plants', () => {
    for (const height of [-1, 0, 0.2, NaN, Infinity])
      expect(scatter(course, 884, () => height, clear)).toHaveLength(0)
    expect(scatter(course, 884, (x) => 10000 + x, clear)).toHaveLength(0)
    const all = scatter(course, 884, flat, clear)
    const kept = scatter(course, 884, flat, (x, z, r) => clear(x, z, r) && z > course.position(884).z)
    expect(kept.length).toBeGreaterThan(0)
    expect(kept.length).toBeLessThan(all.length)
    const expected = []
    for (let n = 0; n < all.length; n += stride) {
      if (all[n + 2] > course.position(884).z) expected.push(...all.subarray(n, n + stride))
    }
    expect(kept).toEqual(new Float32Array(expected))
  })

  it('keeps the meshes inside the radius and wind reserve used by placement', () => {
    const stage = createWaldgrund(course, flat, [])
    for (const mesh of stage.root.children.slice(0, 3) as Mesh[]) {
      const { position, detail } = mesh.geometry.attributes
      let extent = 0,
        flex = 0
      for (let i = 0; i < position.count; i++) {
        extent = Math.max(extent, Math.hypot(position.getX(i), position.getZ(i)))
        flex = Math.max(flex, detail.getY(i))
      }
      expect(extent).toBeLessThan(1)
      expect(flex * (0.026 * 1.42 + 0.009)).toBeLessThan(0.055)
    }
    stage.dispose()
  })

  it('limits even full streams to four draws and less than 50k triangles, reusing buffers while riding', () => {
    const stage = createWaldgrund(course, flat, [])
    const meshes = stage.root.children as Mesh<InstancedBufferGeometry, MeshLambertMaterial>[]
    expect(meshes.length).toBe(4)
    expect(stage.root.visible).toBe(false)
    let budget = 0,
      bytes = 0,
      released = 0
    for (const m of meshes) {
      const g = m.geometry
      expect(m.castShadow).toBe(false)
      budget += (g.attributes.origin.count * g.index!.count) / 3
      bytes += g.attributes.origin.array.byteLength
      g.addEventListener('dispose', () => released++)
    }
    expect(budget).toBeLessThan(50000)
    expect(bytes).toBeLessThan(512 * 1024)
    const map = meshes[0].material.map!
    expect(map.image).toMatchObject({ width: 512, height: 512 })
    map.addEventListener('dispose', () => released++)
    const p = course.position(882)
    stage.update(p.x, p.z, 1)
    const points = meshes[0].geometry.attributes.origin
    const copy = points.array.slice(0, meshes[0].geometry.instanceCount * stride)
    expect(stage.root.visible).toBe(true)
    const far = course.position(20000)
    stage.update(far.x, far.z, 2)
    expect(stage.root.visible).toBe(false)
    stage.update(p.x, p.z, 4)
    expect(points.array.slice(0, copy.length)).toEqual(copy)
    stage.dispose()
    stage.dispose()
    stage.update(p.x, p.z, 1)
    expect(stage.root.children.length).toBe(0)
    expect(released).toBe(5)
  })
})
