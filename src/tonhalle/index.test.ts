import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import {
  Box3,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Texture,
  TextureLoader,
  Vector3,
} from 'three'
import { expect, it, vi } from 'vitest'
import { inspection } from '../../tools/clearance/inspection'
import { passages } from '../../tools/clearance/passages'
import { circuits, type Circuit } from '../world/course'
import { relief } from '../world/fallback/relief'
import { Path, clamp, type XYZ } from '../world/path'
import { createRoad } from '../world/road'
import { groundSampler } from '../terrain/field'
import { north, rhine } from '../terrain/grid'
import { heightPlanes } from '../terrain/heightPlanes'
import { stations } from '../quayside/profile'
import { pavingGeometry } from '../quayside/paving'
import { QuayBatches } from '../quayside/batches'
import { riverfront, upperVisitors } from '../quayside/riverfront'
import { walks } from '../quayside/walks'
import { groupSpeeds, type Pedestrian } from '../promenade-people/motion'
import { fairway } from '../riverlife/navigation'
import { landings } from '../riverlife/landings'
import { type Ground } from '../am-strom/mesh'
import { createTonhallenufer } from './index'

type Stage = ReturnType<typeof createTonhallenufer>

function budget(course: Circuit, site: Stage) {
  let peak = 0,
    calls = 0,
    bytes = 0,
    total = 0
  const meshes = site.root.children as Mesh[]
  for (const { geometry } of meshes) {
    total += geometry.index!.count / 3
    bytes += geometry.index!.array.byteLength
    for (const attr of Object.values(geometry.attributes)) bytes += attr.array.byteLength
    expect(geometry.attributes.position.array.every(Number.isFinite)).toBe(true)
  }
  for (let s = 0; s < course.length; s++) {
    const p = course.position(s)
    site.update(p.x, p.z, s / 8)
    let k = 0,
      n = 0
    for (const mesh of meshes)
      if (mesh.visible) {
        const passes = mesh.castShadow ? 2 : 1
        k += passes
        n += (passes * Math.min(mesh.geometry.drawRange.count, mesh.geometry.index!.count)) / 3
      }
    peak = Math.max(peak, n)
    calls = Math.max(calls, k)
  }
  console.info({ total, bytes, peak, calls, people: site.people.length })
  expect(calls).toBeLessThanOrEqual(12)
  expect(peak).toBeLessThan(50000)
  expect(bytes).toBeLessThan(6000000)
}

// In plan, the minimum of two non-intersecting segments occurs at an
// endpoint of at least one of them. Include stationary people as points.
function closest(a: XYZ, b: XYZ, c: XYZ, d: XYZ) {
  const turn = (p: XYZ, q: XYZ, r: XYZ) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x)
  if (turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0) return 0
  function foot(p: XYZ, q: XYZ, r: XYZ) {
    const dx = q.x - p.x,
      dz = q.z - p.z
    const t = clamp(((r.x - p.x) * dx + (r.z - p.z) * dz) / (dx * dx + dz * dz || 1), 0, 1)
    return Math.hypot(p.x + t * dx - r.x, p.z + t * dz - r.z)
  }
  return Math.min(foot(a, b, c), foot(a, b, d), foot(c, d, a), foot(c, d, b))
}

function segments(points: readonly XYZ[]) {
  return points.map((a, i) => ({ a, b: points[i + 1] ?? a }))
}

function paths(course: Circuit, ground: Ground, site: Stage) {
  const loader = vi.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture())
  const road = createRoad(course, ground)
  loader.mockRestore()
  const profile = stations(course)
  const paving = new Mesh(pavingGeometry(profile), new MeshBasicMaterial())
  const pavers = road.root.getObjectByName('Promenade')!
  const existing: Pedestrian[] = []
  walks(profile.at, existing)
  // Stop before the first existing berth. Include the original groups along
  // the railing and on the upper promenade when checking the new furniture.
  const props = new QuayBatches()
  for (let i = profile.first; i < -27; i++) {
    riverfront(profile.at(i), i, props, existing)
    upperVisitors(profile.at(i), i, props, existing)
  }
  props.finish.dispose()
  const people = [...site.people, ...existing.filter((p) => p.z < 210)]
  const spots = people.map((p) => segments([p, ...(p.path ?? [])]))
  const route = segments([...course.points, course.points[0]])
  const contacts = site.root.children.filter((m) => !m.name.endsWith('Bodenkontakt'))
  for (const m of contacts) (m as Mesh).geometry.setDrawRange(0, Infinity)
  const approach = [...contacts, pavers]
  const quay = [...contacts, paving]
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 0.55)
  function below(p: XYZ, h: number, m: number) {
    ray.ray.origin.set(p.x, p.y + h + 0.38, p.z)
    const floors = m > 1130 ? contacts : m > 578 ? approach : quay
    const y = ray.intersectObjects(floors, false)[0]?.point.y ?? -Infinity
    return Math.max(y, ground(p.x, p.z)) - p.y - h
  }
  try {
    const speeds = groupSpeeds(
      site.people,
      site.people.map((_, i) => 1 + i * 0.01),
    )
    expect(speeds.filter((v, i) => i > 0 && v === speeds[i - 1]).length).toBeGreaterThanOrEqual(6)
    const space = { left: 0.32, right: 0.32, floor: 0.115, height: 1.98 }
    let line = Infinity,
      minPair = Infinity,
      vertical = 0
    const problems: string[] = []
    for (const [i, p] of people.entries()) {
      const pts = [p, ...(p.path ?? [])]
      const { x, y, z, heading } = p
      const seated = p.action === 'sit'
      const path = new Path(
        p.path ? pts : [p, { x: x - 0.045 * Math.sin(heading), y, z: z - 0.045 * Math.cos(heading) }],
        false,
      )
      const scan = passages(
        path,
        p.path
          ? space
          : { left: 0.25, right: 0.25, floor: seated ? 0.52 : 0.1, height: seated ? 1.5 : 1.88 },
      )
      const bounds = new Box3().setFromPoints(pts.map((q) => new Vector3().copy(q))).expandByScalar(2.5)
      const here = scan(site.root, (m) => !!m.geometry.boundingBox?.intersectsBox(bounds))
      for (const hit of here) problems.push(p.action + ' ' + i + ' ' + hit.name + ' ' + hit.metres)
      if (i >= site.people.length) continue
      const furniture = scan(
        road.root,
        (m) => m instanceof InstancedMesh && !!m.boundingSphere?.intersectsBox(bounds),
      )
      for (const hit of furniture) problems.push(p.action + ' ' + i + ' ' + hit.name + ' ' + hit.metres)
      for (const [j, { a: point, b: next }] of spots[i].entries()) {
        const { distance } = course.project(point)
        const m = course.length - distance
        if (m > 1300 || m < 110) problems.push('station ' + m)
        for (const { a, b } of route) {
          if (Math.abs(point.z - a.z) < 14) line = Math.min(line, closest(point, next, a, b))
        }
        const err = Math.abs(below(point, p.action === 'sit' ? 0.46 : 0, m))
        vertical = Math.max(vertical, err)
        if (err > 0.021)
          problems.push('height ' + i + ' ' + p.action + ' ' + Math.round(m) + ' ' + err.toFixed(3))
        for (let k = i + 1; k < spots.length; k++) {
          for (const { a, b } of spots[k]) {
            if (Math.abs(point.z - a.z) > 14) continue
            const d = closest(point, next, a, b)
            if (d < 0.76)
              problems.push('pair ' + i + '/' + j + ' ' + k + ' ' + Math.round(m) + ' ' + d.toFixed(3))
            minPair = Math.min(minPair, d)
          }
        }
      }
    }
    console.info({ line, minPair, vertical, problems })
    expect(problems).toEqual([])
    expect(line).toBeGreaterThan(3.2)
  } finally {
    paving.geometry.dispose()
    paving.material.dispose()
    road.dispose()
  }
}

