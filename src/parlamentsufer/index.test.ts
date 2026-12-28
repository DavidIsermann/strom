import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { inspection } from '../../tools/clearance/inspection'
import { passages } from '../../tools/clearance/passages'
import { createAmStrom } from '../am-strom'
import { groundSampler } from '../terrain/field'
import { north, rhine } from '../terrain/grid'
import { heightPlanes } from '../terrain/heightPlanes'
import { buildMesh } from '../terrain/mesh'
import { levelPromenade } from '../terrain/promenade'
import { circuits, type Circuit } from '../world/course'
import { relief } from '../world/fallback/relief'
import { mix, offset } from '../world/path'
import { rideCamera } from '../world/rideCamera'
import { steps } from './details'
import { createParlamentsufer } from './index'
import { banks, interpolate, reach, walkWidth, type Bank, type Ground } from './profile'

/** Height of the finished bank, ignoring kerbs, stones and furniture. */
function finished(a: Bank, b: Bank, t: number, d: number) {
  const height = (bank: Bank) => {
    if (d < bank.edge - walkWidth) return interpolate(bank.lawn, d)
    if (d < bank.edge) return bank.level
    return interpolate([...bank.pitch, ...bank.rubble.slice(1)], d)
  }
  return mix(height(a), height(b), t)
}

type Probe = { x: number; y: number; z: number; s: number; d: number }

function probes(course: Circuit, list: Bank[]) {
  const points: Probe[] = []
  for (let i = 1; i < list.length; i++) {
    const a = list[i - 1],
      b = list[i]
    if (a.strength < 1 || b.strength < 1) continue
    for (const t of [0, 0.5]) {
      const p = course.at(mix(a.p.distance, b.p.distance, t), 4.4)
      const from = a.lawn[0][0] + 0.2,
        to = a.rubble.at(-1)![0]
      for (let d = from; d < to; d += 0.4) {
        // Half a metre at the vertical wall is covered by the masonry itself.
        if (Math.abs(d - a.edge) < 0.5) continue
        // The head of the harbour mole starts here and rises out of the toe.
        if (d > 24 && Math.abs(p.distance - 1414) < 10) continue
        const y = finished(a, b, t, d)
        if (y > 0.05) points.push({ ...offset(p, d), y, s: p.distance, d })
      }
    }
  }
  return points
}

/** Rendered terrain above the bank, for the actual LOD mesh and its morph. */
function breakthroughs(mesh: ReturnType<typeof buildMesh>, points: Probe[], x: number, z: number) {
  mesh.update(x, z)
  const bins = new Map<number, Probe[]>()
  const key = (i: number, j: number) => i * 65536 + j
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const p of points) {
    const k = key(Math.floor(p.x / 4), Math.floor(p.z / 4))
    const bin = bins.get(k)
    if (bin) bin.push(p)
    else bins.set(k, [p])
    x0 = Math.min(x0, p.x)
    x1 = Math.max(x1, p.x)
    z0 = Math.min(z0, p.z)
    z1 = Math.max(z1, p.z)
  }
  const found: { excess: number; range: number; s: number; d: number }[] = []
  for (const chunk of mesh.root.children as Mesh[]) {
    const { position, terrainMorph } = chunk.geometry.attributes
    const index = chunk.geometry.index!
    const { start, count } = chunk.geometry.drawRange
    const vertex = (k: number) => {
      const i = index.getX(k)
      const vx = position.getX(i),
        vz = position.getZ(i),
        radius = terrainMorph.getX(i)
      const t = Math.min(1, Math.max(0, (Math.hypot(vx - x, vz - z) - radius + 6) / 6))
      const collapse = radius ? t * t * (3 - 2 * t) : 0
      return [vx, position.getY(i) + terrainMorph.getY(i) * 0.005 * collapse, vz]
    }
    for (let k = start; k < start + count; k += 3) {
      const a = vertex(k),
        b = vertex(k + 1),
        c = vertex(k + 2)
      const left = Math.max(x0, Math.min(a[0], b[0], c[0])),
        right = Math.min(x1, Math.max(a[0], b[0], c[0]))
      const top = Math.max(z0, Math.min(a[2], b[2], c[2])),
        bottom = Math.min(z1, Math.max(a[2], b[2], c[2]))
      if (left > right || top > bottom) continue
      const area = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])
      for (let i = Math.floor(left / 4); i <= Math.floor(right / 4); i++)
        for (let j = Math.floor(top / 4); j <= Math.floor(bottom / 4); j++)
          for (const p of bins.get(key(i, j)) ?? []) {
            const v = ((p.x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (p.z - a[2])) / area
            const w = ((b[0] - a[0]) * (p.z - a[2]) - (p.x - a[0]) * (b[2] - a[2])) / area
            if (v < 0 || w < 0 || v + w > 1) continue
            const excess = a[1] + v * (b[1] - a[1]) + w * (c[1] - a[1]) - p.y
            if (excess > 0) found.push({ excess, range: Math.hypot(p.x - x, p.z - z), s: p.s, d: p.d })
          }
    }
  }
  return found
}

