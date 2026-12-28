import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { Box3, Mesh, type MeshLambertMaterial, type Uniform } from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { circuits } from '../world/course'
import { buildings } from './buildings.json'
import { createPaderbornCity, levelAt, SIGHT } from './city'
import { createField } from './field'

const point = (x: number, z: number, y = 0) => ({ x, y, z })
type Banks = Pick<(typeof circuits.haxterberg)['geography'], 'eastBank' | 'westBank' | 'basins'>
const bank: Banks = { eastBank: [], westBank: [], basins: [] }
const course = {
  points: [point(-100, 60), point(100, 60), point(0, 200)],
  geography: { ...circuits.haxterberg.geography, ...bank },
}

/** One tile with two buildings at absolute heights. The last two corners of each are buried. */
function sample() {
  const start = 16 + 36 * 4 + 4
  const n = 8
  const pos = start + 20 + 2 * 20
  const buffer = new ArrayBuffer(pos + 24 * n + 12 * 4)
  new Uint32Array(buffer, 0, 4).set([0x3154434e, 1, 1, 2])
  new Int32Array(buffer, start, 5).set([0, 0, 2, n, 12])
  for (const [k, x] of [0, 30].entries()) {
    const at = start + 20 + 20 * k
    new Int16Array(buffer, at, 2).set([x, 0])
    new Uint32Array(buffer, at + 4, 4).set([4, 3, 3, k])
    new Int16Array(buffer, pos + 24 * k, 12).set(
      [x, 40, 0, x, 40, 5, x + 5, 32, 5, x + 5, 32, 0].map((v) => v * 50),
    )
    new Uint8Array(buffer, pos + 20 * n + 16 * k, 16).set([
      8, 0, 1, 1, 8, 0, 1, 1, 136, 0, 1, 1, 136, 0, 1, 1,
    ])
    new Uint32Array(buffer, pos + 24 * n + 24 * k, 6).set([0, 1, 2, 0, 2, 3].map((i) => i + 4 * k))
  }
  return new Uint8Array(gzipSync(new Uint8Array(buffer)))
}

beforeEach(() => {
  const context = new Proxy(
    {},
    { get: (_, key) => () => (key === 'createLinearGradient' ? { addColorStop() {} } : undefined) },
  )
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
})
afterEach(() => vi.unstubAllGlobals())

