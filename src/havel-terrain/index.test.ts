import { afterEach, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { Circuit } from '../world/course'
import { count, decode, offsets, sampler, X, Z } from './field'
import { createHavelTerrain } from './index'
import { profile } from './road'

const loop = new Circuit(
  'city',
  'Testprofil',
  [
    { x: -3570, z: 1200, y: 47 },
    { x: -3570, z: 1400, y: 43 },
    { x: -3470, z: 1400, y: 41 },
    { x: -3470, z: 1200, y: 43 },
  ],
  [],
)
const sections = [{ from: 0, to: loop.length, kind: 'chaussee' }] as const

afterEach(() => vi.unstubAllGlobals())

it('uses asymmetric widths and blends both ends of a closed route', () => {
  const parts = [
    { from: 0, to: 100, kind: 'krone' },
    { from: 100, to: 200, kind: 'chaussee' },
    { from: 200, to: 300, kind: 'urban' },
  ] as const
  expect(profile(parts, 300, 30)).toEqual({ left: 3.15, right: 1.65 })
  expect(profile(parts, 300, 100).left).toBeCloseTo(4.475)
  expect(profile(parts, 300, 130)).toEqual({ left: 5.8, right: 1.7 })
  expect(profile(parts, 300, 0)).toEqual(profile(parts, 300, 300))
  expect(profile(parts, 300, 299).right).toBeCloseTo(1.575)
})

it('rejects unsupported resolution jumps and truncated local data', async () => {
  const invalid = new Uint8Array(count).fill(8)
  invalid[0] = 2
  expect(() => offsets(invalid)).toThrow('Rasterweite')
  await expect(decode(new Response('HVL1').body!)).rejects.toThrow('Unvollständig')
  await expect(decode(new Response(new Uint8Array(count + 6)).body!)).rejects.toThrow('Geländeversion')
})

it('decodes HVL1 with split headers and resets the predictor at each tile', async () => {
  const data = new Uint8Array(4 + count + count * 17 * 17 * 2)
  data.set([72, 86, 76, 49])
  data.fill(8, 4, 4 + count)
  const start = 4 + count
  data[start] = 8
  data[start + count * 17 * 17] = 1
  data[start + 17 * 17] = 7
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < data.length; i += 7013) controller.enqueue(data.subarray(i, i + 7013))
      controller.close()
    },
  })
  const field = await decode(stream)
  expect(field.heights[17 * 17 - 1]).toBe(132)
  expect(field.heights[17 * 17]).toBe(-4)
  field.heights.fill(0)
  field.heights[18] = 400
  const ground = sampler(field)
  expect(ground(X + 2, Z + 2)).toBeCloseTo(1)
  expect(ground(X + 14, Z + 2)).toBeCloseTo(1)
  expect(ground(X - 1, Z)).toBe(0)
})

it('builds a Berlin fallback, stitches mixed LODs and releases its resources', async () => {
  vi.stubGlobal('fetch', async () => new Response('<!doctype html>'))
  const terrain = await createHavelTerrain(loop, sections)
  expect(terrain.root.name).toContain('Basismodell')
  expect(terrain.ground(-3679, 2208)).toBeLessThan(0)
  expect(terrain.ground(-2490, -2000)).toBeLessThan(0)
  expect(terrain.ground(-3617, 1314)).toBeCloseTo(48.5, 0)
  for (const x of [-3571.7, -3570, -3564.2]) {
    expect(45 - terrain.ground(x, 1300)).toBeGreaterThan(0.1)
    expect(45 - terrain.ground(x, 1300)).toBeLessThan(0.2)
  }
  const pos = loop.points[0]
  const pages = terrain.root.children as THREE.Mesh[]
  const geometry = pages[0].geometry
  const edges = new Set<number>()
  const heights = new Map<number, number>()
  for (const page of pages) {
    const g = page.geometry,
      { start, count } = g.drawRange
    const xyz = g.getAttribute('position'),
      index = g.index!.array
    function key(k: number) {
      const x = xyz.getX(k),
        z = xyz.getZ(k)
      if ((x - pos.x) ** 2 + (z - pos.z) ** 2 > 1300 ** 2) return -1
      const id = (z - Z) * 16384 + x - X
      if (heights.has(id) && heights.get(id) !== xyz.getY(k)) throw new Error('Unequal shared elevation')
      heights.set(id, xyz.getY(k))
      return id
    }
    for (let i = start; i < start + count; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = key(index[i + j]),
          b = key(index[i + ((j + 1) % 3)])
        if (a < 0 || b < 0) continue
        // Pair reversed edges by coordinates, including across page boundaries.
        const first = Math.min(a, b),
          delta = b - a
        const base = first * 2 ** 24
        if (!edges.delete(base - delta)) edges.add(base + delta)
      }
    }
  }
  expect(heights.size).toBeGreaterThan(5000)
  expect(edges.size).toBe(0)
  const index = geometry.index!,
    version = index.version
  terrain.update(pos.x + 4, pos.z)
  expect(index.version).toBe(version)
  for (let i = 0; i < 32; i++) terrain.update(pos.x + 4, pos.z)
  expect(index.version).toBe(version + 1)
  const dispose = vi.spyOn(geometry, 'dispose')
  terrain.dispose()
  terrain.dispose()
  terrain.update(100, 300)
  expect(dispose).toHaveBeenCalledOnce()
  expect(terrain.root.children).toHaveLength(0)
}, 15_000)

it('cancels a pending worker, closes late images and never starts the fallback', async () => {
  const controller = new AbortController()
  const stop = vi.fn(),
    close = vi.fn()
  vi.stubGlobal(
    'Worker',
    class {
      postMessage() {}
      terminate = stop
    },
  )
  vi.stubGlobal('fetch', async () => new Response('image'))
  let finish!: () => void
  const decode = vi.fn(
    () =>
      new Promise((resolve) => {
        finish = () => resolve({ width: 1920, height: 2240, close })
      }),
  )
  vi.stubGlobal('createImageBitmap', decode)
  const pending = createHavelTerrain(loop, sections, controller.signal)
  await vi.waitFor(() => expect(decode).toHaveBeenCalledOnce())
  controller.abort()
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  finish()
  await vi.waitFor(() => expect(close).toHaveBeenCalledOnce())
  expect(stop).toHaveBeenCalledOnce()
  await expect(createHavelTerrain(loop, sections, controller.signal)).rejects.toMatchObject({
    name: 'AbortError',
  })
})