/** Nearest open water along the camera's right-hand view, over the ground or
 * over the finished bank, whichever is higher. */
function shoreline(course: Circuit, list: Bank[], ground: Ground, s: number, own: boolean) {
  const { eye } = rideCamera(course, s, 'chase')
  const b = list.reduce((a, c) => (Math.abs(c.p.distance - s) < Math.abs(a.p.distance - s) ? c : a))
  let slope = Infinity
  for (let d = 3; d < 32; d += 0.25) {
    const q = offset(b.p, d)
    const land = ground(q.x, q.z)
    const y = own && d > b.lawn[0][0] ? Math.max(land, finished(b, b, 0, d)) : land
    slope = Math.min(slope, (eye.y - Math.max(0, y)) / (d + 0.58))
  }
  return eye.y / slope
}

function check(course: Circuit, ground: Ground, surveyed: boolean) {
  const list = banks(course, ground)
  expect(list[0].p.distance).toBe(reach.from)
  expect(list.at(-1)!.p.distance).toBeGreaterThanOrEqual(1400)
  for (const b of list) {
    const line = [...b.lawn, ...b.pitch, ...b.rubble.slice(1)]
    expect(line.every((p, i) => !i || p[0] >= line[i - 1][0])).toBe(true)
    expect(b.pitch[0][0]).toBe(b.edge)
    // Always runs out below the water, never as an edge hovering above it.
    expect(line.at(-1)![1]).toBeLessThan(-0.3)
  }
  const points = probes(course, list)
  expect(points.length).toBeGreaterThan(10000)
  const low = points
    .map((p) => ({ s: p.s, d: p.d, depth: ground(p.x, p.z) - p.y }))
    .filter((p) => p.depth > 0)
    .sort((a, b) => b.depth - a.depth)
  expect(low.slice(0, 5)).toEqual([])

  const stage = createParlamentsufer(course, ground)
  const amStrom = createAmStrom(course, ground)
  try {
    const { scan, body, camera } = inspection(course)
    scan(stage.root)
    expect(body).toEqual([])
    expect(camera).toEqual([])
    // Kerb to kerb, up to well above the head.
    expect(passages(course, { left: 2.35, right: 2.35, floor: -0.12, height: 5 })(stage.root)).toEqual(
      [],
    )

    const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
    const surfaces = (stage.root.children as Mesh[]).filter((m) => !(m instanceof InstancedMesh))
    const plain = surfaces.slice(0, 2)
    // The upper path ends in a flush threshold, not a floating five-centimetre kerb.
    for (const s of [1046.02, 1171.98]) {
      const q = offset(course.at(s, 4.4), 3.7)
      down.ray.origin.set(q.x, 40, q.z)
      const paving = down.intersectObject(plain[0])[0]
      expect(paving).toBeDefined()
      expect(paving.point.y - ground(q.x, q.z)).toBeLessThan(0.026)
    }
    const visitors = stage.people
    expect(visitors.some((p) => p.action === 'sit')).toBe(true)
    expect(visitors.some((p) => p.action === 'run')).toBe(true)
    expect(visitors.some((p) => p.action === 'walk')).toBe(true)
    for (const person of visitors) {
      for (const p of [person, ...(person.path ?? [])]) {
        down.ray.origin.set(p.x, 40, p.z)
        const surface = down.intersectObject(plain[0])[0]
        expect(surface, person.action).toBeDefined()
        const contact = person.action === 'sit' ? 0.46 : 0
        expect(Math.abs(surface.point.y - (p.y + contact)), person.action).toBeLessThan(0.014)
        expect(course.project(p).separation).toBeGreaterThan(3.1)
      }
    }
    for (const b of list) {
      if (b.strength < 1 || b.p.distance % 20) continue
      for (const d of [b.lawn[2][0], b.edge - 1.2, b.edge - 0.3, b.edge + 1, b.rubble[2][0]]) {
        const q = offset(b.p, d)
        down.ray.origin.set(q.x, 40, q.z)
        const hit = down.intersectObjects(plain)[0]
        // Front faces only. Reversed winding or a gap in the bank fails here.
        expect(hit, b.p.distance + ' m, ' + d).toBeDefined()
        expect(hit.face!.normal.y).toBeGreaterThan(0.3)
        expect(hit.point.y).toBeGreaterThan(ground(q.x, q.z))
      }
    }
    // Nothing on the rider's left, and a gap to the harbour furniture.
    for (const m of surfaces) {
      const p = m.geometry.attributes.position
      expect(p.array.every(Number.isFinite)).toBe(true)
      let right = Infinity,
        end = 0
      for (let i = 0; i < p.count; i += 7) {
        const at = course.project({ x: p.getX(i), z: p.getZ(i) })
        const a = course.at(at.distance)
        right = Math.min(right, (p.getZ(i) - a.z) * a.dx - (p.getX(i) - a.x) * a.dz)
        end = Math.max(end, at.distance)
      }
      expect(right, m.name).toBeGreaterThan(2.4)
      expect(end, m.name).toBeLessThan(1474)
    }
    amStrom.root.updateMatrixWorld()
    for (const m of amStrom.root.children as Mesh[]) {
      const p = m.geometry.attributes.position
      for (let i = 0; i < p.count; i += 11) {
        const at = course.project({ x: p.getX(i), z: p.getZ(i) })
        if (at.distance > 1474 || at.distance < 900 || at.separation > 35) continue
        // The harbour basin lies on the other side of the path.
        const a = course.at(at.distance)
        const right = (p.getZ(i) - a.z) * a.dx - (p.getX(i) - a.x) * a.dz
        expect(right, m.name + ' ' + at.distance).toBeLessThan(0)
      }
    }
    // Stones and tufts touch the bank, including their lowest point.
    const world = new Matrix4()
    for (const m of stage.root.children) {
      if (!(m instanceof InstancedMesh)) continue
      for (let i = 0; i < m.count; i += 9) {
        m.getMatrixAt(i, world)
        const e = world.elements
        down.ray.origin.set(e[12], 40, e[14])
        const hit = down.intersectObjects(plain)[0]
        expect(hit).toBeDefined()
        expect(e[13] - hit.point.y).toBeLessThan(0.25)
        expect(e[13] - hit.point.y).toBeGreaterThan(-0.5)
      }
    }
    // The bank may cost only a sliver of the nearest water.
    for (let s = 980; s <= 1370; s += 10) {
      const before = shoreline(course, list, ground, s, false),
        after = shoreline(course, list, ground, s, true)
      // The flat fallback has no crest that hid this strip before.
      expect(after, s + ' m').toBeLessThan((surveyed ? 1.16 : 1.3) * before + 6)
      if (s >= 1060) expect(after, s + ' m').toBeLessThan(75)
    }
    let calls = 0,
      triangles = 0
    for (let s = 0; s < course.length; s += 5) {
      const p = course.position(s)
      stage.update(p.x, p.z, 0)
      let n = 0,
        k = 0
      for (const m of stage.root.children as Mesh[]) {
        if (!m.visible) continue
        expect(m.castShadow).toBe(false)
        const size = (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3
        n += size * (m instanceof InstancedMesh ? m.count : 1)
        k++
      }
      calls = Math.max(calls, k)
      triangles = Math.max(triangles, n)
    }
    expect(calls).toBeLessThanOrEqual(8)
    expect(triangles).toBeLessThan(55000)
    expect(triangles).toBeGreaterThan(15000)
    const far = course.position(4600)
    stage.update(far.x, far.z, 0)
    expect(stage.root.children.some((m) => m.visible)).toBe(false)
    const flight = steps(course, ground, list)
    if (surveyed) expect(flight!.treads.length).toBeGreaterThan(8)
    else expect(flight).toBeUndefined()
  } finally {
    stage.dispose()
    amStrom.dispose()
  }
  return points
}

for (const id of ['city', 'north'] as const) {
  describe(id, () => {
    const course = circuits[id]
    const grid = id === 'city' ? rhine : north
    const file = join(process.env.STROM_ASSETS ?? 'public', 'terrain', grid.file)
    it('covers the fallback bank and keeps the ride clear', () => {
      check(course, relief(course).ground, false)
    }, 30000)
    it.skipIf(!existsSync(file))(
      'covers the DGM1 trough, also with the coarser terrain in the distance',
      () => {
        const bytes = gunzipSync(readFileSync(file))
        const field = heightPlanes(grid.vertices, () => grid.stride)
        field.write(bytes.subarray(4, 4 + grid.vertices * 2))
        levelPromenade(field.heights, grid, course.geography.route)
        const points = check(course, groundSampler(field.heights, grid), true)
        const mesh = buildMesh(field.heights, new MeshBasicMaterial(), grid, course.geography.route)
        try {
          for (const s of [700, 880, 1000, 1070, 1125, 1251, 1340, 1440, 1600]) {
            const p = course.position(s)
            const hits = breakthroughs(mesh, points, p.x, p.z).sort((a, b) => b.excess - a.excess)
            const within = (range: number) => hits.filter((h) => h.range < range)
            // Beyond 160 m single coarse triangles remain at the river's edge.
            // The depth offset of the materials deals with most of them.
            expect(within(80), s + ' m').toEqual([])
            expect(within(160)[0]?.excess ?? 0, s + ' m').toBeLessThan(0.25)
            expect(within(320).length / points.length, s + ' m').toBeLessThan(0.012)
          }
        } finally {
          mesh.dispose()
        }
      },
      60000,
    )
  })
}

it('stays away from other courses and from land without a river', () => {
  for (const [course, level] of [
    [circuits.long, -2],
    [circuits.havel, -2],
    [circuits.city, 8],
  ] as const) {
    const stage = createParlamentsufer(course, () => level)
    expect(stage.root.children).toHaveLength(0)
    stage.update(0, 0, 0)
    stage.dispose()
  }
})

it('releases every buffer, material and texture once', () => {
  const stage = createParlamentsufer(circuits.city, relief(circuits.city).ground)
  const scene = new Group().add(stage.root)
  const freed = vi.fn()
  const resources = new Set<Mesh['geometry'] | MeshBasicMaterial>()
  for (const m of stage.root.children as Mesh<Mesh['geometry'], MeshBasicMaterial>[]) {
    expect(m.material.userData.roadLight).toBe(true)
    resources.add(m.geometry).add(m.material)
  }
  for (const r of resources) (r as Mesh['geometry']).addEventListener('dispose', freed)
  stage.dispose()
  stage.dispose()
  stage.update(0, 0, 1)
  expect(freed).toHaveBeenCalledTimes(resources.size)
  expect(scene.children).toHaveLength(0)
  expect(stage.root.children).toHaveLength(0)
})
