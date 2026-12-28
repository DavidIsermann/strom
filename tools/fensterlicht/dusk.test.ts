import { readFile } from 'node:fs/promises'
import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshLambertMaterial,
  RedFormat,
  ShaderLib,
  type DataTexture,
  type Material,
  type Points,
  type WebGLRenderer,
} from 'three'
import { afterEach, expect, it, vi } from 'vitest'
import { createCity } from '../../src/city'
import buildings from '../../src/city/rhine.json'
import { createLandmarks } from '../../src/landmarks'
import { loadTwin } from '../../src/twin'
import { lightmap, type Front } from '../../src/twin/lightmap'
import { elevations } from '../../src/twin/elevations'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// Exercise the real material hook before and after the switch, as for the
// direct and HDR target programs. No GL context required in the unit suite.
function uniforms(material: Material) {
  const lib = material.type === 'MeshStandardMaterial' ? ShaderLib.standard : ShaderLib.lambert
  const shader = { ...lib, uniforms: {} } as Parameters<Material['onBeforeCompile']>[0]
  material.onBeforeCompile(shader, {} as WebGLRenderer)
  expect(shader.fragmentShader).toContain('uniform bool uDusk')
  return shader.uniforms
}

it('switches city and landmarks independently without changing clock, buffers or programs', () => {
  const city = createCity({
    route: [],
    eastBank: [],
    westBank: [],
    landmarks: [],
    exclude: (x, z) => x !== buildings[0][0] || z !== buildings[0][1],
  })
  const sites = createLandmarks()
  try {
    const clock = sites.root.getObjectByName('Lichtzeitpegel') as Points
    const dots = clock.geometry.attributes.color
    const first = dots.array.slice()
    const tower = sites.root.getObjectByName('Rheinturm') as Mesh
    const curtain = sites.root.getObjectByName('Stadttor · Atrium') as Mesh
    const base = (city.root.children[0] as Mesh).material as Material
    const material = tower.material as Material
    const start = [material.version, base.version]
    const main = uniforms(material).uDusk
    expect(main.value).toBe(false)
    city.setDusk(true)
    const blocks = uniforms(base).uDusk
    expect(blocks.value).toBe(true)
    expect(main.value).toBe(false)
    sites.setDusk(true)
    city.setDusk(false)
    expect(uniforms(curtain.material as Material).uDusk).toBe(main)
    expect(main.value).toBe(true)
    expect(blocks.value).toBe(false)
    const geometry = tower.geometry
    sites.update(tower.position.x, tower.position.z, 0.5)
    expect(dots.array).toEqual(first)
    sites.update(tower.position.x, tower.position.z, 1)
    expect(dots.array).not.toEqual(first)
    const next = dots.array.slice()
    sites.setDusk(false)
    expect(main.value).toBe(false)
    expect(dots.array).toEqual(next)
    expect(tower.geometry).toBe(geometry)
    expect([material.version, base.version]).toEqual(start)
    const free = vi.spyOn(uniforms(base).cityShadows.value as DataTexture, 'dispose')
    city.dispose()
    city.dispose()
    expect(free).toHaveBeenCalledOnce()
  } finally {
    city.dispose()
    sites.dispose()
  }
})

