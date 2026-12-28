import { readFile } from 'node:fs/promises'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Texture, TextureLoader, type Mesh } from 'three'
import { afterEach, expect, it, vi } from 'vitest'
import { growTrees } from '../grunewald'
import { plan } from '../grunewald/plan'
import { createHavelBridges } from '../havelbruecken'
import { sections, underpasses } from '../havel-course'
import { createHavelstadt } from '../havelstadt'
import { createHavelTerrain } from '../havel-terrain'
import { createHavelweg } from '../havelweg'
import { createHavelLights } from '../havelweg/lights'
import { lens, occluders, open, silhouette, views } from '../havelwind/sight'
import { circuits } from '../world/course'
import type { Terrain } from '../world/ground'
import { havelSites } from '../world/havelSites'
import banks from './banks.json'
import {
  cars,
  createFischereiamt,
  fence,
  horizon,
  inside,
  masts,
  railing,
  roof,
  yard,
} from './fischereiamt'
import { probes } from '../../tools/schilf/relief'
import { stride } from './growth'
import { exclusions, locate, place } from './site'
import { createSchilf } from './index'

vi.mock('../grunewald/brushes', async (load) => ({ ...(await load<object>()), brush: () => ({}) }))
vi.mock('../grunewald/atlas', async (load) => ({
  ...(await load<object>()),
  atlas: async () => new Texture(),
}))
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const course = circuits.havel
// Rough shape of the plot: lake, terrace of the yard, embankment of the road.
const slope = (x: number, z: number) => {
  const { u, v } = locate(x, z)
  if (u < 0) return -1
  return Math.min(3.3, 1.7 + 0.06 * Math.max(0, v) + 0.1 * Math.max(0, u - 32))
}
const build = (ground = slope) => createFischereiamt(ground, { value: false })

it('matches the surveyed outline, ridge and eaves in one small batch', () => {
  const { mesh, coarse } = build()
  const { position, normal, color, grain } = mesh.geometry.attributes
  const total = mesh.geometry.index!.count
  let crown = -Infinity
  const range = { west: Infinity, east: -Infinity, south: -Infinity, north: Infinity }
  for (let i = 0; i < position.count; i++) {
    const { u, v } = locate(position.getX(i), position.getZ(i))
    const y = position.getY(i)
    expect(Number.isFinite(u + v + y + normal.getX(i) + color.getX(i) + grain.getX(i))).toBe(true)
    expect(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))).toBeCloseTo(1, 3)
    if (v < -7.9 && v > -8.6 && u > 12) crown = Math.max(crown, y)
    if (y > 4.2 && v < 1.5 && v > -18) {
      range.west = Math.min(range.west, u)
      range.east = Math.max(range.east, u)
      range.south = Math.max(range.south, v)
      range.north = Math.min(range.north, v)
    }
  }
  // DOM1 reads 12.5 m at the ridge, LoD2 gives 25.2 x 16.5 m without eaves.
  expect(Math.abs(crown - 12.6)).toBeLessThan(0.12)
  expect(Math.abs(range.east - range.west - 25.7)).toBeLessThan(0.2)
  expect(Math.abs(range.south - range.north - 17.1)).toBeLessThan(0.4)
  expect(coarse / 3).toBeLessThan(2600)
  expect(total / 3).toBeLessThan(14000)
  if (process.env.SIGHT) console.info('triangles', coarse / 3, total / 3, 'vertices', position.count)
})

it('replaces the house over its full former range and releases everything once', () => {
  const stage = createSchilf(course, slope)
  const mesh = stage.root.getObjectByName('Fischereiamt') as Mesh
  const at = (u: number, v: number) => {
    const p = place(u, v)
    stage.update(p.x, p.z, 0)
  }
  at(20, 80)
  expect(mesh.visible && stage.root.visible).toBe(true)
  expect(mesh.castShadow).toBe(false)
  const full = mesh.geometry.drawRange.count
  at(43, 0)
  expect(mesh.castShadow).toBe(true)
  at(12, 400)
  expect(mesh.visible).toBe(true)
  expect(mesh.geometry.drawRange.count).toBeLessThan(full * 0.4)
  at(12, horizon.core + 40)
  expect(mesh.visible).toBe(false)
  const gone = vi.fn()
  mesh.geometry.addEventListener('dispose', gone)
  ;(mesh.material as { addEventListener(e: 'dispose', f: () => void): void }).addEventListener(
    'dispose',
    gone,
  )
  stage.dispose()
  stage.dispose()
  expect(gone).toHaveBeenCalledTimes(2)
})

it('keeps every part away from the rider, the cameras and the planted banks', () => {
  const { mesh } = build()
  const p = mesh.geometry.attributes.position
  let road = Infinity,
    lenses = Infinity
  const eyes = []
  for (let s = 15440; s < 15680; s += 2) for (const v of views) eyes.push(lens(course, s, v).eye)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i)
    if (locate(x, z).u < 15) continue
    road = Math.min(road, course.project({ x, z }).separation)
    for (const e of eyes) lenses = Math.min(lenses, Math.hypot(e.x - x, e.z - z))
  }
  if (process.env.SIGHT) console.info('rider', road, 'camera', lenses)
  // 6.63 m from the wheel to the outer verge of the opposite lane.
  expect(road).toBeGreaterThan(6.7)
  expect(lenses).toBeGreaterThan(3.8)
  // The bridge model already has a lamp post where the photo shows a lantern.
  for (const [, a, b] of cars) expect(Math.hypot(a - 23.3, b - 50.7)).toBeGreaterThan(3.4)
  for (const [x, z, r] of banks) {
    const { u, v } = locate(x / 10, z / 10)
    if (u < -20 || u > 60 || v < -30 || v > 70) continue
    expect(inside(yard, u, v)).toBe(false)
    for (const [a, b] of [...railing, ...fence, ...masts])
      expect(Math.hypot(a - u, b - v)).toBeGreaterThan(r / 10)
    for (const [, a, b] of cars) expect(Math.hypot(a - u, b - v)).toBeGreaterThan(r / 10 + 2.4)
  }
})

