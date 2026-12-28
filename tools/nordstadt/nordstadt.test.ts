import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { Group, type Mesh, type Texture, type MeshLambertMaterial } from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createNorthCity } from '../../src/nordstadt'
import { clearance, type Options, type Exclusion } from '../../src/nordstadt/clearance'
import { facadeMaterial } from '../../src/nordstadt/material'
import { bands, levelAt, riseLevels } from '../../src/nordstadt/rise'
import { readTiles } from '../../src/nordstadt/tiles'
import * as geography from '../../src/long-course'
import { circuits } from '../../src/world/course'

const point = (x: number, z: number) => ({ x, z, y: 8 })
const empty: Options = { route: [], eastBank: [], westBank: [], bridges: [], basins: [] }

function clear(options: Partial<Options>, exclusions: Exclusion[] = []) {
  const check = clearance({ ...empty, ...options }, exclusions)
  const xyz = new Float32Array([-5, 0, -5, -5, 0, 5, 5, 0, 5, 5, 0, -5, -1, 2, -6.5, 1, 2, -6.5])
  return check(xyz, new Uint32Array([0, 1, 2, 0, 2, 3, 0, 4, 5]), 0, 6, 0, 9, 0, 0)
}

it('only shares city shader programs if the level array has the same size', () => {
  const tile = { masks: new Uint8Array(36), sunlight: new Uint8Array(1), size: 1, lightSize: 1 }
  const key = (n: number) => {
    const { material, dispose } = facadeMaterial(tile, riseLevels(n))
    const result = material.customProgramCacheKey()
    dispose()
    return result
  }
  expect(riseLevels(0)).toHaveLength(4)
  expect(key(2)).toEqual(key(4))
  expect(key(4)).not.toEqual(key(5))
})

describe('North city clearance', () => {
  it('reserves the closing segment, near passes and the projected balcony', () => {
    expect(clear({ route: [point(-50, 0), point(0, 50), point(50, 0)] })).toBe(false)
    expect(clear({ route: [point(-60, 8), point(50, 8)] })).toBe(false)
    expect(clear({ route: [point(-60, -9), point(50, -9)] })).toBe(false)
    expect(clear({ route: [point(-60, -10), point(50, -10)] })).toBe(true)
  })
  it('reserves plot centres and preserves the adjacent house when a circle touches its wall', () => {
    expect(clear({}, [{ x: 0, z: 0, radius: 0 }])).toBe(false)
    expect(clear({}, [{ x: -3, z: 4, radius: 5 }])).toBe(false)
    expect(clear({}, [{ x: 8, z: 9, radius: 8 }])).toBe(true)
    expect(clear({ route: [point(0, 0)] })).toBe(false)
  })
  it('keeps the river, closed harbour polygon and elevated bridge axes clear', () => {
    const eastBank = [point(12, -20), point(12, 20)]
    const westBank = [point(-12, -20), point(-12, 20)]
    expect(clear({ eastBank, westBank })).toBe(false)
    expect(clear({ eastBank, westBank: westBank.slice().reverse() })).toBe(false)
    expect(clear({ basins: [[...eastBank, ...westBank.slice().reverse()]] })).toBe(false)
    expect(clear({ bridges: [{ name: 'Flughafenbrücke', points: eastBank }] })).toBe(false)
    expect(clear({ bridges: [{ name: 'Drehbrücke', points: eastBank }] })).toBe(true)
  })
})

