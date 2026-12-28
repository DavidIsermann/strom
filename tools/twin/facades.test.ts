import { readFile } from 'node:fs/promises'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BufferAttribute, BufferGeometry, type Mesh, type MeshLambertMaterial } from 'three'
import { loadTwin } from '../../src/twin'
import { facades } from '../../src/twin/facades'
import { Masonry, roofTiles } from '../../src/twin/relief'

// One real wall span, two triangles. The atlas coordinates are intentionally
// skewed, to exercise projection independently of the offline shelf layout.
function frontage(endZ = 409.63) {
  const data = new ArrayBuffer(24 + 6 * 16 + 1)
  new Uint32Array(data, 0, 5).set([0x314e5754, 1, 1, 1, 6])
  new Int16Array(data, 20, 2).set([85, 390])
  const a = [78.4, 7.63, 374.86],
    b = [69.23, 7.63, endZ]
  const c = [69.23, 28.49, endZ],
    d = [78.4, 28.49, 374.86]
  new Float32Array(data, 24, 18).set([...a, ...b, ...c, ...a, ...c, ...d])
  new Uint16Array(data, 96, 12).set([
    8000, 50000, 54000, 52000, 56000, 19000, 8000, 50000, 56000, 19000, 10000, 17000,
  ])
  return data
}

async function fixture(bytes: ArrayBuffer) {
  const bitmap = { width: 4096, height: 4096, close: vi.fn() }
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(bytes)),
  )
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => bitmap),
  )
  const twin = await loadTwin()
  const meshes = twin.root.children as Mesh<BufferGeometry, MeshLambertMaterial>[]
  return { twin, meshes, bitmap }
}

afterEach(() => vi.unstubAllGlobals())

describe('Burgplatz relief', () => {
  it('keeps roof pitch and photo coordinates and skips terraces and distant slopes', () => {
    const roof = new BufferGeometry()
    const slope = [0, 25, 0, 0, 25, 10, 4, 29, 0]
    const flat = [0, 25, 0, 0, 25, 10, 4, 25, 0]
    const yard = slope.map((v, i) => (i % 3 === 0 ? v + 20 : v))
    const pos = new Float32Array([...slope, ...flat, ...yard])
    const uv = new Uint16Array([420, 120, 450, 490, 530, 130, ...Array(12).fill(0)])
    roof.setAttribute('position', new BufferAttribute(pos, 3))
    roof.setAttribute('uv', new BufferAttribute(uv, 2, true))
    roof.computeVertexNormals()
    const batch = new Masonry()
    roofTiles(roof, new Map([[[0, 0, 0, 10], batch]]))
    expect(batch.indices).toEqual([0, 1, 2])
    expect(batch.uv).toEqual([...uv.subarray(0, 6)])
    expect(batch.positions).toEqual(slope.map((v, i) => (i % 3 === 1 ? v + 0.065 : v)))
    expect([...pos.subarray(0, 9)]).toEqual(slope)
  })

  it('only adds detail for a matched wall, shares the photo and leaves the replacement list alone', async () => {
    const { twin, meshes, bitmap } = await fixture(frontage())
    const [base, detail] = meshes
    expect(fetch).toHaveBeenCalledOnce()
    expect(twin.covers(85, 390)).toBe(true)
    expect(detail.material.map).toBe(base.material.map)
    expect(detail.material.alphaToCoverage).toBe(true)
    const { position, normal, surface, uv } = detail.geometry.attributes
    let panes = 0,
      farthest = 0,
      nearest = Infinity
    const width = Math.hypot(-9.17, 34.77)
    for (let i = 0; i < position.count; i++) {
      const depth = ((position.getX(i) - 78.4) * -34.77 - (position.getZ(i) - 374.86) * 9.17) / width
      if (surface.getZ(i) >= 5) {
        panes++
        nearest = Math.min(nearest, depth)
      }
      farthest = Math.max(farthest, depth)
    }
    expect(panes).toBe((3 * 10 + 20) * 4)
    expect(nearest).toBeCloseTo(0.136, 3)
    expect(farthest).toBeGreaterThan(0.9)
    expect(normal.array.every(Number.isFinite)).toBe(true)
    // The projected sill / cladding vertices must sample this wall's island.
    const wallUV = Array.from({ length: uv.count }, (_, i) => i).filter((i) => surface.getZ(i) === 1)
    expect(wallUV.length).toBeGreaterThan(0)
    expect(
      wallUV.every(
        (i) => uv.getX(i) > 0.12 && uv.getX(i) < 0.86 && uv.getY(i) > 0.25 && uv.getY(i) < 0.8,
      ),
    ).toBe(true)
    twin.update(41, 291)
    expect(detail.visible && detail.castShadow).toBe(true)
    twin.update(0, 1000)
    expect(detail.visible || detail.castShadow).toBe(false)
    expect(base.visible).toBe(true)
    const geometry = vi.spyOn(detail.geometry, 'dispose')
    const material = vi.spyOn(detail.material, 'dispose')
    const map = vi.spyOn(base.material.map!, 'dispose')
    twin.dispose()
    twin.dispose()
    for (const dispose of [geometry, material, map, bitmap.close]) expect(dispose).toHaveBeenCalledOnce()
  })

  it('keeps the original photo when the building changes or detail would exceed the memory budget', async () => {
    const changed = await fixture(frontage(411))
    expect(changed.meshes).toHaveLength(1)
    changed.twin.dispose()
    const { twin, meshes } = await fixture(frontage())
    expect(facades([meshes[0]], meshes[0].material.map!, 1)).toEqual([])
    twin.dispose()
  })
})

// Opt in on either machine. CI and clean worktrees do not require municipal data.
const local = process.env.STROM_TWIN_TEST
it.runIf(local)(
  'checks the complete offline TWN1 against the GPU budget and validates all geometry',
  async () => {
    const data = await readFile(local!)
    const { twin, meshes } = await fixture(Uint8Array.from(data).buffer)
    const details = meshes.filter((m) => m.geometry.getAttribute('surface'))
    expect(details).toHaveLength(4)
    expect(new Set(meshes.map((m) => m.material.map)).size).toBe(1)
    let bytes = (4 * (4 ** 13 - 1)) / 3
    for (const { geometry } of meshes) {
      for (const attr of Object.values(geometry.attributes)) {
        bytes += attr.array.byteLength
        expect(attr.array.every(Number.isFinite)).toBe(true)
      }
      if (!geometry.index) continue
      bytes += geometry.index.array.byteLength
      expect(geometry.index.array.every((i) => i < geometry.attributes.position.count)).toBe(true)
      const normal = geometry.attributes.normal
      let short = 0
      for (let i = 0; i < normal.count; i++) {
        if (Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) < 0.99) ++short
      }
      expect(short).toBe(0)
    }
    expect(bytes).toBeLessThanOrEqual(100_000_000)
    twin.dispose()
  },
)