it('rejects mismatched and over-budget faces, lights only the measured opening and releases an unused map', () => {
  const p = [0, 6, 0],
    q = [10, 6, 0],
    r = [10, 16, 0],
    s = [0, 16, 0]
  const g = new BufferGeometry()
  // Include a reversed triangle and a roof sharing the eave.
  g.setAttribute(
    'position',
    new Float32BufferAttribute(
      [...p, ...q, ...r, ...p, ...r, ...s, ...r, ...q, ...p, ...s, ...r, 5, 21, -4],
      3,
    ),
  )
  g.computeVertexNormals()
  const mesh = new Mesh(g, new MeshLambertMaterial())
  const front: Front = {
    edge: [0, 0, 10, 0],
    relief: false,
    openings: [{ x: 3, y: 9, width: 2, height: 3, level: 0.72 }],
  }
  expect(lightmap([mesh], [{ ...front, edge: [0, 0, 11, 0] }], 1e6)).toBeUndefined()
  expect(lightmap([mesh], [front], 1)).toBeUndefined()
  expect(g.getAttribute('lightUV')).toBeUndefined()
  const map = lightmap([mesh], [front], 1e6)!
  const uv = g.getAttribute('lightUV')
  const { width, height, data } = map.image
  const sample = (x: number, y: number) => {
    const u = uv.getX(0) + ((uv.getX(1) - uv.getX(0)) * x) / 10
    const v = uv.getY(0) + ((uv.getY(2) - uv.getY(0)) * (y - 6)) / 10
    return data![Math.floor(v * height) * width + Math.floor(u * 2 * width)]
  }
  expect(sample(3, 11)).toBeGreaterThan(sample(3, 9.5))
  expect(sample(3, 9.5)).toBeGreaterThan(0)
  expect(sample(7, 11)).toBe(0)
  expect(sample(3, 14)).toBe(0)
  expect(uv.array.slice(12).every((n) => n === 0)).toBe(true)
  expect(map.format).toBe(RedFormat)
  expect(map.generateMipmaps).toBe(true)
  map.dispose()
  expect(map.image.data).toBeNull()
  g.dispose()
  mesh.material.dispose()
})

// Synthetic Burgplatz front with deliberately unrelated photo UVs.
function academy() {
  const bytes = new ArrayBuffer(24 + 96 + 1)
  new Uint32Array(bytes, 0, 5).set([0x314e5754, 1, 1, 1, 6])
  const p = [78.4, 7.63, 374.86],
    q = [69.23, 7.63, 409.63],
    r = [69.23, 28.49, 409.63],
    s = [78.4, 28.49, 374.86]
  new Float32Array(bytes, 24, 18).set([...p, ...q, ...r, ...p, ...r, ...s])
  return bytes
}

async function fixture(bytes: ArrayBuffer) {
  vi.stubGlobal('fetch', async () => new Response(bytes))
  vi.stubGlobal('createImageBitmap', async () => ({ width: 4096, height: 4096, close() {} }))
  const twin = await loadTwin()
  const meshes = twin.root.children as Mesh<BufferGeometry, MeshLambertMaterial>[]
  const photo = uniforms(meshes[0].material)
  const map = photo.uWindows.value as DataTexture
  return { twin, meshes, photo, map }
}

it('keeps the same lit academy rooms across the 340–400 m handover, including after upload', async () => {
  const { twin, meshes, photo, map } = await fixture(academy())
  const [base, detail] = meshes
  const far = base.geometry.attributes.lightUV
  const { uv, surface } = detail.geometry.attributes
  expect(photo.uDusk.value).toBe(false)
  expect(far.getX(0)).toBeGreaterThan(0.5)
  const { data, width, height } = map.image
  let lit = 0,
    dark = 0
  for (let i = 0; i < surface.count; i++) {
    if (surface.getZ(i) < 5 || surface.getX(i) !== 0 || surface.getY(i) !== 0) continue
    const p = detail.geometry.attributes.position
    const x = (p.getZ(i) + p.getZ(i + 2)) / 2
    const y = (p.getY(i) + p.getY(i + 2)) / 2
    const u = far.getX(0) + ((far.getX(1) - far.getX(0)) * (x - 374.86)) / (409.63 - 374.86)
    const v = far.getY(0) + ((far.getY(2) - far.getY(0)) * (y - 7.63)) / (28.49 - 7.63)
    const on = data![Math.floor(v * height) * width + Math.floor((u * 2 - 1) * width)] > 0
    expect(on).toBe(uv.getX(i) > 0)
    if (on) lit++
    else dark++
  }
  expect(lit).toBeGreaterThan(6)
  expect(dark).toBeGreaterThan(lit)
  expect(lit + dark).toBe(50)
  const free = vi.spyOn(map, 'dispose')
  const version = map.version
  map.onUpdate!(map)
  expect(map.image.data).toBeNull()
  twin.setDusk(true)
  twin.update(-410, 380)
  expect(base.visible && !detail.visible).toBe(true)
  expect(uniforms(detail.material).uDusk).toBe(photo.uDusk)
  expect(photo.uDusk.value).toBe(true)
  twin.setDusk(false)
  expect(photo.uDusk.value).toBe(false)
  expect(map.version).toBe(version)
  twin.dispose()
  twin.dispose()
  expect(free).toHaveBeenCalledOnce()
})

