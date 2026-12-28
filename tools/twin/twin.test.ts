import { afterEach, describe, expect, it, vi } from 'vitest'
import { Group, Mesh, SRGBColorSpace } from 'three'
import { loadTwin } from '../../src/twin'

function bundle() {
  const data = new ArrayBuffer(16 + 4 + 8 + 48 + 1)
  new Uint32Array(data, 0, 5).set([0x314e5754, 2, 1, 1, 3])
  new Int16Array(data, 20, 4).set([-39, 720, -552, -24])
  new Float32Array(data, 28, 9).set([-40, 6, 720, -38, 6, 720, -39, 9, 720])
  new Uint16Array(data, 64, 6).set([0, 65535, 65535, 65535, 32768, 0])
  return data
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('riverfront building overlay', () => {
  it('only covers exact replaced anchors after the local texture is ready', async () => {
    const fetch = vi.fn(async () => new Response(bundle()))
    const bitmap = { width: 4096, height: 4096, close: vi.fn() }
    vi.stubGlobal('fetch', fetch)
    vi.stubGlobal('createImageBitmap', vi.fn(async () => bitmap))
    const twin = await loadTwin('/demo/twin')
    expect(fetch).toHaveBeenCalledWith('/demo/twin/ufer.bin', { mode: 'same-origin' })
    expect(twin.covers(-39, 720)).toBe(true)
    expect(twin.covers(-552, -24)).toBe(true)
    expect(twin.covers(-39.1, 720)).toBe(false)
    expect(twin.covers(-39, 721)).toBe(false)
    expect(twin.covers(-40, 65536 + 720)).toBe(false)
    const scene = new Group().add(twin.root)
    const mesh = twin.root.children[0] as Mesh
    expect(mesh.geometry.getAttribute('uv').getY(0)).toBe(1)
    expect(mesh.geometry.getAttribute('normal').getZ(1)).toBe(1)
    expect(mesh.material).toMatchObject({ map: { colorSpace: SRGBColorSpace, flipY: false } })
    twin.update(-39, 720)
    expect(mesh.castShadow && mesh.receiveShadow && mesh.visible).toBe(true)
    twin.update(200, 720)
    expect(mesh.castShadow || mesh.receiveShadow).toBe(false)
    expect(mesh.visible).toBe(true)
    twin.update(1800, 720)
    expect(mesh.visible).toBe(false)
    const dispose = vi.spyOn(mesh.geometry, 'dispose')
    twin.dispose()
    twin.dispose()
    expect(twin.covers(-39, 720)).toBe(false)
    expect(scene.children).toHaveLength(0)
    expect(dispose).toHaveBeenCalledOnce()
    expect(bitmap.close).toHaveBeenCalledOnce()
  })

  it('rejects missing, truncated or incompatible data before the City is filtered', async () => {
    const bad = bundle()
    new Uint32Array(bad, 16, 1)[0] = 4
    for (const response of [new Response(null, { status: 404 }), new Response(new ArrayBuffer(2)),
      new Response(bundle().slice(0, -1)), new Response(bad)]) {
      vi.stubGlobal('fetch', async () => response)
      await expect(loadTwin()).rejects.toThrow(/TWN1|404/)
    }
    const close = vi.fn()
    vi.stubGlobal('fetch', async () => new Response(bundle()))
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close }))
    await expect(loadTwin()).rejects.toThrow(/atlas/)
    expect(close).toHaveBeenCalledOnce()
  })
})
