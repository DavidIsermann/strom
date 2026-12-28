import { readFile } from 'node:fs/promises'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MeshBasicMaterial, Texture, TextureLoader } from 'three'
import { afterEach, expect, it, vi } from 'vitest'
import { createHavelTerrain } from '../havel-terrain'
import { sections } from '../havel-course'
import { createHavelLights } from '../havelweg/lights'
import { createHavelstadt } from '../havelstadt'
import { growTrees } from '../grunewald'
import { plan } from '../grunewald/plan'
import banks from '../schilf/banks.json'
import { createWaldsaum } from '../waldsaum'
import { circuits } from '../world/course'
import type { Terrain } from '../world/ground'
import { havelSites } from '../world/havelSites'
import { buildBootshaus, deck } from './bootshaus'
import { buildHarbours } from './harbours'
import { lanes } from './layout'
import { lens, occluders, open, silhouette, views } from './sight'
import { boats, booms, houses, piers } from './stoessensee'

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
type Point = readonly [x: number, z: number]
type Shape = Point[]

/** Convex outline from a centre line in the frame of buildBootshaus. */
function outline(x: number, z: number, heading: number, plan: Point[]): Shape {
  const s = Math.sin(heading),
    c = Math.cos(heading)
  return plan.map(([u, v]) => [x + u * c + v * s, z - u * s + v * c])
}
const block = (w: number, l: number): Point[] => [
  [-w / 2, -l / 2],
  [w / 2, -l / 2],
  [w / 2, l / 2],
  [-w / 2, l / 2],
]
function strip(x: number, z: number, a: number, b: number, w: number) {
  const l = Math.hypot(a - x, b - z)
  return outline((x + a) / 2, (z + b) / 2, Math.atan2(a - x, b - z), block(w, l))
}
const rad = Math.PI / 180
const names = Object.keys(houses) as (keyof typeof houses)[]
const pierShapes = piers.map(([x, z, a, b, w]) => strip(x, z, a, b, w))
const boomShapes = booms.map(([x, z, a, b]) => strip(x, z, a, b, 0.24))
const houseShapes = Object.values(houses).map(([x, z, h, w, l]) => outline(x, z, h * rad, block(w, l)))
const boatShapes = boats.map(([x, z, h, l, w]) =>
  outline(x, z, h * rad, [
    [-0.35 * w, -0.5 * l],
    [0.35 * w, -0.5 * l],
    [0.45 * w, -0.36 * l],
    [0.5 * w, -0.08 * l],
    [0.465 * w, 0.18 * l],
    [0.32 * w, 0.36 * l],
    [0.015 * w, 0.5 * l],
    [-0.015 * w, 0.5 * l],
    [-0.32 * w, 0.36 * l],
    [-0.465 * w, 0.18 * l],
    [-0.5 * w, -0.08 * l],
    [-0.45 * w, -0.36 * l],
  ]),
)
const all = [...pierShapes, ...boomShapes, ...houseShapes, ...boatShapes]

function inside(shape: Shape, [x, z]: Point) {
  let sign = 0
  for (let i = 0; i < shape.length; i++) {
    const [a, b] = shape[i],
      [c, d] = shape[(i + 1) % shape.length]
    const side = Math.sign((c - a) * (z - b) - (d - b) * (x - a))
    if (side && sign && side !== sign) return false
    sign ||= side
  }
  return true
}
function toEdge(shape: Shape, [x, z]: Point) {
  let best = Infinity
  for (let i = 0; i < shape.length; i++) {
    const [a, b] = shape[i],
      [c, d] = shape[(i + 1) % shape.length]
    const t = Math.max(
      0,
      Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)),
    )
    best = Math.min(best, Math.hypot(x - a - t * (c - a), z - b - t * (d - b)))
  }
  return best
}
const reach = (shape: Shape, p: Point) => (inside(shape, p) ? 0 : toEdge(shape, p))
/** Distance of two convex outlines, 0 if they cross. */
function gap(a: Shape, b: Shape) {
  for (const s of [a, b]) {
    let apart = false
    for (let i = 0; i < s.length && !apart; i++) {
      const [x, z] = s[i],
        [u, v] = s[(i + 1) % s.length]
      const side = ([p, q]: Point) => (u - x) * (q - z) - (v - z) * (p - x)
      const own = Math.sign(s.reduce((n, p) => n + side(p), 0))
      apart = (s === a ? b : a).every((p) => side(p) * own < 0)
    }
    if (apart) return Math.min(...a.map((p) => toEdge(b, p)), ...b.map((p) => toEdge(a, p)))
  }
  return 0
}

const triangles = (list: { index: { count: number } | null }[]) =>
  list.reduce((n, g) => n + g.index!.count / 3, 0)

