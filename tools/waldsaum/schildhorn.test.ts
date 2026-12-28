import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Matrix4, Mesh, PerspectiveCamera, Vector3, type BufferGeometry } from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { plan, type Tree } from '../../src/grunewald/plan'
import { sections, spans } from '../../src/havel-course'
import { fallback } from '../../src/havel-terrain/fallback'
import { decode, sampler } from '../../src/havel-terrain/field'
import { refine } from '../../src/havel-terrain/lod'
import { fitRoad } from '../../src/havel-terrain/road'
import { roadWidth } from '../../src/havelweg/profile'
import { Builder } from '../../src/kaiserswerth/fabric'
import { createWaldsaum } from '../../src/waldsaum'
import { furnish } from '../../src/waldsaum/furniture'
import { levels, reserve, station, way } from '../../src/waldsaum/schildhorn'
import { posts, signs } from '../../src/waldsaum/schildhornSurvey'
import { arms, places } from '../../src/waldsaum/sites'
import { rows, Tracks } from '../../src/waldsaum/tracks'
import { circuits } from '../../src/world/course'
import { havelSites } from '../../src/world/havelSites'
import { offset, type XYZ } from '../../src/world/path'
import { rideCamera, type CameraView } from '../../src/world/rideCamera'
import { passages } from '../clearance/passages'

// Real terrain, forest and cameras, without a GPU. STROM_ASSETS holds the DGM1.
const assets = process.env.STROM_ASSETS
const course = circuits.havel
const route = { points: course.points, distances: course.distances, sections, spans }
const profile = roadWidth(sections, spans)
type Ground = (x: number, z: number) => number
type Lamp = { station: number }

async function terrain(mode: string): Promise<Ground> {
  const field =
    mode === 'base'
      ? fallback(route)
      : await decode(
          new Response(readFileSync(join(assets!, 'havel-terrain/grunewald-v1.bin'))).body!.pipeThrough(
            new DecompressionStream('gzip'),
          ),
        )
  fitRoad(field, route)
  refine(field)
  return sampler(field)
}

function triangles(
  g: BufferGeometry,
  visit: (a: Vector3, b: Vector3, c: Vector3, i: number, corners: number[]) => void,
) {
  const p = g.getAttribute('position'),
    index = g.index!
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
  for (let k = 0; k < index.count; k += 3) {
    const i = index.getX(k)
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, index.getX(k + 1))
    c.fromBufferAttribute(p, index.getX(k + 2))
    visit(a, b, c, i, [i, index.getX(k + 1), index.getX(k + 2)])
  }
}

const width = 480,
  height = 270
