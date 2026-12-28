import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  Box3,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Triangle,
  Vector3,
} from 'three'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as havel from '../havel-course'
import { decode, sampler } from '../havel-terrain/field'
import { Path } from '../world/path'
import type { Circuit } from '../world/course'
import { rideCamera, type CameraView } from '../world/rideCamera'
import { createHavelBridges } from '.'
import { bays, cap, front, piers } from './landpfeiler'
import { at, axis, bow, level, pitch, ribs } from './tragwerk'

const course = Object.assign(new Path(havel.route), {
  id: 'havel',
  geography: havel,
}) as unknown as Circuit
const [{ from, to }] = havel.underpasses
const middle = (from + to) / 2

// The measured one-in-one bank, or the published DGM1 field when available.
let field: ReturnType<typeof sampler> | undefined
const bank = (x: number, z: number) => {
  if (field) return field(x, z)
  const s = (x - axis.x) * axis.dx + (z - axis.z) * axis.dz
  const d = (z - axis.z) * axis.dx - (x - axis.x) * axis.dz
  return Math.min(15.8, Math.max(3.2, 9.7 + 0.31 * d + (s - 50)))
}

let stage: ReturnType<typeof createHavelBridges>
let meshes: Mesh[]
let masonry: Mesh
const ray = new Raycaster()
const both = new MeshBasicMaterial({ side: DoubleSide })
function hit(origin: Vector3, target: Vector3) {
  ray.set(origin, target.clone().sub(origin).normalize())
  return ray.intersectObject(masonry, false)[0]
}
const along = (p: Vector3) => (p.x - axis.x) * axis.dx + (p.z - axis.z) * axis.dz

