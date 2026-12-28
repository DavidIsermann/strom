import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import {
  InstancedMesh,
  Matrix4,
  Mesh,
  Texture,
  Vector4,
  type Group,
  type MeshLambertMaterial,
} from 'three'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { inspection } from '../../tools/clearance/inspection'
import { vegetation } from '../../tools/clearance/landscape'
import { columns, decodeStrip, groundSampler, rows, strips } from '../fernrelief/field'
import * as geography from '../long-course'
import { circuits } from '../world/course'
import { createPort } from './index'
import type { Ground } from './geometry'
import {
  avenue,
  createGrove,
  horizon,
  middleLimit,
  nearLimit,
  planted,
  thicket,
  understorey,
} from './grove'

const course = circuits.long
const sites = [...avenue, ...thicket, ...understorey, ...planted]
const flat: Ground = () => 8
const grove = createGrove(flat)
afterAll(() => grove.dispose())
const batches = (root: Group) =>
  root.children.filter((m): m is InstancedMesh => m instanceof InstancedMesh)
const level = (m: Mesh) => m.name.slice(m.name.lastIndexOf('-') + 1)
const drawn = (m: Mesh) => (m.geometry.index!.count / 3) * (m instanceof InstancedMesh ? m.count : 1)
const matrix = new Matrix4()

/** Which trees are in which level, by position. */
function members(root: Group) {
  const found = { near: new Set<string>(), middle: new Set<string>(), far: new Set<string>() }
  for (const m of batches(root))
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, matrix)
      found[level(m) as keyof typeof found].add(matrix.elements[12] + ',' + matrix.elements[14])
    }
  return found
}

/** Share of a grid cell filled by the triangles, seen along one axis. */
function cover(mesh: InstancedMesh, axis: 'plan' | 'side', cell: number) {
  mesh.getMatrixAt(0, matrix)
  const e = matrix.elements
  const { position: p, detail } = mesh.geometry.attributes
  const index = mesh.geometry.index!
  const filled = new Set<number>()
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => {
      const j = index.getX(i + k)
      const x = e[0] * p.getX(j) + e[8] * p.getZ(j)
      return [x, axis === 'side' ? e[5] * p.getY(j) : e[2] * p.getX(j) + e[10] * p.getZ(j)]
    })
    if (detail.getY(index.getX(i)) < 0) continue
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    if (Math.abs(area) < 1e-9) continue
    const range = (k: number) => [
      Math.ceil(Math.min(a[k], b[k], c[k]) / cell),
      Math.floor(Math.max(a[k], b[k], c[k]) / cell),
    ]
    const [u0, u1] = range(0),
      [v0, v1] = range(1)
    for (let u = u0; u <= u1; u++)
      for (let v = v0; v <= v1; v++) {
        const x = u * cell - a[0],
          y = v * cell - a[1]
        const s = (x * (c[1] - a[1]) - y * (c[0] - a[0])) / area,
          t = ((b[0] - a[0]) * y - (b[1] - a[1]) * x) / area
        if (s >= 0 && t >= 0 && s + t <= 1) filled.add(u * 4096 + v)
      }
  }
  return filled.size * cell * cell
}