/** Depth buffer with one owner per pixel. Counts are scaled to 1920 × 1080. */
class Frame {
  depth = new Float32Array(width * height).fill(Infinity)
  owner = new Uint8Array(width * height)
  camera = new PerspectiveCamera(50, width / height, 0.12, 4250)
  private m = new Matrix4()
  private v = [new Vector3(), new Vector3(), new Vector3()]
  constructor(s: number, view: CameraView) {
    const shot = rideCamera(course, s, view)
    this.camera.fov = shot.fov
    this.camera.updateProjectionMatrix()
    this.camera.position.copy(shot.eye)
    this.camera.lookAt(shot.target.x, shot.target.y, shot.target.z)
    this.camera.updateMatrixWorld()
    this.m.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)
  }
  triangle(a: Vector3, b: Vector3, c: Vector3, id: number) {
    const e = this.camera.matrixWorldInverse.elements
    const w = [a, b, c].map((p) => -(e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]))
    if (Math.min(...w) < 0.4) return
    const [p, q, r] = [a, b, c].map((v, i) => this.v[i].copy(v).applyMatrix4(this.m))
    for (const v of [p, q, r]) v.set((v.x * 0.5 + 0.5) * width, (0.5 - v.y * 0.5) * height, 0)
    const area = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
    if (Math.abs(area) < 1e-7) return
    const x0 = Math.max(0, Math.ceil(Math.min(p.x, q.x, r.x) - 0.5)),
      x1 = Math.min(width - 1, Math.floor(Math.max(p.x, q.x, r.x) - 0.5))
    const y0 = Math.max(0, Math.ceil(Math.min(p.y, q.y, r.y) - 0.5)),
      y1 = Math.min(height - 1, Math.floor(Math.max(p.y, q.y, r.y) - 0.5))
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const u = x + 0.5,
          v = y + 0.5
        const k = ((r.x - q.x) * (v - q.y) - (r.y - q.y) * (u - q.x)) / area
        const l = ((p.x - r.x) * (v - r.y) - (p.y - r.y) * (u - r.x)) / area
        const n = 1 - k - l
        if (k < 0 || l < 0 || n < 0) continue
        const d = 1 / (k / w[0] + l / w[1] + n / w[2])
        const i = y * width + x
        if (d < this.depth[i]) {
          this.depth[i] = d
          this.owner[i] = id
        }
      }
  }
  /** Upright card facing the camera, for trunks, shrubs and the rider. */
  card(p: XYZ, half: number, low: number, high: number) {
    const dx = p.x - this.camera.position.x,
      dz = p.z - this.camera.position.z
    const d = Math.hypot(dx, dz) || 1
    const at = (k: number, y: number) =>
      new Vector3(p.x - (dz / d) * half * k, p.y + y, p.z + (dx / d) * half * k)
    this.triangle(at(-1, low), at(1, low), at(1, high), 0)
    this.triangle(at(-1, low), at(1, high), at(-1, high), 0)
  }
  count(id: number) {
    return 16 * this.owner.reduce((n, k) => n + Number(k === id), 0)
  }
}

const kinds = ['Umgebung', 'Fahrbahn', 'Gehweg', 'Bord', 'Poller', 'Schilder']
function classify(g: BufferGeometry) {
  const trail = g.getAttribute('trail'),
    finish = g.getAttribute('finish')
  return (i: number) => {
    if (trail) {
      const bed = Math.floor(trail.getW(i) / 2)
      return bed > 5 ? 0 : bed === 5 || trail.getZ(i) > 2.3 ? 1 : 2
    }
    return finish.getX(i) === 3 ? 3 : finish.getX(i) === 6 ? 4 : 5
  }
}

/** The state before: one narrow paved strip and the name plate at 13,571. */
function former(ground: Ground) {
  const tracks = new Tracks(),
    b = new Builder()
  tracks.append(
    course,
    ground,
    arms.find((a) => a[0] === way)!,
  )
  furnish(b, tracks, ground, [way, 'schildhorn', 13571, -3409.09, -570, -0.54, 0])
  return [tracks.build(), b.build().geometry]
}

