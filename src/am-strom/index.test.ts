import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Box3, Group, Mesh, Raycaster, Triangle, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { inspection } from '../../tools/clearance/inspection'
import { passages } from '../../tools/clearance/passages'
import { groundSampler } from '../terrain/field'
import { north, rhine } from '../terrain/grid'
import { heightPlanes } from '../terrain/heightPlanes'
import { circuits, type Circuit } from '../world/course'
import { relief } from '../world/fallback/relief'
import { offset } from '../world/path'
import { angle, harbour, origin, site } from '../marina/layout'
import type { Pedestrian } from '../promenade-people'
import { seat } from '../promenade-people/rig'
import { rideCamera } from '../world/rideCamera'
import { quays } from './quays'
import { createAmStrom } from './index'
import type { Ground } from './mesh'

const layout = harbour()
const boats = layout.flatMap((group) => group.boats)

// Do not just test wall vertices. A single long triangle can span several
// berths. Include half a metre around pontoons, bows, stays and fenders.
function checkBerths(walls: Mesh[]) {
  const boxes = layout
    .flatMap((group) => [...group.floats, ...group.boats])
    .map((f) => {
      const w = ('length' in f ? f.length : f.width) / 2 + 0.5
      const d = ('beam' in f ? f.beam : f.depth) / 2 + 0.5
      return new Box3(new Vector3(f.u - w, -0.65, f.v - d), new Vector3(f.u + w, 24, f.v + d))
    })
  const tri = new Triangle()
  const bounds = new Box3()
  for (const { geometry } of walls) {
    const p = geometry.attributes.position
    const index = geometry.index!
    function local(v: Vector3, i: number) {
      const j = index.getX(i)
      const dx = p.getX(j) - origin.x,
        dz = p.getZ(j) - origin.z
      v.set(dx * Math.cos(angle) - dz * 0.5, p.getY(j), -dx * 0.5 - dz * Math.cos(angle))
    }
    for (let i = 0; i < index.count; i += 3) {
      local(tri.a, i)
      local(tri.b, i + 1)
      local(tri.c, i + 2)
      bounds.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c)
      for (const box of boxes) {
        if (bounds.intersectsBox(box) && box.intersectsTriangle(tri))
          throw Error('Quay intrudes into berth ' + JSON.stringify({ box, tri }))
      }
    }
  }
}

function checkViews(course: Circuit, ground: Ground, walls: Mesh[]) {
  const ray = new Raycaster()
  for (const s of [1545, 1554, 1620, 1640, 1648, 1654, 1660, 1662, 1710]) {
    for (const view of ['wide', 'chase', 'cockpit', 'side'] as const) {
      const { eye, target, fov } = rideCamera(course, s, view)
      const yaw = Math.atan2(target.z - eye.z, target.x - eye.x)
      // Include a little extra headroom for the harbour camera pans.
      const pan = s === 1545 || s === 1648 ? Math.PI / 15 : 0
      const half = Math.atan((Math.tan((fov * Math.PI) / 360) * 16) / 9) + pan
      let clear = 0
      for (const boat of boats) {
        const { x, z } = site(boat.u, boat.v)
        if (Math.cos(yaw - Math.atan2(z - eye.z, x - eye.x)) < Math.cos(half)) continue
        ray.ray.origin.copy(eye)
        ray.ray.direction.set(x, 1.5, z).sub(ray.ray.origin)
        ray.far = ray.ray.direction.length()
        ray.ray.direction.normalize()
        // Only protect cabins that can already be seen over the DGM1 crest.
        const p = new Vector3()
        let visible = true
        for (let d = 0; d < ray.far; d += 0.08) {
          ray.ray.at(d, p)
          if (ground(p.x, p.z) > p.y) {
            visible = false
            break
          }
        }
        if (!visible) continue
        clear++
        expect(ray.intersectObjects(walls).length, s + ' ' + view + ' ' + boat.u + '/' + boat.v).toBe(0)
      }
      if (s === 1545 && view === 'wide') expect(clear).toBeGreaterThanOrEqual(10)
      if (s === 1620 && view === 'cockpit') expect(clear).toBeGreaterThanOrEqual(20)
    }
  }
}

