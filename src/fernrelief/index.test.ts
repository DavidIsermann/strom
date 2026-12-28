import { refine } from './refine'
import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createLongTerrain } from './index'
import { columns, decodeStrip, groundSampler, rows, strips, tileSize, X, Z, type Tile } from './field'
import { buildMesh } from './mesh'

function tile(step: number, x = 0, z = 0): Tile {
  const stride = tileSize / step + 1
  const heights = Int16Array.from({ length: stride ** 2 }, (_, i) => {
    const u = x + (i % stride) * step,
      v = z + Math.floor(i / stride) * step
    return 400 + Math.round(250 * Math.sin(0.28 * u) * Math.cos(0.113 * v))
  })
  return { step, stride, heights, radii: new Uint16Array(heights.length), photo: false }
}

describe('Long terrain', () => {
  it('rejects missing and malformed data before creating a scene', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }))
    try {
      await expect(createLongTerrain({ route: [] })).rejects.toThrow('Missing local terrain')
    } finally {
      vi.unstubAllGlobals()
    }
    expect(() => decodeStrip(new Uint8Array(4), 0)).toThrow('Invalid long terrain')
  })

  it('resets the delta predictor at each tile and shares one pair of buffers per strip', () => {
    const count = (columns * rows) / strips
    const start = 5 + count
    const fine = (tileSize + 1) ** 2
    const coarse = (tileSize / 4 + 1) ** 2
    const samples = fine + (count - 1) * coarse
    const bytes = new Uint8Array(start + 2 * samples)
    bytes.set([70, 82, 76, 49, 2, 3]) // FRL1, strip 2, one fine tile with a photograph
    bytes[start] = 4
    bytes[start + samples] = 1
    bytes[start + fine] = 9
    const [a, b, c] = decodeStrip(bytes, 2)
    expect(a.photo).toBe(true)
    expect(a.heights.at(-1)).toBe(130)
    expect(b.heights.at(-1)).toBe(-5)
    expect(c.heights[0]).toBe(0)
    expect(a.heights.buffer).toBe(b.heights.buffer)
    expect(a.radii.buffer).toBe(b.radii.buffer)
    expect(() => decodeStrip(bytes.subarray(0, -1), 2)).toThrow('Invalid long terrain')
    expect(() => decodeStrip(bytes, 1)).toThrow('Invalid long terrain')
  })

  it('samples mirrored diagonals and both grid pitches, including negative world coordinates', () => {
    for (const step of [1, 4]) {
      const t = tile(step)
      t.heights.fill(0)
      t.heights[t.stride + 1] = 400
      const sample = groundSampler({ width: 1, depth: 1, tiles: [t] })
      expect(sample(X + 0.25 * step, Z + 0.25 * step)).toBeCloseTo(1)
      expect(sample(X + 1.75 * step, Z + 0.25 * step)).toBeCloseTo(1)
      expect(sample(X + 1.25 * step, Z + 0.9 * step)).toBeCloseTo(3)
      expect(sample(X - 1, Z)).toBe(0)
      expect(sample(X + tileSize, Z + tileSize)).toBe(0)
    }
  })

  it('stitches neighbouring fine and coarse grids without holes or T-junctions', () => {
    const size = tileSize * 4
    const tiles = [4, 4, 4, 4, 4, 1, 1, 4, 4, 1, 4, 4, 4, 4, 4, 4].map((step, i) =>
      tile(step, (i % 4) * tileSize, Math.floor(i / 4) * tileSize),
    )
    const material = new THREE.MeshLambertMaterial()
    const field = { tiles, width: 4, depth: 4 }
    refine(field, [])
    const terrain = buildMesh(field, material)
    for (const [x, z] of [
      [256, 256],
      [133, 128],
      [343, 218],
    ]) {
      terrain.update(X + x, Z + z)
      const g = terrain.pages[0].mesh.geometry
      const pos = g.getAttribute('position'),
        index = g.index!.array
      const edge = new Set<number>()
      let area = 0
      for (let i = 0; i < g.drawRange.count; i += 3) {
        const a = index[i],
          b = index[i + 1],
          c = index[i + 2]
        const twice =
          (pos.getX(c) - pos.getX(a)) * (pos.getZ(b) - pos.getZ(a)) -
          (pos.getX(b) - pos.getX(a)) * (pos.getZ(c) - pos.getZ(a))
        if (twice <= 0) throw new Error('inverted terrain triangle')
        area += twice * 0.5
        for (let k = 0; k < 3; k++) {
          const u = index[i + k],
            v = index[i + ((k + 1) % 3)]
          const x1 = pos.getX(u) - X,
            z1 = pos.getZ(u) - Z,
            x2 = pos.getX(v) - X,
            z2 = pos.getZ(v) - Z
          if (x1 === x2 && (!x1 || x1 === size)) continue
          if (z1 === z2 && (!z1 || z1 === size)) continue
          const p = z1 * (size + 1) + x1,
            q = z2 * (size + 1) + x2
          if (!edge.delete(p * 1e6 + q)) edge.add(q * 1e6 + p)
        }
      }
      expect(area).toBe(size * size)
      expect(edge.size).toBe(0)
    }
    // Short advances can span several animation frames. Never expose a
    // partially updated index buffer while a new LOD is being prepared.
    const index = terrain.pages[0].mesh.geometry.index!
    const before = index.version
    terrain.update(X + 347, Z + 218)
    expect(index.version).toBe(before)
    for (let frame = 0; frame < 25; frame++) terrain.update(X + 347, Z + 218)
    expect(index.version).toBe(before + 1)
    terrain.dispose()
    material.dispose()
    expect(terrain.root.children).toHaveLength(0)
  })
})