describe.skipIf(!assets)('Einmündung Straße am Schildhorn', () => {
  const grounds: Record<string, Ground> = {}
  let forest: Tree[] = [],
    lights: Lamp[] = []
  beforeAll(async () => {
    for (const mode of ['dgm', 'base']) grounds[mode] = await terrain(mode)
    const site = havelSites(course, grounds.dgm)
    lights = site.lights
    // Only this part of the round. The planner works tree by tree.
    const all = await plan(course, sections, grounds.dgm, site.trees)
    const c = course.position(station)
    forest = all.filter((t) => Math.hypot(t.x - c.x, t.z - c.z) < 170)
    const fresh = new Set<string>()
    reserve((x, z, radius) => fresh.add([x, z, radius].join()))
    const old = site.trees.filter(({ x, z, radius }) => !fresh.has([x, z, radius].join()))
    const wild = await plan(course, sections, grounds.dgm, old)
    const kept = new Set(all.map((t) => t.x + ',' + t.z))
    console.log(
      `${fresh.size} Kreise, entfallene Bäume und Sträucher:`,
      wild
        .filter((t) => !kept.has(t.x + ',' + t.z))
        .map((t) => `${t.species}${t.height} bei ${Math.round(course.project(t).distance)}`)
        .join(', '),
    )
  }, 60000)

  const parts = (ground: Ground) => {
    const stage = createWaldsaum(course, ground)
    const tile = Math.floor(station / 110) * 110
    return {
      stage,
      meshes: (stage.root.children as Mesh[]).filter((m) => m.name.endsWith(' ' + tile)),
    }
  }

  it.each(['dgm', 'base'])('clears the lane, the camera and the soil (%s)', (mode) => {
    const ground = grounds[mode]
    const { stage, meshes } = parts(ground)
    expect(meshes).toHaveLength(2)
    const corridor = passages(course, { left: 3.6, right: 3.6, floor: -1, height: 4.5 })
    const asphalt = passages(course, { left: 5.8, right: 1.7, floor: 0.001, height: 3.5 })
    for (const mesh of meshes) {
      expect(asphalt(mesh)).toHaveLength(0)
      if (mesh.geometry.hasAttribute('finish')) expect(corridor(mesh)).toHaveLength(0)
    }
    // Sample the interior of each paved cell, not only the fitted corners.
    const paths = meshes.find((m) => m.geometry.hasAttribute('trail'))!.geometry
    const trail = paths.getAttribute('trail')
    let lowest = Infinity,
      rim = Infinity,
      steepest = 0
    const v = new Vector3()
    triangles(paths, (a, b, c, i, corners) => {
      if (trail.getW(i) > 11.5 || trail.getW(i) % 2 > 0.5) return
      if ([a, b, c].some((p) => Math.abs(p.x + 3414) > 34 || Math.abs(p.z + 556) > 60)) return
      const flat = v.copy(b).sub(a).cross(new Vector3().copy(c).sub(a)).normalize()
      expect(flat.y).toBeGreaterThan(0)
      steepest = Math.max(steepest, Math.acos(flat.y))
      v.copy(a)
        .add(b)
        .add(c)
        .multiplyScalar(1 / 3)
      const { distance } = course.project(v)
      const p = course.at(distance)
      const r = (v.z - p.z) * p.dx - (v.x - p.x) * p.dz
      const w = profile(distance)
      if (r > w.left - w.shoulder) return
      const cover = v.y - ground(v.x, v.z)
      // The outer strip of a footpath dips into the grass on purpose.
      if (trail.getZ(i) < 1.05 && corners.some((k) => Math.abs(trail.getX(k)) > trail.getZ(k)))
        rim = Math.min(rim, cover)
      else lowest = Math.min(lowest, cover)
    })
    console.log(mode, {
      paving: lowest.toFixed(3),
      rim: rim.toFixed(3),
      slope: Math.tan(steepest).toFixed(2),
      triangles: meshes.map((m) => m.geometry.index!.count / 3),
    })
    expect(lowest).toBeGreaterThan(0.025)
    expect(rim).toBeGreaterThan(0.005)
    // Two walkers of Havelmenschen follow the former strip, 12 to 29 m in.
    const level = levels(course, ground)
    let step = 0
    for (const row of rows(
      course,
      ground,
      arms.find((a) => a[0] === way)!,
    )) {
      if (row[0].d < 12 || row[0].d > 29) continue
      const p = row[row.length >> 1]
      step = Math.max(step, Math.abs(level(p.x, p.z) - p.y))
    }
    expect(step).toBeLessThan(0.035)
    stage.dispose()
  })

  it('keeps the street lamps, and trunks off every kerb, path, post and sign', () => {
    const corner = lights.filter((l) => l.station > 13500 && l.station < 13700)
    expect(corner.map((l) => Math.round(l.station))).toEqual([13574, 13623, 13647])
    const { stage, meshes } = parts(grounds.dgm)
    let nearest = Infinity
    for (const { geometry: g } of meshes)
      triangles(g, (a) => {
        for (const t of forest)
          if (Math.abs(t.x - a.x) < 3 && Math.abs(t.z - a.z) < 3)
            nearest = Math.min(
              nearest,
              Math.hypot(t.x - a.x, t.z - a.z) - (t.species === 'S' ? t.height * 0.47 : t.diameter / 2),
            )
      })
    console.log('Stamm am nächsten', nearest.toFixed(2))
    expect(nearest).toBeGreaterThan(0.25)
    for (const [x, z] of [...posts, ...signs.map(([, , x, z]) => [x, z])])
      for (const l of lights as (Lamp & XYZ)[]) expect(Math.hypot(l.x - x, l.z - z)).toBeGreaterThan(0.5)
    stage.dispose()
  })

  it('shows far more of the junction to the rider than the former strip', () => {
    const ground = grounds.dgm
    const { stage, meshes } = parts(ground)
    const now = meshes.map((m) => m.geometry),
      before = former(ground)
    const c = course.position(station)
    const table: Record<string, Record<string, number>> = {}
    for (const [s, view] of [
      [13505, 'chase'],
      [13525, 'chase'],
      [13540, 'chase'],
      [13550, 'chase'],
      [13558, 'chase'],
      [13540, 'cockpit'],
      [13550, 'wide'],
      [13562, 'side'],
    ] as const) {
      const row: Record<string, number> = {}
      for (const [name, set] of [
        ['vorher', before],
        ['jetzt', now],
      ] as const) {
        const f = new Frame(s, view)
        const p = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
        for (let x = c.x - 75; x < c.x + 75; x += 1.5)
          for (let z = c.z - 85; z < c.z + 105; z += 1.5) {
            for (let k = 0; k < 4; k++) {
              const u = x + (k & 1) * 1.5,
                w = z + (k >> 1) * 1.5
              p[k].set(u, ground(u, w), w)
            }
            f.triangle(p[0], p[1], p[2], 0)
            f.triangle(p[1], p[3], p[2], 0)
          }
        for (let k = 13440; k < 13680; k += 2) {
          const [a, b] = [course.at(k), course.at(k + 2)]
          const q = [offset(a, -5.8), offset(a, 1.7), offset(b, -5.8), offset(b, 1.7)].map((v) =>
            new Vector3().copy(v),
          )
          f.triangle(q[0], q[1], q[2], 0)
          f.triangle(q[1], q[3], q[2], 0)
        }
        for (const t of forest) {
          if (t.species === 'S') f.card(t, t.height * 0.47, 0, t.height)
          else {
            f.card(t, t.diameter / 2, -0.2, t.height * 0.7)
            // Crowns count as solid from a third of the height of young trees.
            if (t.height < 14) f.card(t, t.height * 0.16, t.height * 0.34, t.height)
          }
        }
        if (view !== 'cockpit') f.card(course.position(s), 0.24, 0, 1.72)
        for (const g of set) {
          const kind = classify(g)
          triangles(g, (a, b, d, i) => {
            const id = kind(i)
            if (id) f.triangle(a, b, d, id)
          })
        }
        if (process.env.MASKS)
          writeFileSync(join(process.env.MASKS, `${s}-${view}-${name}.bin`), f.owner)
        if (name === 'vorher') row.vorher = f.owner.reduce((n, k) => n + 16 * Number(k > 0), 0)
        else for (let k = 1; k < kinds.length; k++) row[kinds[k]] = f.count(k)
      }
      row.jetzt = kinds.slice(1).reduce((n, k) => n + row[k], 0)
      table[s + ' ' + view] = row
    }
    console.table(table)
    for (const at of ['13525 chase', '13540 chase', '13550 chase'])
      expect(table[at].jetzt).toBeGreaterThan(2.5 * table[at].vorher)
    expect(table['13505 chase'].Poller).toBeGreaterThan(8000)
    expect(table['13550 chase'].Bord).toBeGreaterThan(1000)
    expect(places.find((p) => p[0] === way)![1]).toBe('schildhorn')
    stage.dispose()
    for (const g of before) g.dispose()
  }, 60000)
})