function checkPeople(course: Circuit, people: Pedestrian[], meshes: Mesh[]) {
  const ray = new Raycaster()
  const down = new Vector3(0, -1, 0)
  // The promenade lights belong to world/road, outside this stage's mesh.
  const lights = course.distances
    .filter((d, i) => i % 8 === 2 && d > 1450 && d < 2150)
    .map((d) => offset(course.at(d, 4.4), -3.3))
  let clearance = Infinity
  const cafe = meshes.find((m) => m.name.includes('Terrasse'))!
  let guests = 0
  for (const person of people) {
    const { x, y, z, heading, action } = person
    // Reserve room for the full side camera sweep (2.8 + 0.18 m) and
    // 0.5 m around the upper body, including every walking segment.
    const path = [person, ...(person.path ?? [])]
    for (const [i, p] of path.entries()) {
      const a = path[i - 1] ?? p
      for (let k = 0; k <= 4; k++) {
        const t = k / 4
        const pos = { x: a.x + (p.x - a.x) * t, z: a.z + (p.z - a.z) * t }
        expect(course.project(pos).separation).toBeGreaterThan(3.48)
        for (const light of lights)
          clearance = Math.min(clearance, Math.hypot(pos.x - light.x, pos.z - light.z))
      }
    }
    if (action === 'walk') {
      // The first hit within this stage should be the path.
      for (const p of path) {
        ray.set(new Vector3(p.x, p.y + 1.85, p.z), down)
        ray.far = 2
        const hit = ray.intersectObjects(meshes)[0]
        expect(hit?.distance).toBeCloseTo(1.85, 1)
      }
    }
    if (action !== 'sit') continue
    ray.set(new Vector3(x, y + seat + 0.07, z), down)
    ray.far = 0.1
    const top = ray.intersectObjects(meshes)[0]
    expect(top?.distance).toBeCloseTo(0.07, 3)
    if (top.object !== cafe) continue
    guests++
    const forward = new Vector3(-Math.sin(heading), 0, -Math.cos(heading))
    // Table edge and unobstructed space for head / parasol post.
    ray.set(new Vector3(x, y + 0.705, z), forward)
    ray.far = 0.65
    expect(ray.intersectObject(cafe)[0]?.distance).toBeCloseTo(0.594, 2)
    for (const dx of [-0.28, 0, 0.28]) {
      ray.set(new Vector3(x + dx * forward.z, y + 1.49, z - dx * forward.x), down)
      ray.far = 0.88
      expect(ray.intersectObject(cafe)).toHaveLength(0)
    }
  }
  expect(clearance).toBeGreaterThan(0.65)
  expect(guests).toBe(8)
  expect(people.filter((p) => p.action === 'walk').length).toBeGreaterThanOrEqual(5)
}