const local = process.env.STROM_TWIN_TEST
it.runIf(local)('keeps the full TWN1 including mip chains below 100 MB with no extra mesh', async () => {
  const { twin, meshes, map } = await fixture(Uint8Array.from(await readFile(local!)).buffer)
  try {
    let bytes = (4 * (4 ** 13 - 1)) / 3
    let maskBytes = 0
    for (
      let w = map.image.width, h = map.image.height;
      ;
      w = Math.max(1, w >> 1), h = Math.max(1, h >> 1)
    ) {
      maskBytes += w * h
      if (w === 1 && h === 1) break
    }
    const measured = new Set(elevations())
    let measuredLights = 0
    const measuredWalls = measured.size
    let lit = 0,
      total = 0
    for (const { geometry } of meshes) {
      for (const attr of Object.values(geometry.attributes)) bytes += attr.array.byteLength
      bytes += geometry.index?.array.byteLength ?? 0
      const { lightUV, uv, surface } = geometry.attributes
      if (!surface) {
        expect(lightUV.array.some((n) => n !== 0)).toBe(true)
        // Find the left edge in world space, independently of photo UVs,
        // and verify each surveyed window centre in the uploaded layout.
        const { position: p, normal } = geometry.attributes
        const { data, width, height } = map.image
        for (let i = 0; i < p.count; i++) {
          const u = lightUV.getX(i)
          if (!u || u >= 0.5) continue
          // Two nearly collinear walls can meet here. Ignore right edges.
          const tri = i - (i % 3)
          if (u > Math.min(lightUV.getX(tri), lightUV.getX(tri + 1), lightUV.getX(tri + 2))) continue
          for (const front of measured) {
            const [x, z, bx, bz] = front.edge
            if (Math.abs(x - p.getX(i)) > 0.02 || Math.abs(z - p.getZ(i)) > 0.02) continue
            const dot = normal.getZ(i) * (bx - x) - normal.getX(i) * (bz - z)
            if (dot < 0.999 * Math.hypot(bx - x, bz - z)) continue
            expect(front.openings.length).toBeGreaterThan(0)
            for (const pane of front.openings) {
              const s = Math.floor(u * 2 * width + pane.x * 5)
              const t = Math.floor(lightUV.getY(i) * height + (pane.y + pane.height / 2 - p.getY(i)) * 5)
              expect(data![t * width + s], String(front.edge)).toBeGreaterThan(0)
              measuredLights++
            }
            measured.delete(front)
          }
        }
        continue
      }
      for (let i = 0; i < surface.count; i++) {
        if (surface.getZ(i) < 5 || surface.getX(i) !== 0 || surface.getY(i) !== 0) continue
        total++
        if (uv.getX(i) > 0) lit++
      }
    }
    expect(meshes).toHaveLength(10)
    expect(lit / total).toBeGreaterThan(0.2)
    expect(lit / total).toBeLessThan(0.5)
    expect(bytes + maskBytes).toBeLessThan(100_000_000)
    expect([...measured].map((w) => w.edge)).toEqual([])
    console.info({
      total,
      lit,
      measuredWalls,
      measuredLights,
      height: map.image.height,
      maskBytes,
      twinBytes: bytes + maskBytes,
    })
  } finally {
    twin.dispose()
  }
})
