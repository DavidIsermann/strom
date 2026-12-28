import { afterEach, describe, expect, it, vi } from 'vitest'
import { NoColorSpace, RGBA_ASTC_4x4_Format, SRGBColorSpace } from 'three'
import { loadSurface, readBlocks } from './blocks'
import { initialMaps } from './initialMaps'

function bytes(normal: boolean) {
  const block = new ArrayBuffer(5592440)
  new Uint8Array(block).set([0x52, 0x42, 0x41, 0x31, 0, 8, +normal, 4])
  return block
}

describe('native ASTC surfaces', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('keeps 12 aligned views over one buffer, including the last two sub-block mips', () => {
    const source = bytes(false)
    const color = readBlocks(source, false)
    expect(color.format).toBe(RGBA_ASTC_4x4_Format)
    expect(color.colorSpace).toBe(SRGBColorSpace)
    expect(color.flipY || color.generateMipmaps).toBe(false)
    expect(color.mipmaps).toHaveLength(12)
    let pos = 8
    for (const [i, mip] of color.mipmaps.entries()) {
      expect(mip.width).toBe(2048 >> i)
      expect(mip.data.buffer).toBe(source)
      expect(mip.data.byteOffset).toBe(pos)
      expect(mip.data.byteLength).toBe(Math.max(16, mip.width ** 2))
      pos += mip.data.byteLength
    }
    expect(pos).toBe(source.byteLength)
    color.onUpdate!(color)
    expect(color.onUpdate).toBeNull()
    for (const mip of color.mipmaps) expect(mip.data.byteLength).toBe(0)
    color.dispose()
    const normal = readBlocks(bytes(true), true)
    expect(normal.colorSpace).toBe(NoColorSpace)
    normal.dispose()
    expect(normal.mipmaps[0].data.byteLength).toBe(0)
  })
  it('rejects swapped maps, wrong formats, truncated or extra mip levels', () => {
    const source = bytes(false)
    expect(() => readBlocks(source, true)).toThrow()
    expect(() => readBlocks(source.slice(0, -16), false)).toThrow()
    expect(() => readBlocks(new ArrayBuffer(source.byteLength + 16), false)).toThrow()
    for (const index of [0, 3, 5, 7]) {
      new Uint8Array(source)[index] ^= 1
      expect(() => readBlocks(source, false)).toThrow()
      new Uint8Array(source)[index] ^= 1
    }
  })
  it('uses the browser decoder directly if the GPU lacks ASTC', () => {
    const request = vi.fn()
    vi.stubGlobal('fetch', request)
    const fallback = vi.fn()
    loadSurface(initialMaps().manager, '/quay/basalt', false, vi.fn(), fallback)
    expect(fallback).toHaveBeenCalledOnce()
    expect(request).not.toHaveBeenCalled()
  })
  it('holds the graphics gate through an invalid block and its image fallback', async () => {
    const { manager, ready } = initialMaps(true)
    const request = vi.fn(async () => new Response('fallback page'))
    vi.stubGlobal('fetch', request)
    const accept = vi.fn()
    const order: string[] = []
    loadSurface(manager, '/quay/masonry', false, accept, () => {
      order.push('fallback')
      manager.itemStart('image')
      setTimeout(() => {
        order.push('image')
        manager.itemEnd('image')
      }, 1)
    })
    await ready()
    expect(accept).not.toHaveBeenCalled()
    expect(order).toEqual(['fallback', 'image'])
  })
  it('drops a late reply on disposal without decoding or starting a fallback', async () => {
    const { manager, ready } = initialMaps(true)
    const accept = vi.fn()
    const fallback = vi.fn()
    vi.stubGlobal('fetch', async () => new Response(bytes(true)))
    loadSurface(manager, '/quay/setts-normal', true, accept, fallback)
    manager.abort()
    await ready()
    expect(accept).not.toHaveBeenCalled()
    expect(fallback).not.toHaveBeenCalled()
  })
})

describe('quay maps on GPUs without ASTC', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('prepares flipped WebP pixels off the draw path and releases them once uploaded', async () => {
    const { manager, ready } = initialMaps()
    const close = vi.fn()
    const decode = vi.fn(async () => ({ width: 2048, height: 2048, close }))
    const fetch = vi.fn(async () => new Response(new Blob(['local WebP'])))
    vi.stubGlobal('createImageBitmap', decode)
    vi.stubGlobal('fetch', fetch)
    const accept = vi.fn()
    const fallback = vi.fn()
    loadSurface(manager, '/quay/basalt-normal', true, accept, fallback)
    await ready()
    expect(fetch).toHaveBeenCalledWith('/quay/basalt-normal.webp', {
      signal: manager.abortController.signal,
    })
    expect(decode).toHaveBeenCalledWith(expect.any(Blob), {
      imageOrientation: 'flipY',
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    })
    expect(fallback).not.toHaveBeenCalled()
    const map = accept.mock.calls[0][0]
    expect(map.flipY).toBe(false)
    expect(map.version).toBe(1)
    expect(close).not.toHaveBeenCalled()
    map.onUpdate(map)
    map.dispose()
    expect(close).toHaveBeenCalledOnce()
  })

  it('closes a pending bitmap if the rider changes course during decode', async () => {
    const { manager, ready } = initialMaps()
    const close = vi.fn()
    vi.stubGlobal('fetch', async () => new Response('WebP'))
    vi.stubGlobal('createImageBitmap', async () => {
      manager.abort()
      return { width: 2048, height: 2048, close }
    })
    const accept = vi.fn(),
      fallback = vi.fn()
    loadSurface(manager, '/quay/masonry', false, accept, fallback)
    await ready()
    expect(accept).not.toHaveBeenCalled()
    expect(fallback).not.toHaveBeenCalled()
    expect(close).toHaveBeenCalledOnce()
  })

  it('can still use the standard image loader if both ASTC and bitmap decode fail', async () => {
    const { manager, ready } = initialMaps(true)
    const fetch = vi.fn(async () => new Response('wrong format'))
    vi.stubGlobal('fetch', fetch)
    vi.stubGlobal('createImageBitmap', async () => {
      throw new Error('not supported')
    })
    const accept = vi.fn(),
      fallback = vi.fn()
    loadSurface(manager, '/quay/setts', false, accept, fallback)
    await ready()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(accept).not.toHaveBeenCalled()
    expect(fallback).toHaveBeenCalledOnce()
  })
})
