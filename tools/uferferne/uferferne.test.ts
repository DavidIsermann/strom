import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import {
  Group,
  type InstancedBufferGeometry,
  type InterleavedBufferAttribute,
  type Mesh,
  type ShaderMaterial,
  type DataTexture,
} from 'three'
import { expect, it } from 'vitest'
import { columns, decodeStrip, groundSampler, rows, strips } from '../../src/fernrelief/field'
import { clearance } from '../../src/nordgruen/plan'
import { createUferferne } from '../../src/uferferne'
import survey from '../../src/uferferne/banks.csv?raw'
import { horizon, near, outer as approach, overlap, range } from '../../src/uferferne/material'
import { circuits } from '../../src/world/course'
import { relief } from '../../src/world/fallback/relief'
import { Path } from '../../src/world/path'
import { photoCamera } from '../../src/world/photoCamera'
import { rideCamera } from '../../src/world/rideCamera'

const course = circuits.long
const assets = process.env.STROM_ASSETS
const dry = () => 6

function stage(ground: (x: number, z: number) => number = dry) {
  const part = createUferferne(course, ground)
  const mesh = part.root as Mesh<InstancedBufferGeometry, ShaderMaterial>
  const sites = mesh.geometry.getAttribute('site') as InterleavedBufferAttribute
  const shape = mesh.geometry.getAttribute('shape') as InterleavedBufferAttribute
  function move(s: number) {
    const p = course.at(s)
    part.update(p.x, p.z, s / 7)
  }
  return { ...part, mesh, sites, shape, move }
}

it('keeps the whole rotating footprint clear of the river, course, arena and bridge approaches', () => {
  const g = course.geography
  const dryLand = clearance(g, [])
  const shores = [
    new Path([...g.eastBank, ...g.westBank.slice().reverse()]),
    ...g.basins.map((r) => new Path(r)),
  ]
  const views: Path[] = g.bridges.map((b) => new Path(b.points, false))
  for (const [from, to, x, z] of [
    [1350, 1960, -2525, -3444],
    [33100, 33700, -2568, -3519],
    [4050, 4540, -4431, -5296],
    [30600, 31264, -4431, -5296],
    [16500, 17900, -7664, -13398],
    [24480, 24570, -2204, -10136],
  ]) {
    for (let s = from; s <= to; s += 12)
      views.push(new Path([course.position(s), { x, z, y: 0 }], false))
  }
  let corridor = Infinity,
    shore = Infinity,
    sight = Infinity,
    outer = Infinity
  const unique = new Set<number>()
  for (const line of survey.trim().split('\n')) {
    const [east, south, row] = line.split(',')
    for (const entry of row.split(' ')) {
      const p = {
        x: Number(east) + parseInt(entry.slice(0, 2), 16),
        z: Number(south) + parseInt(entry.slice(2, 4), 16),
      }
      const h = parseInt(entry.slice(4, 6), 16),
        w = parseInt(entry.slice(6, 8), 16),
        flags = parseInt(entry[8], 16)
      const key = p.x * 65536 + p.z
      if (
        !/^[a-f0-9]{9}$/.test(entry) ||
        h < 7 ||
        h > 29 ||
        w < 8 ||
        w > 53 ||
        unique.has(key) ||
        !dryLand(p)
      )
        throw Error(line)
      unique.add(key)
      // The base quad is placed by the vertex shader. Check its full
      // rotational envelope against actual polyline segments on both legs.
      const distance = course.project(p).separation - w / 2
      corridor = Math.min(corridor, distance)
      if (!(flags & 4)) outer = Math.min(outer, distance)
      for (const path of shores) shore = Math.min(shore, path.project(p).separation - w / 2)
      for (const path of views) sight = Math.min(sight, path.project(p).separation - w / 2)
    }
  }
  let excursion = 0
  for (const p of course.sections(6)) {
    const eyes = (['chase', 'side', 'cockpit', 'wide'] as const).map(
      (view) => rideCamera(course, p.distance, view).eye,
    )
    for (let a = 0; a < 16; a++) {
      eyes.push(
        photoCamera(course, p.distance, p, { yaw: (a * Math.PI) / 8, lift: 0.41, zoom: 1 }, 16 / 9).eye,
      )
    }
    for (const eye of eyes) excursion = Math.max(excursion, Math.hypot(eye.x - p.x, eye.z - p.z))
  }
  console.info({ groups: unique.size, corridor, outer, shore, sight, excursion })
  expect(unique.size).toBe(12800)
  expect(excursion).toBeLessThan(9)
  expect(corridor - excursion).toBeGreaterThan(75)
  expect(outer).toBeGreaterThan(430)
  // Outer groups have no guaranteed replacement. Even the inside of a bend with
  // a camera offset must see them fully grown until the far atmospheric fade.
  expect(outer - excursion).toBeGreaterThan(approach.complete + approach.stagger[1])
  expect(shore).toBeGreaterThan(1.9)
  expect(sight).toBeGreaterThan(2)
}, 60000)