it('keeps boats, booms, piers and floating houses apart', () => {
  let tightest = Infinity
  for (const [i, boat] of boatShapes.entries()) {
    const others = [...pierShapes, ...boomShapes, ...houseShapes, ...boatShapes.slice(i + 1)]
    for (const other of others) tightest = Math.min(tightest, gap(boat, other))
  }
  expect(tightest).toBeGreaterThan(0.05)
  for (const [i, house] of houseShapes.entries()) {
    for (const other of [...boomShapes, ...houseShapes.slice(i + 1)])
      expect(gap(house, other)).toBeGreaterThan(0.5)
    for (const pier of pierShapes) expect(gap(house, pier)).toBeGreaterThan(0.001)
  }
})

/** The rider and all four cameras in steps of two metres. */
const ride: Point[] = []
for (let s = 14900; s < 15500; s += 2) {
  const p = course.position(s)
  ride.push([p.x, p.z])
  for (const v of views) {
    const { eye } = lens(course, s, v)
    ride.push([eye.x, eye.z])
  }
}

it('stays clear of reeds, neighbouring harbours, lanes and the road', () => {
  let reeds = Infinity,
    jetties = Infinity,
    water = Infinity,
    road = Infinity
  // A point farther from the bounding box than our current minimum
  // cannot improve it. Reserve polygon distance calculations for candidates.
  const outlines = all.map((shape) => {
    const xs = shape.map((p) => p[0]),
      zs = shape.map((p) => p[1])
    const x0 = Math.min(...xs),
      x1 = Math.max(...xs)
    const z0 = Math.min(...zs),
      z1 = Math.max(...zs)
    const near = (x: number, z: number, best: number) =>
      x >= x0 - best && x <= x1 + best && z >= z0 - best && z <= z1 + best
    return { shape, near }
  })
  for (const { mesh } of buildHarbours(new MeshBasicMaterial(), () => -1)) {
    if (mesh.name === 'Am Bootshaus') continue
    const p = mesh.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      const at: Point = [p.getX(i), p.getZ(i)]
      if (Math.abs(at[0] + 2520) > 80 || Math.abs(at[1] + 1940) > 140) continue
      for (const { shape, near } of outlines)
        if (near(at[0], at[1], jetties)) jetties = Math.min(jetties, reach(shape, at))
    }
  }
  const localBanks = banks.filter(
    ([x, z]) => Math.abs(x / 10 + 2520) < 90 && Math.abs(z / 10 + 1950) < 150,
  )
  for (const { shape, near } of outlines) {
    for (const [x, z, r] of localBanks) {
      if (near(x / 10, z / 10, reeds + r / 10))
        reeds = Math.min(reeds, reach(shape, [x / 10, z / 10]) - r / 10)
    }
    for (const [, x, z, a, b, radius, clearance] of lanes) {
      const track = strip(x, z, a, b, 0.01)
      water = Math.min(water, gap(shape, track) - radius - clearance)
    }
    for (const p of ride) if (near(p[0], p[1], road)) road = Math.min(road, reach(shape, p))
  }
  expect(reeds).toBeGreaterThan(-0.01)
  expect(jetties).toBeGreaterThan(4)
  expect(water).toBeGreaterThan(1)
  // Neither the rider nor any chase camera comes near the water's edge.
  expect(road).toBeGreaterThan(15)
})

it('builds the surveyed heights within one small batch', () => {
  const site = buildBootshaus(() => -1)
  const coarse = triangles(site.core),
    full = coarse + triangles(site.fine)
  expect(coarse).toBeLessThan(10500)
  expect(full).toBeLessThan(27000)
  expect(site.bulbs.length).toBeLessThan(20)
  const crown = { shed: 0, glazed: 0 }
  for (const g of [...site.core, ...site.fine]) {
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      expect(Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))).toBe(true)
      for (const [k, name] of names.entries()) {
        if (inside(houseShapes[k], [p.getX(i), p.getZ(i)]))
          crown[name] = Math.max(crown[name], p.getY(i))
      }
    }
    g.dispose()
  }
  expect(Math.abs(crown.shed - 3)).toBeLessThan(0.05)
  expect(Math.abs(crown.glazed - 3.9)).toBeLessThan(0.05)
  expect(deck).toBeCloseTo(0.8)
})