describe('Stößenseebrücke über der Havelchaussee', () => {
  beforeAll(async () => {
    if (process.env.STROM_ASSETS) {
      const file = readFileSync(join(process.env.STROM_ASSETS, 'havel-terrain/grunewald-v1.bin'))
      field = sampler(
        await decode(new Response(file).body!.pipeThrough(new DecompressionStream('gzip'))),
      )
    }
    stage = createHavelBridges(course, havel.underpasses, bank)
    const p = course.at(middle)
    stage.update(p.x, p.z, 0)
    const group = stage.root.children.find((g) => g.name === 'Stößenseebrücke')!
    meshes = group.children
      .filter((m): m is Mesh => m instanceof Mesh)
      .map((m) => Object.assign(new Mesh(m.geometry, both), { name: m.name }))
    // Only triangles near the abutment take part in the ray tests.
    const triangles: number[] = []
    const v = new Vector3()
    for (const { geometry } of meshes) {
      const { position } = geometry.attributes
      const { array } = geometry.index!
      for (let i = 0; i < array.length; i += 3) {
        if (along(v.fromBufferAttribute(position, array[i])) < 43) continue
        for (let k = 0; k < 3; k++) triangles.push(...v.fromBufferAttribute(position, array[i + k]))
      }
    }
    masonry = new Mesh(
      new BufferGeometry().setAttribute('position', new Float32BufferAttribute(triangles, 3)),
      both,
    )
  })
  afterAll(() => {
    masonry.geometry.dispose()
    both.dispose()
    stage.dispose()
  })

  it('follows the dimensions on sheet 29/30', () => {
    expect(piers.map(([a, b]) => +(b - a).toFixed(2))).toEqual([5, 1.5, 1.5, 5])
    expect(piers.slice(1).map(([a], i) => +(a - piers[i][1]).toFixed(2))).toEqual([4.35, 4.35, 4.35])
    for (const d of ribs) expect(piers.some(([a, b]) => d > a && d < b)).toBe(true)
    expect(cap + 29.38).toBeCloseTo(45.92, 2)
    expect(at(50).y + 29.38).toBeCloseTo(50.11, 2)
    // Rising monotonically from the steep foot to a tangent on the lower chord.
    const angle = (s: number) => (Math.atan2(bow(s + 0.05) - bow(s - 0.05), 0.1) * 180) / Math.PI
    expect(angle(0.8)).toBeGreaterThan(55)
    expect(angle(0.8)).toBeLessThan(66)
    expect(angle(28.5)).toBeLessThan(5)
    for (let s = 0.5; s < 7 * pitch; s += 0.1) expect(bow(s + 0.1)).toBeGreaterThan(bow(s))
  })

  it('opens three bays between the stone supports and closes them at the back', () => {
    for (const [a, b] of piers) {
      const d = Math.min(Math.max((a + b) / 2, -9), 9)
      const p = hit(level(35, d, 14.5), level(50, d, 14.5))
      expect(Math.abs(along(p.point) - front(14.5))).toBeLessThan(0.2)
    }
    for (const d of bays)
      for (const y of [13.6, 14.5, 15.5]) {
        const p = hit(level(35, d, y), level(50, d, y))
        expect(along(p.point)).toBeGreaterThan(front(y) + 0.35)
        expect(along(p.point)).toBeLessThan(52.6)
      }
  })

  it('shows no missing or reversed masonry from the moving cameras', () => {
    const wrong: string[] = []
    let probes = 0
    for (const metres of [from - 25, from - 8, from + 4, middle, middle + 6]) {
      const { eye } = rideCamera(course, metres, 'chase')
      const origin = new Vector3().copy(eye)
      for (let d = -12.7; d <= 12.8; d += 1)
        for (let y = 5; y < 20; y += 1) {
          const target = level(y > cap ? 50.69 : front(y), d, y)
          if (y < bank(target.x, target.z) + 0.3) continue
          const found = hit(origin, target)
          probes++
          if (!found) {
            // A ray that just passes an edge has to end in the bank behind it.
            const beyond = target.clone().addScaledVector(ray.ray.direction, 8)
            if (beyond.y < bank(beyond.x, beyond.z)) continue
            wrong.push([metres, d, y, 'open'].join(' '))
            continue
          }
          if (along(found.point) < 44.5) continue // steelwork in front
          if (found.face!.normal.dot(ray.ray.direction) > 0.02)
            wrong.push([metres, d, y, along(found.point).toFixed(2), 'reversed'].join(' '))
        }
    }
    expect(probes).toBeGreaterThan(400)
    expect(wrong).toEqual([])
  }, 60000)

  // The existing railing of the hillside path stays the closest part of the site.
  it('stays well clear of the rider and all four camera eyes', () => {
    const point = new Vector3()
    const views: CameraView[] = ['chase', 'side', 'cockpit', 'wide']
    const probes: { p: Vector3; view: string }[] = []
    for (let s = from - 60; s <= to + 50; s += 1.5) {
      const q = course.at(s)
      probes.push({ p: new Vector3(q.x, q.y + 1.1, q.z), view: 'rider' })
      for (const view of views)
        probes.push({ p: new Vector3().copy(rideCamera(course, s, view).eye), view })
    }
    // Everything within 6 m of the road, by exact point-to-triangle distance.
    const nearest = new Map(probes.map(({ view }) => [view, 6]))
    const box = new Box3().setFromPoints(probes.map((q) => q.p)).expandByScalar(6)
    const triangle = new Triangle()
    const bounds = new Box3()
    for (const m of meshes) {
      const { position } = m.geometry.attributes
      const index = m.geometry.index!
      for (let i = 0; i < index.count; i += 3) {
        triangle.a.fromBufferAttribute(position, index.getX(i))
        triangle.b.fromBufferAttribute(position, index.getX(i + 1))
        triangle.c.fromBufferAttribute(position, index.getX(i + 2))
        bounds.makeEmpty().expandByPoint(triangle.a).expandByPoint(triangle.b).expandByPoint(triangle.c)
        if (!bounds.intersectsBox(box)) continue
        for (const probe of probes) {
          const known = nearest.get(probe.view)!
          if (bounds.distanceToPoint(probe.p) >= known) continue
          const distance = triangle.closestPointToPoint(probe.p, point).distanceTo(probe.p)
          if (distance < known) nearest.set(probe.view, distance)
        }
      }
    }
    if (process.env.HAVEL_STATS) console.log(Object.fromEntries(nearest))
    for (const view of ['rider', ...views]) expect(nearest.get(view), view).toBeGreaterThan(2)
    // The stone supports themselves begin beyond the verge.
    let verge = Infinity
    for (const [d0, d1] of piers)
      for (const d of [d0, d1]) {
        const foot = level(front(3.4), d, 3.4)
        verge = Math.min(verge, course.project(foot).separation)
      }
    expect(verge).toBeGreaterThan(5)
  }, 30000)

  it('keeps one material and the three existing draw batches within budget', () => {
    expect(meshes.map((m) => m.name)).toEqual([
      'Überbau, Pfeiler und Seiltragwerk',
      'Querverbände und Ausstattung',
      'Beschläge und Stäbe',
    ])
    const triangles = meshes.map((m) => m.geometry.index!.count / 3)
    if (process.env.HAVEL_STATS)
      console.log(
        triangles,
        meshes.map((m) =>
          Object.values(m.geometry.attributes).reduce(
            (sum, { array }) => sum + array.byteLength,
            m.geometry.index!.array.byteLength,
          ),
        ),
      )
    expect(triangles.reduce((a, b) => a + b)).toBeLessThan(135000)
    for (const { geometry } of meshes)
      for (const name of ['position', 'normal', 'uv'])
        expect(geometry.attributes[name].array.every(Number.isFinite), name).toBe(true)
  })
})
