import { gzipSync } from 'node:zlib'
import { Group, type Mesh, type MeshLambertMaterial, type Texture, type Uniform } from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createHavelstadt } from '../../src/havelstadt'
import { clearance } from '../../src/havelstadt/clearance'
import { Circuit } from '../../src/world/course'
import { Path } from '../../src/world/path'

const at = (x: number, z: number) => ({ x, y: 0, z })
const line = new Path([at(-100, 0), at(100, 0), at(100, 100)])
const path = new Circuit('city', 'Probe', [at(-100, 100), at(100, 100)], [{ name: 'Start', index: 0 }])

function hit(check: ReturnType<typeof clearance>, ...pairs: number[]) {
  const xyz = new Float32Array(pairs.length * 1.5)
  for (let i = 0; i < pairs.length; i += 2) {
    xyz[1.5 * i] = pairs[i]
    xyz[1.5 * i + 2] = pairs[i + 1]
  }
  return !check(xyz, new Uint32Array([0, 1, 2]), 0, 3, 0, 3)
}

describe('Gebäudefreihaltung', () => {
  it('berücksichtigt die breite Chaussee samt Übergang und den Rundenschluss', () => {
    const normal = clearance(line, [], [])
    const wide = clearance(line, [{ kind: 'chaussee', from: 80, to: 130 }], [])
    expect(hit(normal, -6, -5, 4, -5, 0, -10)).toBe(false)
    expect(hit(wide, -6, -5, 4, -5, 0, -10)).toBe(true)
    expect(hit(normal, -3, 50, 5, 50, 3, 70)).toBe(true)
    expect(hit(normal, -2, 3.8, 2, 3.8, 1, 8)).toBe(true)
  })
  it('erkennt den Streifen zwischen den Stützpunkten auch für vertikale Wanddreiecke', () => {
    const course = new Path([at(-10, 0), at(10, 0)])
    const check = clearance(course, [], [])
    expect(hit(check, 0.99, -3.79, 1, -3.79, 1, -3.79)).toBe(true)
    expect(hit(check, 0.99, -4.01, 1, -4.01, 1, -4.01)).toBe(false)
  })
  it('testet das tatsächliche Dach samt Balkon statt nur den Mittelpunkt eines Grundstücks', () => {
    const sites = [{ x: 0, z: 0, radius: 2 }]
    const check = clearance({ points: [], distances: [] }, [], sites)
    expect(hit(check, -50, 20, 50, 20, 15, -18)).toBe(true)
    expect(hit(check, -50, 2, 50, 2, 50, 25)).toBe(true)
    expect(hit(check, -50, 2.1, 50, 2.1, 50, 25)).toBe(false)
    expect(hit(check, 1, 1, 10, 3, 3, 10)).toBe(true)
  })
})

// NCT1 fixture with an absolute 27 m eave, one flagged plinth and one relief triangle.
function sample() {
  const start = 16 + 36 * 4 + 4
  const pos = start + 40
  const buffer = new ArrayBuffer(pos + 24 * 4 + 6 * 4)
  new Uint32Array(buffer, 0, 4).set([0x3154434e, 1, 1, 2])
  new Int32Array(buffer, start, 5).set([0, 0, 1, 4, 6])
  new Uint32Array(buffer, start + 20, 5).set([0, 4, 3, 3, 0])
  new Int16Array(buffer, pos, 12).set([0, 1350, 0, 0, 1350, 100, 100, 1350, 0, 0, 450, -50])
  new Uint8Array(buffer, pos + 20 * 4 + 3 * 4, 4).set([136, 1, 4, 4])
  new Uint32Array(buffer, pos + 24 * 4, 6).set([0, 1, 2, 0, 2, 3])
  return new Uint8Array(gzipSync(new Uint8Array(buffer)))
}

afterEach(() => vi.unstubAllGlobals())

describe('Havelstadt', () => {
  it('hält die absolute Traufhöhe, verlängert nur den Sockel und schaltet das Licht ohne Materialwechsel', async () => {
    const fetch = vi.fn(async () => new Response(sample()))
    vi.stubGlobal('fetch', fetch)
    const controller = new AbortController()
    const stage = await createHavelstadt(path, [], () => 4, [], controller.signal)
    expect(fetch).toHaveBeenCalledWith('/havelstadt/stadt.bin', {
      mode: 'same-origin',
      signal: controller.signal,
    })
    const parent = new Group().add(stage.root)
    const mesh = stage.root.children[0] as Mesh
    const xyz = mesh.geometry.getAttribute('position')
    expect(xyz.getY(0)).toBe(27)
    expect(xyz.getY(3)).toBe(3.5)
    const material = mesh.material as MeshLambertMaterial
    const shader = {
      uniforms: {} as {
        havelDusk: Uniform<boolean>
        sunAtlas: Uniform<Texture>
        facadeAtlas: Uniform<Texture>
      },
      vertexShader: '',
      fragmentShader: '',
    }
    material.onBeforeCompile(shader as never, {} as never)
    const { havelDusk, sunAtlas, facadeAtlas } = shader.uniforms
    expect(havelDusk.value).toBe(false)
    stage.setDusk?.(true)
    expect(havelDusk.value).toBe(true)
    const disposed = [mesh.geometry, material, sunAtlas.value, facadeAtlas.value].map((item) =>
      vi.spyOn(item, 'dispose'),
    )
    for (const [z, count] of [
      [0, 6],
      [150, 3],
      [1200, 0],
    ]) {
      stage.update(0, z, 0)
      expect(mesh.geometry.drawRange.count).toBe(count)
      expect(mesh.visible).toBe(count > 0)
      expect(mesh.castShadow).toBe(z === 0)
    }
    stage.dispose()
    stage.dispose()
    for (const spy of disposed) expect(spy).toHaveBeenCalledTimes(1)
    expect(parent.children).toHaveLength(0)
    expect(stage.root.children).toHaveLength(0)
  })
  it('entfernt ein vorbehaltenes Gebäude vor dem Aufruf der Bodenfunktion', async () => {
    vi.stubGlobal('fetch', async () => new Response(sample()))
    const ground = vi.fn(() => 0)
    const stage = await createHavelstadt(path, [], ground, [{ x: 0, z: -0.9, radius: 0.1 }])
    expect(stage.root.children).toHaveLength(0)
    expect(ground).not.toHaveBeenCalled()
    stage.dispose()
  })
  it.each([404, 200])(
    'liefert lokale Silhouetten bei fehlendem oder ungültigem Paket (%i)',
    async (status) => {
      vi.stubGlobal('fetch', async () => new Response('<html>', { status }))
      const stage = await createHavelstadt(path, [], () => 10, [])
      expect(stage.root.children.length).toBeGreaterThan(10)
      stage.update(870, -180, 0)
      expect(stage.root.children.some((m) => m.visible)).toBe(true)
      stage.dispose()
    },
  )
  it('respektiert Abbruch vor und während des Ladevorgangs auch bei fehlendem Paket', async () => {
    const controller = new AbortController()
    const fetch = vi.fn(async () => {
      controller.abort()
      throw new Error('Offline')
    })
    vi.stubGlobal('fetch', fetch)
    for (let i = 0; i < 2; i++) {
      await expect(createHavelstadt(path, [], () => 0, [], controller.signal)).rejects.toMatchObject({
        name: 'AbortError',
      })
    }
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