const assets = process.env.STROM_ASSETS
it.skipIf(!assets)(
  'fits the real plot and fills the view under the bridge',
  async () => {
    vi.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture() as never)
    vi.stubGlobal('createImageBitmap', async () => ({ width: 4096, height: 4096, close() {} }))
    vi.stubGlobal(
      'fetch',
      async (path: string) => new Response(new Uint8Array(await readFile(join(assets!, path)))),
    )
    const terrain = (await createHavelTerrain(course, sections)) as Terrain
    const { ground } = terrain
    const sites = havelSites(course, ground)
    const near = <P extends { x: number; z: number }>(list: P[]) =>
      list.filter((p) => p.x > -2460 && p.x < -2230 && p.z > -2330 && p.z < -2050)
    const trees = near(await plan(course, sections, ground, sites.trees))
    const town = await createHavelstadt(course, sections, ground, sites.buildings)
    const scenery = [
      town,
      createHavelBridges(course, underpasses, ground),
      createHavelLights(sites.lights),
      createHavelweg(course, ground),
      await growTrees(trees),
    ]
    const site = build(ground)
    const p = site.mesh.geometry.attributes.position

    // Trunks and lamp posts stay clear of walls, cars, posts and rails.
    let trunk = Infinity
    for (const t of [...trees, ...sites.lights]) {
      if (locate(t.x, t.z).u < -20) continue
      for (let i = 0; i < p.count; i++) {
        const { u, v } = locate(p.getX(i), p.getZ(i))
        if (p.getY(i) > 6 || inside(yard, u, v)) continue
        trunk = Math.min(trunk, Math.hypot(t.x - p.getX(i), t.z - p.getZ(i)))
      }
    }
    // Setts must not sink into any terrain level drawn along the approach.
    const roots: number[] = []
    for (let i = 0; i < p.count; i++) {
      if (site.mesh.geometry.attributes.grain.getZ(i) !== 6) continue
      // From afar, grass may cover the outermost metre at the embankment.
      if (locate(p.getX(i), p.getZ(i)).u > 29) continue
      const row = new Array<number>(stride).fill(0)
      row[0] = p.getX(i)
      row[1] = p.getY(i)
      row[2] = p.getZ(i)
      row[3] = 1
      row[11] = 200
      roots.push(...row)
    }
    const bed = probes([Float32Array.from(roots)])
    const report: { back: number }[] = []
    const seen: Record<string, number> = {}
    for (const metres of [15505, 15550, 15568, 15590]) {
      const rider = course.position(metres)
      terrain.update(rider.x, rider.z)
      bed.measure(terrain.root as never, rider)
      for (const stage of scenery) stage.update(rider.x, rider.z, 0)
      site.update(rider.x, rider.z)
      const scene = occluders(
        scenery.map((s) => s.root),
        { x0: -2375, x1: -2270, z0: -2235, z1: rider.z + 9 },
      )
      for (const view of ['chase', 'wide', 'cockpit'] as const) {
        const cam = lens(course, metres, view)
        const step = 12
        const samples = silhouette(site.mesh.geometry, cam, step)
        const row = { metres, view, all: 0, house: 0, yard: 0, front: 0, back: 0 }
        for (const [i, s] of samples.entries()) {
          if (!s.front) row.back++
          if (i % 4) continue
          const light = 4 * step ** 2 * open(scene, ground, cam.eye, s)
          const { u, v } = locate(s.x, s.z)
          row.all += light
          if (u < 25.6 && v < 0.5) row.house += light
          else if (s.y < 4 && v > 20) row.front += light
          else row.yard += light
        }
        row.back /= samples.length || 1
        report.push(row)
        seen[view] = Math.max(seen[view] ?? 0, row.house)
      }
    }
    const { buried, exposed } = bed.stats()
    if (process.env.SIGHT)
      writeFileSync(
        process.env.SIGHT,
        [{ trunk, buried, exposed }, ...report].map((r) => JSON.stringify(r)).join('\n'),
      )

    // Nothing of the generic solid is left inside the outline.
    const left = occluders([town.root], { x0: -2364, x1: -2331, z0: -2219, z1: -2191 }).solid
    const hall: [number, number][] = [
      [0.5, -16],
      [24.7, -16],
      [24.7, -0.5],
      [0.5, -0.5],
    ]
    for (let i = 0; i < left.length; i += 3) {
      const { u, v } = locate(left[i], left[i + 2])
      expect(inside(hall, u, v)).toBe(false)
    }
    expect(trunk).toBeGreaterThan(0.25)
    expect(buried).toBeLessThan(0.08)
    expect(exposed).toBeLessThan(0.24)
    for (const r of report) expect(r.back).toBeLessThan(0.03)
    expect(seen.chase).toBeGreaterThan(20000)
    for (const stage of scenery) stage.dispose()
    terrain.dispose()
  },
  60000,
)

it('names exactly one small mask well inside the footprint', () => {
  expect(exclusions).toHaveLength(1)
  const { u, v } = locate(exclusions[0].x, exclusions[0].z)
  expect(Math.min(u, 25.2 - u, -v, 16.5 + v)).toBeGreaterThan(exclusions[0].radius + 6)
  expect(roof.crown).toBeGreaterThan(roof.low)
})
