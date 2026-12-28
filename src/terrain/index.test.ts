import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createTerrain, quayProfile } from './index'
import { decodeField, groundSampler } from './field'
import { rhine } from './grid'
import { buildMesh, meshFromRadii, refine } from './mesh'

const { H, stride, vertices, W, X, Z } = rhine

describe('Rhine relief', () => {
  it('rejects absent and invalid local terrain assets', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }))
    try {
      await expect(createTerrain({ route: [], eastBank: [], westBank: [], bridges: [] }))
        .rejects.toThrow('Missing local terrain')
    } finally {
      vi.unstubAllGlobals()
    }
    expect(() => decodeField(new Uint8Array(8))).toThrow('Invalid Rhine')
  })

  it('interpolates both alternating diagonals and keeps the water datum outside the field', () => {
    const h = new Int16Array(2 * stride)
    h[1 + stride] = 400
    const sample = groundSampler(h)
    expect(sample(X + .25, Z + .25)).toBe(1)
    expect(sample(X + 1.75, Z + .25)).toBe(1)
    expect(sample(X + 1.25, Z + .9)).toBeCloseTo(3)
    expect(sample(X - 1, Z)).toBe(0)
    expect(sample(X, Z + H + 1)).toBe(0)
  })

  it('keeps the shared retaining-wall profile clear of the lower lane', () => {
    for (let z = 0; z <= 1020; z++) {
      const current = quayProfile(z)
      expect(current.offset).toBeGreaterThan(7.5)
      expect(current.top).toBeGreaterThan(7.5)
      expect(Math.abs(current.offset - quayProfile(z - 1).offset)).toBeLessThan(.05)
    }
  })

  it('rounds and clamps leaf errors across the full signed height range', () => {
    const grid = {
      ...rhine, X: 0, Z: 0, W: 128, H: 128, stride: 129, vertices: 129 ** 2,
      chunkWidth: 128, chunkDepth: 128,
    }
    const h = new Int16Array(grid.vertices)
    h.set([-32768, 32767, -32768])
    h[5] = 6
    h[11 + grid.stride] = 10
    const material = new THREE.MeshLambertMaterial()
    const terrain = buildMesh(h, material, grid)
    terrain.update(5, 1)
    const { position, terrainMorph } = (terrain.root.children[0] as THREE.Mesh).geometry.attributes
    const radius = (x: number, z: number) => {
      for (let i = 0; i < position.count; i++) {
        if (position.getX(i) === x && position.getZ(i) === z) return terrainMorph.getX(i)
      }
    }
    expect(radius(1, 0)).toBe(52) // error 131070
    expect(radius(5, 0)).toBe(20) // ceil(12 * 1.65)
    expect(radius(9, 0)).toBe(19) // flat edge
    expect(radius(11, 1)).toBe(33) // diagonal
    terrain.dispose()
    material.dispose()
  })

  it('grows all shared buffers together on unusually dense terrain without dropping triangles', () => {
    const side = 128 * 12
    const grid = {
      ...rhine, X: 0, Z: 0, W: side, H: side, stride: side + 1, vertices: (side + 1) ** 2,
      chunkWidth: side / 2, chunkDepth: side / 2,
    }
    const heights = Int16Array.from({ length: grid.vertices }, (_, i) =>
      (Math.imul(i, 1234567) ^ (i * 213 >> 3)) & 2047)
    const material = new THREE.MeshLambertMaterial()
    const terrain = buildMesh(heights, material, grid)
    const chunks = terrain.root.children.map(child => (child as THREE.Mesh).geometry)
    const first = chunks[0]
    terrain.update(0, 0)
    expect(first.index!.array).toBeInstanceOf(Uint16Array)
    const retired = vi.fn()
    for (const g of chunks) g.addEventListener('dispose', retired)
    terrain.update(side / 2, side / 2)
    expect(retired).toHaveBeenCalledTimes(chunks.length)
    expect(first.index!.array).toBeInstanceOf(Uint32Array)
    const position = first.getAttribute('position')
    let area = 0
    for (const g of chunks) {
      expect(g.index).toBe(first.index)
      expect(g.getAttribute('position')).toBe(position)
      const { start, count } = g.drawRange
      const index = g.index!.array
      for (let i = start; i < start + count; i += 3) {
        const a = index[i], b = index[i + 1], c = index[i + 2]
        area += ((position.getX(c) - position.getX(a)) * (position.getZ(b) - position.getZ(a)) -
          (position.getX(b) - position.getX(a)) * (position.getZ(c) - position.getZ(a))) / 2
      }
    }
    expect(area).toBe(side ** 2)
    terrain.update(0, 0)
    expect(retired).toHaveBeenCalledTimes(chunks.length)
    terrain.dispose()
    material.dispose()
  })

  it('reuses dense tiles with the same indices and morphs as a fresh build', () => {
    const W = 1024, H = 256
    const grid = {
      ...rhine, X: 0, Z: 0, W, H, stride: W + 1, vertices: (W + 1) * (H + 1),
      chunkWidth: 256, chunkDepth: 128,
    }
    const heights = Int16Array.from({ length: grid.vertices }, (_, i) => (i * 17) % 35)
    // Permanent splits on a remote lane. Earlier tiles change size as
    // we approach, so a saved tile has to rebase its indices each time.
    const route = [20, 230].map(z => ({ x: 880, y: 0.3, z }))
    const work = refine(heights, grid, route)
    let step = work.next()
    while (!step.done) step = work.next()
    const radii = step.value
    const material = new THREE.MeshLambertMaterial()
    const build = () => meshFromRadii(heights, radii, material, grid)
    const mesh = build()
    const snapshot = (m: typeof mesh) => {
      const chunks = m.root.children.map(o => (o as THREE.Mesh).geometry)
      const { index, attributes } = chunks[0]
      const active = (a: THREE.BufferAttribute) => a.array.slice(0, a.updateRanges[0].count)
      return [
        chunks.map(g => g.drawRange), active(index!),
        ...['position', 'normal', 'terrainMorph'].map(k => active(attributes[k] as THREE.BufferAttribute)),
      ]
    }
    for (const x of [44, 50, 66, 122, 128, 760, 867, 875, 880, 300]) {
      const fresh = build()
      mesh.update(x, 128)
      fresh.update(x, 128)
      expect(snapshot(mesh), x + ' m').toEqual(snapshot(fresh))
      fresh.dispose()
    }
    mesh.dispose()
    material.dispose()
  })

  it('covers the whole rectangle with matching edges across tiles and LODs', () => {
    const h = new Int16Array(vertices)
    // A diagonal embankment across the intersection of four tiles.
    for (let z = 2320; z < 2800; z++) {
      for (let x = 1810; x < 2290; x++) h[z * stride + x] = x + z > 4608 ? 730 : 28
    }
    const material = new THREE.MeshLambertMaterial()
    const terrain = buildMesh(h, material)
    expect(terrain.root.children.length).toBeLessThan(30)
    for (const [x, z] of [[2048, 2560], [2021, 2681], [1, H - 2]]) {
      terrain.update(X + x, Z + z)
      let area = 0, count = 0, inverted = 0
      const unmatched = new Set<number>()
      for (const object of terrain.root.children) {
        const g = (object as THREE.Mesh).geometry
        const { start, count: size } = g.drawRange
        const index = g.index!.array
        const pos = g.getAttribute('position')
        count += size / 3
        for (let i = start; i < start + size; i += 3) {
          const a = index[i], b = index[i + 1], c = index[i + 2]
          const twice = (pos.getX(c) - pos.getX(a)) * (pos.getZ(b) - pos.getZ(a)) -
            (pos.getX(b) - pos.getX(a)) * (pos.getZ(c) - pos.getZ(a))
          area += twice / 2
          if (twice <= 0) inverted++
          for (let j = 0; j < 3; j++) {
            const u = index[i + j], v = index[i + (j + 1) % 3]
            const x1 = pos.getX(u) - X, x2 = pos.getX(v) - X
            const z1 = pos.getZ(u) - Z, z2 = pos.getZ(v) - Z
            if (x1 === x2 && (x1 === 0 || x1 === W)) continue
            if (z1 === z2 && (z1 === 0 || z1 === H)) continue
            const p = z1 * stride + x1, q = z2 * stride + x2
            if (!unmatched.delete(q * vertices + p)) unmatched.add(p * vertices + q)
          }
        }
      }
      expect(area).toBe(W * H)
      expect(inverted).toBe(0)
      expect(unmatched.size).toBe(0)
      expect(count).toBeLessThan(120000)
    }
    terrain.dispose()
    expect(terrain.root.children).toHaveLength(0)
    material.dispose()
  }, 15_000)
})