// A tile of four small roofs. Part zero has an extra detail triangle.
function sample() {
  const cells = 4,
    n = 12,
    indices = 15
  const prefix = 16 + 36 * 4 + 4
  const buffer = new ArrayBuffer(prefix + 20 + 20 * cells + 24 * n + 4 * indices)
  new Uint32Array(buffer, 0, 4).set([0x3154434e, 1, 1, 2])
  new Int32Array(buffer, prefix, 5).set([0, 0, cells, n, indices])
  const base = prefix + 20 + 20 * cells
  for (let i = 0; i < cells; i++) {
    const at = prefix + 20 + 20 * i,
      x = i * 20
    new Int16Array(buffer, at, 2).set([x, 0])
    new Uint32Array(buffer, at + 4, 4).set([3, 3, i === 0 ? 3 : 0, [0, 0, 1, 2][i]])
    new Int16Array(buffer, base + i * 18, 9).set([
      50 * x,
      200,
      0,
      50 * x,
      200,
      100,
      50 * x + 100,
      200,
      100,
    ])
    new Uint8Array(buffer, base + 17 * n + 9 * i, 9).fill(i + 1)
  }
  new Uint32Array(buffer, base + 24 * n, indices).set([0, 1, 2, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  return buffer
}

afterEach(() => vi.unstubAllGlobals())

describe('NCT1 loader', () => {
  it('uses the ground callback once per accepted part and compacts matching attributes', () => {
    const ground = vi.fn((x: number) => x * 0.1)
    const { tiles } = readTiles(sample(), ground, clearance(empty, [{ x: 20, z: 0, radius: 2 }]))
    expect(ground).toHaveBeenCalledTimes(3)
    const [{ geometry, counts }] = tiles
    expect(counts).toEqual([3, 6, 9, 12])
    expect(geometry.getAttribute('position').count).toBe(9)
    expect(geometry.getAttribute('position').getY(3)).toBe(8)
    expect(geometry.getAttribute('color').array[9]).toBe(3)
    expect(geometry.boundingBox?.max.x).toBe(62)
    expect([...geometry.index!.array]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 1, 2])
    geometry.dispose()
  })
  it('rejects broken caches, wrong vertex offsets and HTML responses', async () => {
    const decode = (b: ArrayBuffer) => readTiles(b, () => 0, clearance(empty, []))
    expect(() => decode(sample().slice(0, -1))).toThrow('NCT1')
    expect(() => decode(new ArrayBuffer(16))).toThrow('NCT1')
    const invalid = sample()
    new DataView(invalid).setUint32(invalid.byteLength - 4, 2, true)
    expect(() => decode(invalid)).toThrow('NCT1')
    vi.stubGlobal('fetch', async () => new Response('missing', { status: 404 }))
    await expect(createNorthCity(empty, () => 0, [])).rejects.toThrow('404')
    vi.stubGlobal('fetch', async () => new Response('<html></html>'))
    await expect(createNorthCity(empty, () => 0, [])).rejects.toThrow()
  })
  it('loads one local bundle, uses four draw ranges and releases all GPU resources once', async () => {
    const fetch = vi.fn(async () => new Response(new Uint8Array(gzipSync(new Uint8Array(sample())))))
    vi.stubGlobal('fetch', fetch)
    const city = await createNorthCity(empty, () => 6, [])
    expect(fetch).toHaveBeenCalledWith('/nordstadt/stadt.bin', { mode: 'same-origin' })
    expect(fetch).toHaveBeenCalledTimes(1)
    new Group().add(city.root)
    const mesh = city.root.children[0] as Mesh
    const material = mesh.material as MeshLambertMaterial
    const shader = {
      uniforms: {} as Record<string, { value: Texture }>,
      vertexShader: '',
      fragmentShader: '',
    }
    material.onBeforeCompile(shader as never, {} as never)
    const disposed = [
      mesh.geometry,
      material,
      shader.uniforms.facadeMasks.value,
      shader.uniforms.sunAtlas.value,
    ].map((value) => vi.spyOn(value, 'dispose'))
    for (const [z, count] of [
      [0, 15],
      [300, 12],
      [600, 9],
      [1100, 6],
      [1550, 0],
    ]) {
      city.update(0, z, 123)
      expect(mesh.visible).toBe(count > 0)
      expect(mesh.castShadow).toBe(z === 0)
      expect(mesh.geometry.drawRange.count).toBe(count)
    }
    city.dispose()
    city.dispose()
    expect(city.root.parent).toBeNull()
    expect(city.root.children).toHaveLength(0)
    for (const fn of disposed) expect(fn).toHaveBeenCalledTimes(1)
  })
})

describe('Rising levels', () => {
  it('completes every level at its original distance and starts each one from zero', () => {
    bands.forEach(([near, far], i) => {
      expect(levelAt(near ** 2)).toBe(i + 1)
      expect(levelAt(far ** 2)).toBe(i)
      if (i) expect(far).toBeLessThan(bands[i - 1][0])
    })
    let previous = levelAt(1600 ** 2)
    for (let d = 1600; d >= 0; d -= 0.25) {
      const level = levelAt(d * d)
      expect(level).toBeGreaterThanOrEqual(previous)
      // A frame at 54 km/h and 60 Hz covers 25 cm.
      expect(level - previous).toBeLessThan(0.01)
      previous = level
    }
    expect(previous).toBe(4)
  })

  it('sinks whole parts below their terrain, one drop per part, and tags the relief', async () => {
    vi.stubGlobal('fetch', async () => new Response(new Uint8Array(gzipSync(new Uint8Array(sample())))))
    const city = await createNorthCity(empty, () => 6, [])
    const { geometry } = city.root.children[0] as Mesh
    // Roofs 4 m above the ground plus 1.5 m of margin, in decimetres.
    expect([...geometry.getAttribute('northRise').array]).toEqual(
      [3, 0, 1, 2].flatMap((level) => [level, 55, level, 55, level, 55]),
    )
    city.dispose()
  })
})

const asset = join(process.env.STROM_ASSETS ?? 'public', 'nordstadt/stadt.bin')

describe.skipIf(!existsSync(asset))('Surveyed city along the ride', () => {
  it('never shows a new row of houses at once between Wittlaer and Kaiserswerth', async () => {
    vi.stubGlobal('fetch', async () => new Response(new Uint8Array(readFileSync(asset))))
    const city = await createNorthCity(geography, () => 6, [])
    const meshes = city.root.children as Mesh[]
    const shader = {
      uniforms: {} as Record<string, { value: Float32Array }>,
      vertexShader: '',
      fragmentShader: '',
    }
    ;(meshes[0].material as MeshLambertMaterial).onBeforeCompile(shader as never, {} as never)
    const levels = shader.uniforms.riseLevels.value
    // The height by which each vertex is still sunk, as in the vertex shader.
    const hidden = (tile: number, level: number) => Math.min(1, Math.max(0, 1 - levels[tile] + level))
    let counts: number[] = []
    let arrivals = 0
    for (let s = 25000; s < 29000; s += 0.25) {
      const p = circuits.long.at(s, 3.8)
      city.update(p.x, p.z, 0)
      const next = meshes.map((mesh) => (mesh.visible ? mesh.geometry.drawRange.count : 0))
      for (const [i, count] of counts.entries()) {
        const { index, attributes } = meshes[i].geometry
        for (let j = count; j < next[i]; j += 3) {
          const v = index!.getX(j)
          const share = hidden(i, attributes.northRise.getX(v) - 4 * i)
          const above = attributes.position.getY(v) - 6 - 0.1 * attributes.northRise.getY(v) * share
          if (share < 0.99 || above > 0)
            throw new Error(`Tile ${i} pops in at ${s} m, ${above.toFixed(2)} m above the ground`)
          arrivals++
        }
      }
      counts = next
    }
    expect(arrivals).toBeGreaterThan(10000)
    city.dispose()
  })
})
