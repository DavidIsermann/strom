import { afterEach, expect, it, vi } from 'vitest'
import { BufferGeometry, type Mesh, type MeshLambertMaterial } from 'three'
import { loadTwin } from './index'

function fixture() {
  const bytes = new ArrayBuffer(24 + 48 + 1024)
  new Uint32Array(bytes, 0, 5).set([0x314e5754, 1, 1, 1024, 3])
  new Int16Array(bytes, 20, 2).set([5, 6])
  new Float32Array(bytes, 24, 9).set([5, 1, 6, 6, 1, 6, 5, 2, 6])
  const close = vi.fn()
  vi.stubGlobal('fetch', async () => new Response(bytes))
  vi.stubGlobal('createImageBitmap', async () => ({ width: 4096, height: 4096, close }))
  return close
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('drops the packed WebP, closes the decoded atlas after upload and keeps its GPU owner alive', async () => {
  const close = fixture()
  const twin = await loadTwin()
  const mesh = twin.root.children[0] as Mesh<BufferGeometry, MeshLambertMaterial>
  const { position, uv } = mesh.geometry.attributes
  expect(position.array.buffer).toBe(uv.array.buffer)
  expect(position.array.buffer.byteLength).toBe(48)
  const atlas = mesh.material.map!
  const dispose = vi.spyOn(atlas, 'dispose')
  const { source, version } = atlas
  twin.update(2000, 6)
  expect(close).not.toHaveBeenCalled()
  twin.update(5, 6)
  atlas.onUpdate!(atlas)
  expect(close).toHaveBeenCalledOnce()
  expect(dispose).not.toHaveBeenCalled()
  expect(atlas.source).toBe(source)
  expect(atlas.version).toBe(version)
  expect(twin.covers(5, 6)).toBe(true)
  twin.dispose()
  twin.dispose()
  expect(close).toHaveBeenCalledOnce()
  expect(dispose).toHaveBeenCalledOnce()
})

it('closes the bitmap on failure during geometry construction', async () => {
  const close = fixture()
  vi.spyOn(BufferGeometry.prototype, 'computeVertexNormals').mockImplementation(() => {
    throw new Error('incomplete mesh')
  })
  await expect(loadTwin()).rejects.toThrow('incomplete mesh')
  expect(close).toHaveBeenCalledOnce()
})