describe('Paderborn city', () => {
  it('keeps surveyed heights, only lowers buried corners and switches the evening light', async () => {
    const fetch = vi.fn(async () => new Response(sample()))
    vi.stubGlobal('fetch', fetch)
    const { signal } = new AbortController()
    const city = await createPaderbornCity(course, () => 30, [], signal)
    expect(fetch).toHaveBeenCalledWith('/paderborn/stadt.bin', { mode: 'same-origin', signal })
    const mesh = city.root.children[0] as Mesh
    const xyz = mesh.geometry.getAttribute('position')
    expect(xyz.getY(0)).toBe(40)
    expect(xyz.getY(2)).toBe(29.5)
    // From the ground, not from y = 0: 10 m of roof plus the margin.
    expect(mesh.geometry.getAttribute('northRise').getY(0)).toBe(115)
    const program = {
      uniforms: {} as Record<string, Uniform<unknown>>,
      vertexShader: '#include <begin_vertex>',
      fragmentShader: 'void main() {',
    }
    const material = mesh.material as MeshLambertMaterial
    material.onBeforeCompile(program as never, {} as never)
    expect(program.vertexShader).toContain('riseFromGround(transformed);')
    expect(program.fragmentShader).toContain('float occupied=style==10. && part>0.')
    expect(program.uniforms.facadeDusk.value).toBe(false)
    city.setDusk?.(true)
    expect(program.uniforms.facadeDusk.value).toBe(true)
    const disposed = [mesh.geometry, material].map((item) => vi.spyOn(item, 'dispose'))
    city.dispose()
    city.dispose()
    for (const spy of disposed) expect(spy).toHaveBeenCalledTimes(1)
    expect(city.root.children).toHaveLength(0)
  })

  it('shows less with distance and nothing beyond the last level', async () => {
    vi.stubGlobal('fetch', async () => new Response(sample()))
    const city = await createPaderbornCity(course, () => 30, [])
    const mesh = city.root.children[0] as Mesh
    const at = (z: number) => {
      city.update(0, z, 0)
      return mesh.visible ? mesh.geometry.drawRange.count : 0
    }
    expect([0, 150, 700, 1300].map(at)).toEqual([12, 6, 3, 0])
    city.dispose()
  })

  it('leaves out replaced buildings and everything over the road or the river', async () => {
    vi.stubGlobal('fetch', async () => new Response(sample()))
    const parts = async (options: typeof course, sites: { x: number; z: number; radius: number }[]) => {
      const city = await createPaderbornCity(options, () => 30, sites)
      const n = city.root.children.length
        ? (city.root.children[0] as Mesh).geometry.getAttribute('position').count / 4
        : 0
      city.dispose()
      return n
    }
    expect(await parts(course, [])).toBe(2)
    expect(await parts(course, [{ x: 30, z: 0, radius: 1 }])).toBe(1)
    expect(await parts({ ...course, points: [point(-20, 2), point(20, 2)] }, [])).toBe(1)
    const eastBank = [point(-4, -50, 20), point(-4, 50, 20)],
      westBank = [point(10, -50, 20), point(10, 50, 20)]
    expect(await parts({ ...course, geography: { ...course.geography, eastBank, westBank } }, [])).toBe(
      1,
    )
  })

  it('moves through one level at a time without jumps', () => {
    const bands = Object.values(SIGHT)
    bands.forEach(([near, far], i) => {
      expect(levelAt(near ** 2)).toBe(i + 1)
      expect(levelAt(far ** 2)).toBe(i)
      if (i) expect(far).toBeLessThan(bands[i - 1][0])
    })
    for (let d = 1300; d > 0; d -= 0.25)
      expect(levelAt((d - 0.25) ** 2) - levelAt(d * d)).toBeLessThan(0.03)
  })

  it.each([404, 200])(
    'builds simple houses if the package is missing or broken (%i)',
    async (status) => {
      vi.stubGlobal('fetch', async () => new Response('<html>', { status }))
      const { ground } = createField(circuits.haxterberg)
      const city = await createPaderbornCity(circuits.haxterberg, ground, [])
      expect(city.root.children.length).toBeGreaterThan(50)
      const box = new Box3().setFromObject(city.root)
      // The highest point is the west tower of the cathedral or the block on the hill.
      expect(Math.abs(box.max.y - Math.max(...buildings.map((row) => row[1])) / 10)).toBeLessThan(0.06)
      city.update(9000, 9000, 0)
      expect(city.root.children.some((cell) => cell.visible)).toBe(false)
      city.dispose()
    },
  )

  it('stops when the rider leaves, also without the package', async () => {
    const controller = new AbortController()
    vi.stubGlobal('fetch', async () => {
      controller.abort()
      throw new Error('Offline')
    })
    for (let i = 0; i < 2; i++)
      await expect(createPaderbornCity(course, () => 0, [], controller.signal)).rejects.toMatchObject({
        name: 'AbortError',
      })
  })
})

const asset = join(process.env.STROM_ASSETS ?? 'public', 'paderborn/stadt.bin')
describe.skipIf(!existsSync(asset))('Surveyed city along the ride', () => {
  it('stays within the budget on the whole lap', async () => {
    vi.stubGlobal('fetch', async () => new Response(new Uint8Array(readFileSync(asset))))
    const lap = circuits.haxterberg
    const { ground } = createField(lap)
    const city = await createPaderbornCity(lap, ground, [])
    let calls = 0,
      triangles = 0
    for (const p of lap.sections(20)) {
      city.update(p.x, p.z, 0)
      const shown = (city.root.children as Mesh[]).filter((mesh) => mesh.visible)
      calls = Math.max(calls, shown.length)
      triangles = Math.max(
        triangles,
        shown.reduce((n, mesh) => n + mesh.geometry.drawRange.count / 3, 0),
      )
    }
    console.info({ tiles: city.root.children.length, calls, triangles })
    expect(calls).toBeLessThan(90)
    expect(triangles).toBeLessThan(180_000)
    city.dispose()
  })
})

it('keeps blank plinths low on every slope without the package', async () => {
  vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }))
  const { ground } = createField(circuits.haxterberg)
  const city = await createPaderbornCity(circuits.haxterberg, ground, [])
  let tallest = 0
  city.root.traverse((node) => {
    if (!(node instanceof Mesh) || node.name !== 'Fassaden') return
    const xyz = node.geometry.getAttribute('position')
    // Six corners per panel. The first one is its foot.
    const lowest = new Map<string, number>()
    for (let i = 0; i < xyz.count; i++) {
      const key = xyz.getX(i).toFixed(2) + ',' + xyz.getZ(i).toFixed(2)
      lowest.set(
        key,
        Math.min(lowest.get(key) ?? Infinity, xyz.getY(i) - ground(xyz.getX(i), xyz.getZ(i))),
      )
    }
    for (const gap of lowest.values()) tallest = Math.max(tallest, gap)
  })
  console.info('Highest plinth', tallest.toFixed(2), 'm')
  expect(tallest).toBeGreaterThan(0.1)
  expect(tallest).toBeLessThan(1.6)
  city.dispose()
})