describe('Gehölze am Kreisverkehr', () => {
  it('gives every tree the measured height and crown', () => {
    expect(sites).toHaveLength(56)
    for (const [x, z, height, crown] of sites) {
      grove.update(x, z, 0)
      const mesh = batches(grove.root).find((m) => {
        if (level(m) !== 'near' || !m.count) return false
        m.getMatrixAt(0, matrix)
        return matrix.elements[12] === x && matrix.elements[14] === z
      })!
      expect(mesh, x + ', ' + z).toBeDefined()
      expect(matrix.elements[5]).toBeCloseTo(height, 4)
      const diameter = 2 * Math.sqrt(cover(mesh, 'plan', 0.1) / Math.PI)
      expect(diameter / crown, x + ', ' + z).toBeGreaterThan(0.9)
      expect(diameter / crown, x + ', ' + z).toBeLessThan(1.1)
    }
  })

  it('never lets a tree appear or vanish between two updates', () => {
    const viewer = { x: 0, z: 0 }
    const material = batches(grove.root)[0].material as { onBeforeCompile: Function }
    const shader = {
      uniforms: {} as Record<string, { value: Vector4 }>,
      vertexShader: '',
      fragmentShader: '',
    }
    material.onBeforeCompile(shader, { getContext: () => ({ getContextAttributes: () => null }) })
    const transition = shader.uniforms.treeTransition.value
    const smooth = (a: number, b: number, d: number) => {
      const t = Math.min(1, Math.max(0, (d - a) / (b - a)))
      return t * t * (3 - 2 * t)
    }
    for (let s = 16700; s < 18300; s += 0.45) {
      const p = course.at(s)
      Object.assign(viewer, { x: p.x, z: p.z })
      grove.update(p.x, p.z, 0)
      const { near, middle, far } = members(grove.root)
      expect(near.size).toBeLessThanOrEqual(nearLimit)
      expect(middle.size).toBeLessThanOrEqual(middleLimit)
      const { x: a, y: b, z: c, w: e } = transition
      expect(b).toBeGreaterThan(a)
      expect(e).toBeGreaterThan(c)
      for (const [x, z] of sites) {
        const d = Math.hypot(x - viewer.x, z - viewer.z)
        const key = x + ',' + z
        // The close mesh folds until b. The second boundary still crossfades.
        const first = smooth(a, b, d),
          second = smooth(c, e, d)
        if (first < 1 && !near.has(key)) throw new Error(`${key} lost its near level at ${s} m`)
        if (d >= b && d < e && !middle.has(key))
          throw new Error(`${key} lost its middle level at ${s} m`)
        if (second > 0 && d < horizon && !far.has(key))
          throw new Error(`${key} lost its silhouette at ${s} m`)
      }
    }
  }, 30000)

  it('costs nothing away from the junction', () => {
    for (const s of [0, 9000, 16000, 19000, 30000]) {
      const p = course.at(s)
      grove.update(p.x, p.z, 0)
      expect(batches(grove.root).some((m) => m.visible)).toBe(false)
    }
  })

  it('borrows the north course atlas without repainting or releasing it', () => {
    const atlas = new Texture()
    const released = vi.spyOn(atlas, 'dispose')
    const port = createPort(geography, flat, atlas)
    const group = port.root.children.find((m) => (m as Group).isGroup) as Group
    const woods = batches(group)
    expect(woods.length).toBeGreaterThan(0)
    for (const mesh of woods) expect((mesh.material as MeshLambertMaterial).map).toBe(atlas)
    port.dispose()
    expect(released).not.toHaveBeenCalled()
    atlas.dispose()
  })

  it('leaves other alignments without trees and frees its resources once', () => {
    const elsewhere = createPort({ ...geography, route: geography.route.slice(900) }, flat)
    expect(elsewhere.root.children.every((m) => (m as Group).isGroup !== true)).toBe(true)
    elsewhere.dispose()
    const port = createPort(geography, flat)
    const own = port.root.children.find((m) => (m as Group).isGroup) as Group
    const meshes = batches(own)
    const material = meshes[0].material as Mesh['material'] & {
      map: { dispose(): void }
      dispose(): void
    }
    expect(new Set(meshes.map((m) => m.material)).size).toBe(1)
    const freed = [
      material,
      material.map,
      meshes[0].customDepthMaterial!,
      ...meshes.map((m) => m.geometry),
    ].map((r) => vi.spyOn(r, 'dispose'))
    port.dispose()
    port.dispose()
    expect(freed.every((f) => f.mock.calls.length === 1)).toBe(true)
    expect(own.children).toHaveLength(0)
  }, 30000)
})

const assets = process.env.STROM_ASSETS
describe.runIf(!!assets)('Gehölze auf dem DGM1', () => {
  const ground = () =>
    groundSampler({
      width: columns,
      depth: rows,
      tiles: Array.from({ length: strips }, (_, i) =>
        decodeStrip(gunzipSync(readFileSync(join(assets!, 'fernrelief', i + '.bin'))), i),
      ).flat(),
    })

  it('clears the rider and all four cameras with wood, leaves and wind', () => {
    const own = createGrove(ground())
    const plants = sites.map(([x, z, height]) => {
      own.update(x, z, 0)
      for (const m of batches(own.root))
        if (level(m) === 'near' && m.count) {
          m.getMatrixAt(0, matrix)
          const { elements: e } = matrix
          if (e[12] === x && e[14] === z) return { x, y: e[13], z, height, kind: 'plane' as const }
        }
      throw new Error('No near tree at ' + x + ', ' + z)
    })
    const check = inspection(course)
    let scanned = 0
    for (const { mesh, label, foliage } of vegetation(course, own, plants)) {
      check.scan(mesh, { label, foliage })
      scanned++
    }
    expect(scanned).toBeGreaterThan(20)
    expect(check.body).toEqual([])
    expect(check.camera).toEqual([])
    expect(check.wind).toEqual([])
    own.dispose()
  }, 60000)

  it('stays within the busiest view of the harbour before the change', () => {
    const port = createPort(geography, ground())
    let most = 0,
      busiest = 0,
      calls = 0,
      shadows = 0
    const rows = []
    for (let s = 16700; s < 18300; s += 5) {
      const p = course.at(s)
      port.update(p.x, p.z, 0)
      const own = port.root.children.find((m) => (m as Group).isGroup) as Group
      const trees = batches(own).filter((m) => m.visible)
      const hard = port.root.children.filter((m): m is Mesh => m instanceof Mesh && m.visible)
      const n = hard.reduce((sum, m) => sum + m.geometry.drawRange.count / 3, 0)
      const t = trees.reduce((sum, m) => sum + drawn(m), 0)
      if (n + t > most) busiest = s
      most = Math.max(most, n + t)
      calls = Math.max(calls, trees.length)
      shadows = Math.max(
        shadows,
        trees.filter((m) => m.castShadow).reduce((sum, m) => sum + drawn(m), 0),
      )
      if (s % 50 === 0) rows.push([s, n, t, trees.length].join('/'))
    }
    console.info('Hafen/Gehölze/Batches', rows.join(' '), { most, busiest, calls, shadows })
    expect(most).toBeLessThan(43519)
    expect(calls).toBeLessThanOrEqual(11)
    expect(shadows).toBeLessThan(6500)
    port.dispose()
  }, 60000)
})