function check(course: Circuit, ground: Ground, wet = false) {
  const stage = createAmStrom(course, ground)
  try {
    const { scan, body, camera } = inspection(course)
    scan(stage.root)
    expect(body).toEqual([])
    expect(camera).toEqual([])
    // The full kerb-to-kerb road, including the strip below the side camera.
    expect(passages(course, { left: 2.35, right: 2.35, floor: -0.6, height: 5 })(stage.root)).toEqual([])
    const meshes = stage.root.children.filter((m): m is Mesh => m instanceof Mesh)
    const walls = meshes.filter((m) => m.name.startsWith('Kaimauer'))
    expect(walls).toHaveLength(wet ? 2 : 0)
    for (const m of meshes) m.geometry.setDrawRange(0, Infinity)
    checkPeople(course, stage.people, meshes)
    if (wet) {
      checkBerths(walls)
      checkViews(course, ground, walls)
      expect(walls[0].material).toBe(walls[1].material)
      for (const wall of walls) {
        const { min } = wall.geometry.boundingBox!
        const sample = (distance: number) => {
          stage.update(min.x - distance, min.z, 0)
          expect(wall.castShadow).toBe(false)
          return wall.visible ? wall.geometry.drawRange.count : 0
        }
        expect(sample(0)).toBe(wall.geometry.index!.count)
        expect(sample(60)).toBeLessThan(sample(0))
        expect(sample(115)).toBeLessThan(sample(60))
        expect(sample(115)).toBeGreaterThan(0)
        expect(sample(180)).toBe(0)
      }
    }
    for (const mesh of meshes) {
      const positions = mesh.geometry.attributes.position
      expect(positions.array.every(Number.isFinite)).toBe(true)
      if (walls.includes(mesh)) {
        expect(mesh.geometry.boundingBox!.min.y).toBeLessThan(0)
        continue
      }
      let floor = Infinity
      for (let i = 0; i < positions.count; i++) {
        floor = Math.min(floor, ground(positions.getX(i), positions.getZ(i)))
      }
      expect(floor, mesh.name).toBeGreaterThan(0)
      expect(mesh.geometry.boundingBox!.min.y).toBeGreaterThan(0)
    }
    let peak = 0,
      calls = 0
    // Include a second submission of the entire mesh to the sun's shadow map.
    for (let s = 0; s < course.length; s += 1) {
      const p = course.position(s)
      stage.update(p.x, p.z, 0)
      let n = 0,
        k = 0
      for (const m of meshes)
        if (m.visible) {
          const passes = m.castShadow ? 2 : 1
          n += (passes * m.geometry.drawRange.count) / 3
          k += passes
        }
      peak = Math.max(peak, n)
      calls = Math.max(calls, k)
    }
    expect(calls).toBeLessThanOrEqual(wet ? 9 : 8)
    expect(peak).toBeLessThanOrEqual(85000)
    expect(peak).toBeGreaterThan(10000)
  } finally {
    stage.dispose()
  }
}

for (const id of ['city', 'north'] as const) {
  describe(id, () => {
    const course = circuits[id]
    const grid = id === 'city' ? rhine : north
    const file = join(process.env.STROM_ASSETS ?? 'public', 'terrain', grid.file)
    it('keeps the riding corridor and all four cameras clear on the fallback', () => {
      check(course, relief(course).ground)
    }, 30000)
    it.skipIf(!existsSync(file))(
      'also clears the local DGM1 surface',
      () => {
        // Same decoder as the live loader. No colour textures required for the tests.
        const bytes = gunzipSync(readFileSync(file))
        expect(bytes.toString('ascii', 0, 4)).toBe('RHE1')
        const field = heightPlanes(grid.vertices, () => grid.stride)
        field.write(bytes.subarray(4, 4 + grid.vertices * 2))
        check(course, groundSampler(field.heights, grid), true)
      },
      30000,
    )
  })
}

it('shares a material, culls far away and releases buffers once', () => {
  const stage = createAmStrom(circuits.city, () => 8)
  const scene = new Group()
  scene.add(stage.root)
  const meshes = stage.root.children as Mesh[]
  const material = meshes[0].material
  expect(meshes.every((m) => m.material === material && !m.visible)).toBe(true)
  const spies = meshes.map((m) => vi.spyOn(m.geometry, 'dispose'))
  if (!Array.isArray(material)) spies.push(vi.spyOn(material, 'dispose'))
  stage.dispose()
  stage.dispose()
  expect(scene.children).toHaveLength(0)
  expect(stage.root.children).toHaveLength(0)
  for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1)
})
it('skips missing basin data and open water with no land behind the quay', () => {
  for (const level of [NaN, 0, -2]) expect(quays(circuits.city, () => level)).toEqual([])
})

it('skips the separate long course', () => {
  const ground = vi.fn(() => 0)
  const stage = createAmStrom(circuits.long, ground)
  expect(stage.root.children).toHaveLength(0)
  expect(stage.people).toEqual([])
  expect(ground).not.toHaveBeenCalled()
  stage.dispose()
})