it('covers the long sight lines behind 759 and keeps visible groups across jumps and lap wrap', () => {
  const part = stage()
  const { mesh, sites, shape } = part
  const visible = (s: number) => {
    const { eye, target } = rideCamera(course, s, 'chase')
    const heading = Math.atan2(target.z - eye.z, target.x - eye.x)
    const result = new Set<number>()
    const layers = new Set<number>()
    const angles = new Set<number>()
    // At Kaiserswerth and on the Wittlaer dike the bank in these
    // directions extends beyond the regular terrain mesh.
    const far = s === 28200 ? [1, 9] : s === 25820 ? [19, 24] : undefined
    for (let i = 0; i < mesh.geometry.instanceCount; i++) {
      const x = sites.getX(i),
        z = sites.getZ(i),
        style = shape.getZ(i)
      const d = Math.hypot(x - eye.x, z - eye.z)
      if (d < (style & 4 ? overlap : near) || d > (style & 8 ? horizon : range)) continue
      result.add(x * 65536 + z)
      const a = ((Math.atan2(z - eye.z, x - eye.x) - heading) * 180) / Math.PI
      if (s === 24520 && a >= 28 && a < 39 && d > 1450 && d < 2700) {
        angles.add(Math.floor(a))
        layers.add(Math.floor(d / 400))
      }
      if (far && a >= far[0] && a < far[1] && d > 3050 && d < 4020) angles.add(Math.floor(a))
    }
    if (s === 24520) {
      expect(angles.size).toBeGreaterThanOrEqual(10)
      expect(layers.size).toBeGreaterThanOrEqual(3)
    }
    if (far) expect(angles.size).toBe(far[1] - far[0])
    return result
  }
  for (const s of [24520, 25820, 28200, 9420, 1872, 0]) {
    part.move(s - 46)
    const version = sites.data.version
    const before = visible(s)
    part.move(s)
    expect(sites.data.version).toBe(version)
    part.update(50000, 50000, 0)
    expect(mesh.visible).toBe(false)
    part.move(s)
    const after = visible(s)
    expect(before.size).toBeGreaterThan(800)
    expect(after.size).toBe(before.size)
    expect([...before].every((k) => after.has(k))).toBe(true)
  }
  part.dispose()
})

it('rejects invalid and flooded ground and releases the atlas even before first upload', () => {
  const part = stage((x) => (x > -3000 ? NaN : x > -5000 ? 0.4 : -1))
  part.move(24520)
  const { mesh } = part
  expect(mesh.visible).toBe(false)
  expect(mesh.geometry.instanceCount).toBe(0)
  const atlas = mesh.material.uniforms.atlas.value as DataTexture
  const owner = new Group()
  owner.add(mesh)
  let disposed = 0
  for (const resource of [mesh.geometry, mesh.material, atlas])
    resource.addEventListener('dispose', () => disposed++)
  part.dispose()
  part.dispose()
  expect(owner.children).toHaveLength(0)
  expect(disposed).toBe(3)
  expect(atlas.image.data).toBeNull()
})

function budget(mode: string, ground: (x: number, z: number) => number) {
  const start = performance.now()
  const part = stage(ground)
  const setup = performance.now() - start
  const { mesh, sites } = part
  const tris = []
  expect(mesh.children).toHaveLength(0)
  expect(mesh.castShadow || mesh.receiveShadow || mesh.material.transparent).toBe(false)
  expect(mesh.material.fog && mesh.material.lights && mesh.material.alphaToCoverage).toBe(true)
  const geo = mesh.geometry
  const gpu =
    sites.data.array.byteLength +
    geo.index!.array.byteLength +
    geo.attributes.position.array.byteLength +
    Math.ceil((mesh.material.uniforms.atlas.value.image.data.byteLength * 4) / 3)
  for (const p of course.points) {
    part.update(p.x, p.z, 0)
    tris.push((geo.instanceCount * geo.index!.count) / 3)
  }
  tris.sort((a, b) => a - b)
  const peak = tris[tris.length - 1]
  console.info({
    mode,
    groups: sites.count,
    gpu,
    median: tris[Math.floor(tris.length / 2)],
    peak,
    setup,
  })
  expect(gpu).toBeLessThan(1600000)
  expect(sites.count).toBeGreaterThan(12600)
  expect(peak).toBeLessThan(16000)
  part.dispose()
}

it('fits one draw on the base terrain without the city or NRW assets', () => {
  budget('base', relief(course).ground)
}, 30000)

it.skipIf(!assets)(
  'fits the same budget on the actual DGM1 surface',
  () => {
    const tiles = Array.from({ length: strips }, (_, i) =>
      decodeStrip(gunzipSync(readFileSync(join(assets!, 'fernrelief', i + '.bin'))), i),
    ).flat()
    budget('dgm1', groundSampler({ tiles, width: columns, depth: rows }))
  },
  30000,
)