it('drops every dry berth and keeps one draw call with lamps at dusk', () => {
  for (const level of [1, NaN]) {
    const dry = buildBootshaus(() => level)
    expect(dry.core).toHaveLength(0)
    expect(dry.fine).toHaveLength(0)
  }
  const material = new MeshBasicMaterial()
  const group = buildHarbours(material, () => -1).find((g) => g.mesh.name === 'Am Bootshaus')!
  const geo = group.mesh.geometry
  const near = course.position(15180),
    count = geo.index!.count
  group.update(near.x, near.z)
  expect(group.mesh.visible).toBe(true)
  expect(geo.drawRange.count).toBe(count)
  const plot = vi.fn()
  group.light(plot)
  expect(plot).toHaveBeenCalledTimes(group.capacity)
  const { center, radius } = geo.boundingSphere!
  const p = geo.attributes.position
  let outer = 0
  for (let i = 0; i < p.count; i++)
    outer = Math.max(outer, Math.hypot(p.getX(i) - center.x, p.getY(i) - center.y, p.getZ(i) - center.z))
  expect(outer).toBeLessThan(radius)
  expect(radius).toBeLessThan(87)
  group.update(center.x + radius + 120, center.z)
  expect(geo.drawRange.count).toBeLessThan(count * 0.42)
  group.update(center.x + radius + 190, center.z)
  expect(group.mesh.visible).toBe(false)
})

const assets = process.env.STROM_ASSETS
it.skipIf(!assets)(
  'shows the harbour through the real trees and stands on real water',
  async () => {
    vi.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture() as never)
    vi.stubGlobal('createImageBitmap', async () => ({ width: 4096, height: 4096, close() {} }))
    vi.stubGlobal(
      'fetch',
      async (path: string) => new Response(new Uint8Array(await readFile(join(assets!, path)))),
    )
    const { ground } = (await createHavelTerrain(course, sections)) as Terrain
    // Every berth floats, and the bank ends of the piers meet the slope.
    const dry = triangles(buildBootshaus(() => -1).core)
    expect(triangles(buildBootshaus(ground).core)).toBe(dry)
    const sites = havelSites(course, ground)
    const near = <P extends { x: number; z: number }>(list: P[]) =>
      list.filter((p) => p.x < -2200 && p.x > -2700 && p.z > -2300 && p.z < -1500)
    const trees = near(await plan(course, sections, ground, sites.trees))
    let trunk = Infinity
    for (const { x, z } of trees) for (const s of all) trunk = Math.min(trunk, reach(s, [x, z]))
    expect(trunk).toBeGreaterThan(0.6)

    const town = await createHavelstadt(course, sections, ground, sites.buildings)
    const scenery = [
      await growTrees(trees),
      town,
      createWaldsaum(course, ground),
      createHavelLights(sites.lights),
    ]
    const mesh = buildHarbours(new MeshBasicMaterial(), ground).find(
      (g) => g.mesh.name === 'Am Bootshaus',
    )!.mesh
    const step = 8
    const report: Record<string, unknown>[] = []
    let back = 0,
      total = 0
    for (const metres of [15160, 15180, 15240, 15330, 15350]) {
      const p = course.position(metres)
      for (const stage of scenery) stage.update(p.x, p.z, 0)
      const scene = occluders(
        scenery.map((s) => s.root),
        { x0: -2600, x1: p.x + 9, z0: -2060, z1: p.z + 9 },
      )
      if (metres === 15180) {
        for (let i = 0; i < scene.solid.length; i += 3) {
          const q: Point = [scene.solid[i], scene.solid[i + 2]]
          if (scene.solid[i + 1] < 5) for (const s of all) expect(inside(s, q)).toBe(false)
        }
      }
      for (const view of ['chase', 'wide', 'cockpit'] as const) {
        const cam = lens(course, metres, view)
        const samples = silhouette(mesh.geometry, cam, step)
        const seen = { all: 0, shed: 0, glazed: 0 }
        for (const [i, s] of samples.entries()) {
          total++
          if (!s.front) back++
          if (i % 5) continue
          const light = 5 * step ** 2 * open(scene, ground, cam.eye, s)
          seen.all += light
          for (const [k, name] of names.entries())
            if (inside(houseShapes[k], [s.x, s.z])) seen[name] += light
        }
        report.push({ metres, view, ...seen })
      }
    }
    if (process.env.SIGHT)
      writeFileSync(process.env.SIGHT, report.map((r) => JSON.stringify(r)).join('\n'))
    // Triangles facing the wrong way would leave holes in the hulls.
    expect(back / total).toBeLessThan(0.03)
    const best = (view: string) =>
      Math.max(...report.filter((r) => r.view === view).map((r) => r.all as number))
    expect(best('chase')).toBeGreaterThan(18000)
    expect(best('wide')).toBeGreaterThan(28000)
    expect(best('cockpit')).toBeGreaterThan(30000)
    // Both houses fill a good part of the frame somewhere along the road.
    for (const name of names)
      expect(Math.max(...report.map((r) => r[name] as number))).toBeGreaterThan(15000)
  },
  60000,
)
