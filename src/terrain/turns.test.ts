import { gzipSync } from 'node:zlib'
import { afterEach, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createTerrain } from './index'
import { inTurns } from './turns'

// The smallest field that createTerrain accepts: two tiles in each direction.
const small = vi.hoisted(() => {
  const side = 256
  return {
    file: 'small.bin', X: 0, Z: 0, W: side, H: side, texel: 128, stride: side + 1,
    vertices: (side + 1) ** 2, chunkWidth: 128, chunkDepth: 128, textureWidth: 2, textureHeight: 2,
  }
})
vi.mock('./grid', async (original) => ({ ...(await original<object>()), rhine: small }))

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

// Rough, repeatable relief, up to about 2.5 m. The path is high enough to clear it.
const route = [[20, 20], [230, 60], [200, 220], [40, 180]].map(([x, z]) => ({ x, z, y: 3 }))
const options = { route, eastBank: [], westBank: [], bridges: [] }

function packet() {
  const { vertices, stride } = small
  const bytes = new Uint8Array(4 + 2 * vertices + 4 * 4)
  bytes.set(new TextEncoder().encode('RHE1'))
  let last = 0
  for (let i = 0; i < vertices; i++) {
    if (i % stride === 0) last = 0
    const height = (Math.imul(i, 1234567) ^ ((i * 213) >> 3)) & 255
    const delta = height - last
    const zig = (delta << 1) ^ (delta >> 31)
    bytes[4 + i] = zig & 255
    bytes[4 + vertices + i] = zig >> 8
    last = height
  }
  return bytes
}

function mockAssets() {
  vi.stubGlobal('fetch', async () => new Response(gzipSync(packet())))
  vi.stubGlobal('document', {
    createElement: () => ({
      getContext: () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8Array(4) }) }),
    }),
  })
  vi.spyOn(THREE.ImageLoader.prototype, 'loadAsync').mockResolvedValue({} as HTMLImageElement)
}

/** Every reading of the clock uses up a full slice, so each row gets its own turn. */
function busyClock() {
  let now = 0
  vi.spyOn(performance, 'now').mockImplementation(() => (now += 1000))
}

function contents(terrain: Awaited<ReturnType<typeof createTerrain>>) {
  return terrain.root.children.map((child) => {
    const { attributes, index, drawRange } = (child as THREE.Mesh).geometry
    return {
      ...Object.fromEntries(Object.entries(attributes).map(([name, a]) => [name, a.array.slice()])),
      index: index!.array.slice(),
      drawRange: { ...drawRange },
    }
  })
}

it('builds the identical mesh with a handover after every row', async () => {
  mockAssets()
  const direct = await createTerrain(options)
  busyClock()
  const step = vi.fn(async () => {})
  const paced = await createTerrain(options, undefined, step)
  expect(step.mock.calls.length).toBeGreaterThan(small.H)
  expect(contents(paced)).toEqual(contents(direct))
  direct.update(200, 220)
  paced.update(200, 220)
  expect(contents(paced)).toEqual(contents(direct))
  direct.dispose()
  paced.dispose()
})

it('stops at the first handover after cancellation and releases every texture', async () => {
  mockAssets()
  busyClock()
  const textures = vi.spyOn(THREE.Texture.prototype, 'dispose')
  const materials = vi.spyOn(THREE.Material.prototype, 'dispose')
  const meshes = vi.spyOn(THREE.Object3D.prototype, 'add')
  const abort = new AbortController()
  const reason = new Error('left the course')
  // This step does not check the signal itself.
  const step = vi.fn(async () => {
    if (step.mock.calls.length === 5) abort.abort(reason)
  })
  await expect(createTerrain(options, abort.signal, step)).rejects.toBe(reason)
  expect(step).toHaveBeenCalledTimes(5)
  expect(materials).toHaveBeenCalledOnce()
  expect(textures).toHaveBeenCalledTimes(5) // field and four detail maps
  expect(meshes).not.toHaveBeenCalled()
})

it('also cleans up when the step itself rejects', async () => {
  mockAssets()
  const materials = vi.spyOn(THREE.Material.prototype, 'dispose')
  const failure = new Error('stopped')
  await expect(createTerrain(options, undefined, () => Promise.reject(failure))).rejects.toBe(failure)
  expect(materials).toHaveBeenCalledOnce()
})

it('keeps working within a slice and hands over only once it is used up', async () => {
  let now = 0
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  const slices: number[] = []
  function* work() {
    for (let i = 0; i < 100; i++) {
      now++
      slices[slices.length - 1]++
      yield
    }
    return 'done'
  }
  // Time spent waiting for the next turn must not count towards the slice.
  const step = async () => {
    now += 500
    slices.push(0)
  }
  expect(await inTurns(work(), step)).toBe('done')
  expect(slices).toEqual([45, 45, 10])
})
