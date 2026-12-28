import { gzipSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InstancedMesh } from 'three'
import { createPeople } from '../promenade-people'
import { loadPortraits, unpack } from './library'

// A three-vertex page is enough to test the actual narrow integer layout and
// lifetime rules even on a checkout without the optional assets.
function clip() {
  const size = 16 + 3 * 22 + 6 + 24
  const buffer = new Uint8Array(8 + 8 * size)
  buffer.set([82, 72, 80, 49, 8])
  const v = new DataView(buffer.buffer)
  for (let id = 0; id < 8; id++) {
    const start = 8 + size * id
    buffer.set([3, 0, 0, 0, 3, 0, 0, 0, 24, 0, 0, 0, 215, 174, 128], start)
    for (let i = 0; i < 3; i++) {
      const o = start + 16 + i * 22
      v.setInt16(o + i * 2, 16384, true)
      v.setInt8(o + 8, -127)
      v.setUint8(o + 9, i)
      v.setUint16(o + 10, 65535, true)
      v.setInt8(o + 14, -127)
      v.setUint8(o + 20, 215)
    }
    buffer.set([0, 0, 1, 0, 2, 0], start + 82)
    buffer.set([82, 73, 70, 70, 16, 0, 0, 0, 87, 69, 66, 80], start + 88)
  }
  return buffer
}
afterEach(() => vi.unstubAllGlobals())

describe('RHP1 portrait library', () => {
  it('unpacks normalised coordinates, expressions and colours', () => {
    const pages = unpack(clip())
    expect(pages).toHaveLength(8)
    const { geometry: g, reference, image } = pages[1]
    expect(g.getAttribute('position').getZ(2)).toBeCloseTo(0.5)
    expect(g.getAttribute('normal').getZ(1)).toBe(-1)
    expect(g.getAttribute('closeEye').getX(0)).toBe(-1)
    expect(g.getAttribute('uv').getX(1)).toBe(1)
    expect(g.getAttribute('region').getY(2)).toBe(215)
    expect(reference.getHex()).toBe(0xd7ae80)
    expect(image.type).toBe('image/webp')
  })
  it('rejects invalid counts, truncated data, unsafe indices and unknown surface ids', () => {
    for (const [offset, value] of [
      [0, 0],
      [4, 9],
      [10, 23],
      [33, 8],
      [90, 3],
      [96, 74],
    ]) {
      const bytes = clip()
      bytes[offset] = value
      expect(() => unpack(bytes)).toThrow()
    }
    expect(() => unpack(clip().slice(0, -1))).toThrow()
    expect(() => unpack(new Uint8Array(7 * 1024 * 1024))).toThrow()
  })
  it('cleans up decoded pages on partial failure, and falls back without pictures', async () => {
    vi.stubGlobal('fetch', async () => new Response(new Uint8Array(gzipSync(clip()))))
    const close = vi.fn()
    let i = 0
    vi.stubGlobal('createImageBitmap', async () => ({
      width: ++i === 4 ? 280 : 768,
      height: 768,
      close,
    }))
    expect(await loadPortraits()).toBeUndefined()
    expect(close).toHaveBeenCalledTimes(8)
    vi.stubGlobal(
      'fetch',
      async () => new Response('<html>', { headers: { 'content-type': 'text/html' } }),
    )
    expect(await loadPortraits()).toBeUndefined()
  })
  it('caps the number of near heads and releases unused and uploaded pages once', async () => {
    const close = vi.fn()
    vi.stubGlobal('fetch', async () => new Response(new Uint8Array(gzipSync(clip()))))
    vi.stubGlobal('createImageBitmap', async () => ({ width: 768, height: 768, close }))
    const faces = await loadPortraits()
    expect(faces).toHaveLength(8)
    const cast = createPeople(
      Array.from({ length: 44 }, (_, i) => ({
        x: i * 0.39,
        y: 0,
        z: 0,
        heading: 1,
        action: 'stand' as const,
      })),
      faces,
    )
    const heads = cast.root.children.filter((c) =>
      c.name.startsWith('Rheinwerft · Porträt'),
    ) as InstancedMesh[]
    const count = () => heads.reduce((total, x) => total + x.count, 0)
    cast.update(0, 0, 0)
    expect(count()).toBe(8)
    const glances = () =>
      heads.flatMap(({ geometry, count }) => {
        const gaze = geometry.getAttribute('glance')
        return Array.from({ length: count }, (_, i) => [gaze.getX(i), gaze.getY(i)])
      })
    const first = glances()
    expect(first.every(([x, y]) => Math.abs(x) < 0.091 && Math.abs(y) < 0.04)).toBe(true)
    cast.update(0, 0, 4)
    expect(glances()).not.toEqual(first)
    cast.update(0, 0, 0)
    expect(glances()).toEqual(first)
    for (const { map } of faces!.slice(0, 3)) map.onUpdate?.(map)
    expect(close).toHaveBeenCalledTimes(3)
    cast.update(0, 21, 6)
    expect(count()).toBe(0)
    cast.update(0, 0, 0)
    expect(glances()).toEqual(first)
    cast.dispose()
    cast.dispose()
    expect(close).toHaveBeenCalledTimes(8)
  })
})