function verify(course: Circuit, ground: Ground) {
  const site = createTonhallenufer(course, ground)
  try {
    const { body, camera, scan } = inspection(course)
    scan(site.root)
    expect(body).toEqual([])
    expect(camera).toEqual([])
    const clear = passages(course, { left: 3.26, right: 2.9, floor: -1, height: 6 })
    expect(clear(site.root)).toEqual([])
    budget(course, site)
    paths(course, ground, site)
  } finally {
    site.dispose()
  }
}

for (const id of ['city', 'north'] as const) {
  const c = circuits[id]
  const grid = id === 'city' ? rhine : north
  const file = join(process.env.STROM_ASSETS ?? 'public', 'terrain', grid.file)
  it(
    'keeps corridors, pedestrian routes and render budget on ' + id + ' fallback',
    () => {
      verify(c, relief(c).ground)
    },
    60000,
  )
  it.skipIf(!process.env.STROM_ASSETS && !existsSync(file))(
    'also clears ' + id + ' with DGM1',
    () => {
      const bytes = gunzipSync(readFileSync(file))
      expect(bytes.toString('ascii', 0, 4)).toBe('RHE1')
      const field = heightPlanes(grid.vertices, () => grid.stride)
      field.write(bytes.subarray(4, 4 + grid.vertices * 2))
      verify(c, groundSampler(field.heights, grid))
    },
    60000,
  )
}

it('keeps the existing piers and both live shipping lanes clear', () => {
  const course = circuits.city
  const site = createTonhallenufer(course, () => 4.3)
  try {
    const ship = site.root.getObjectByName('Hotelschiff') as Mesh
    for (const pier of landings(course.geography)) {
      for (const mesh of site.root.children as Mesh[]) {
        if (mesh.material instanceof Array || mesh.material.transparent) continue
        const point = new Vector3(pier.x, 1.46, pier.z)
        expect(mesh.geometry.boundingBox!.distanceToPoint(point)).toBeGreaterThan(50)
      }
    }
    for (const upstream of [false, true]) {
      const channel = fairway(course.geography, upstream)
      const points = Array.from({ length: Math.floor(channel.length / 4) }, (_, i) => ({
        ...channel.pose(i * 4, 110),
        y: 0,
      }))
      const scan = passages(new Path(points, false), { left: 16, right: 16, floor: -1, height: 14 })
      expect(scan(site.root)).toEqual([])
    }
    expect(ship.geometry.boundingBox!.min.y).toBeLessThan(0)
  } finally {
    site.dispose()
  }
})

it('shares materials, culls far away and releases each resource once', () => {
  const site = createTonhallenufer(circuits.city, () => 5)
  const group = new Group()
  group.add(site.root)
  const meshes = site.root.children as Mesh[]
  const materials = new Set(meshes.map((m) => m.material))
  expect(materials.size).toBe(2)
  const spies = meshes.map((m) => vi.spyOn(m.geometry, 'dispose'))
  for (const material of materials)
    if (!Array.isArray(material)) spies.push(vi.spyOn(material, 'dispose'))
  site.update(9400, 1032, 0)
  expect(meshes.every((m) => !m.visible)).toBe(true)
  site.dispose()
  site.dispose()
  expect(group.children).toHaveLength(0)
  for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1)
})
it('skips the separate long course', () => {
  const ground = vi.fn(() => 5)
  const site = createTonhallenufer(circuits.long, ground)
  expect(ground).not.toHaveBeenCalled()
  expect(site.root.children).toHaveLength(0)
  expect(site.people).toHaveLength(0)
  site.dispose()
})
