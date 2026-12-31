import {
  Box3,
  Raycaster,
  Vector3,
  Frustum,
  InstancedMesh,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Texture,
  TextureLoader,
  type Object3D,
} from 'three'
import { expect, it, vi } from 'vitest'
import { circuits } from '../../world/course'
import { rideCamera } from '../../world/rideCamera'
import type { XYZ } from '../../world/path'
import { sweep } from '../../../tools/encounters/sweep'
import { cars as models } from '../../eichkamp/coachwork'
import { createMotion } from '../../promenade-people/motion'
import { createField } from '../lakeField'
import { createLakeRoad } from '../lakeRoad'
import grid from '../lake-relief.json'
import { water } from '../lakes.json'
import { groundLevel, pavedLevel } from './ground'
import { passers, roadside, strollers } from '.'
import { parking, parked } from './parking'
import { crossSection } from './lanes'
import { openings, crossings, profiles } from './sites.json'

const course = circuits.seentour
const ground = groundLevel(createField(course, grid, water))

it('reserves the training strip and opens kerbs only on the mapped side', () => {
  for (const [s] of profiles)
    for (const offset of [-6, -1, 0, 1, 6]) {
      const { left, right } = crossSection((s + offset + course.length) % course.length)
      for (const { lane, rim } of [left, right]) {
        expect(lane).toBeGreaterThanOrEqual(2)
        expect(rim).toBeGreaterThanOrEqual(lane)
        expect(rim).toBeLessThanOrEqual(4.65)
      }
    }
  for (const [side, a, b] of openings) {
    const edge = crossSection((a + b) / 2)[side === 1 ? 'right' : 'left']
    expect(edge.rim - edge.lane).toBeCloseTo(0)
  }
  for (const [a, b] of crossings) expect(crossSection((a + b) / 2).crossing).toBe(true)
  expect(crossSection(9920).marked).toBe(false)
  expect(crossSection(9945).marked).toBe(true)
  expect(crossSection(9720).marked).toBe(false)
  expect(crossSection(2340).left.kerb).toBe(false)
  expect(crossSection(2340).right.kerb).toBe(true)
  expect(crossSection(0)).toEqual(crossSection(course.length))
})

it('keeps walkers, seated guests and the complete parking rows off the course', () => {
  const vehicles = parked(pavedLevel(ground))
  const people = passers(course, ground)
  expect(vehicles.length).toBeGreaterThan(100)
  expect(people.length).toBeGreaterThan(85)
  sweep(course, (test) => {
    const body = new Box3(new Vector3(-1.05, -0.08, -2.55), new Vector3(1.05, 2.3, 2.55))
    for (const { pose } of vehicles) test.place('Parked car', pose.matrix, body)
    for (const person of people) {
      let last: XYZ = person
      for (const next of person.path ?? [person]) {
        test.walk(person.action, last, next, 1.05, 2.2)
        last = next
      }
    }
  })
  let tyre = 0,
    gap = Infinity,
    separation = Infinity
  for (const [i, c] of vehicles.entries()) {
    tyre = Math.max(tyre, ...c.pose.travel.toArray().map(Math.abs))
    expect(course.project(c).separation).toBeGreaterThan(6)
    for (const other of vehicles.slice(i + 1))
      separation = Math.min(separation, Math.hypot(c.x - other.x, c.z - other.z))
  }
  for (const person of people) {
    const sample = createMotion(person, person.action === 'run' ? 2.8 : 1.35)
    for (let t = 0; t < 45; t += person.path ? 0.65 : 60) {
      const p = sample(t)
      gap = Math.min(gap, course.project(p).separation)
      for (const car of vehicles) separation = Math.min(separation, Math.hypot(p.x - car.x, p.z - car.z))
    }
  }
  console.info({ tyre, gap, separation })
  expect(tyre).toBeLessThan(0.12)
  expect(gap).toBeGreaterThan(3.5)
  expect(separation).toBeGreaterThan(1.8)
}, 30000)

function frustum(s: number) {
  const { eye, target, fov } = rideCamera(course, s, 'chase', false, course.at(s, 3.8))
  const camera = new PerspectiveCamera(fov + 6, 16 / 9, 0.1, 5000)
  camera.position.copy(eye)
  camera.lookAt(target.x, target.y, target.z)
  camera.updateMatrixWorld()
  return new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  )
}

/** Draw calls and triangles of one frame. Instances behind the camera still count. */
function cost(root: Object3D, view: Frustum) {
  let calls = 0,
    triangles = 0,
    shadows = 0
  root.traverseVisible((node) => {
    if (!(node instanceof Mesh)) return
    const { index, drawRange, attributes } = node.geometry
    const all = index?.count ?? attributes.position.count
    const n = Math.min(drawRange.count, all - drawRange.start)
    const copies = node instanceof InstancedMesh ? node.count : (node.geometry.instanceCount ?? 1)
    const instances = Number.isFinite(copies) ? copies : 1
    if (!n || !instances) return
    if (node.castShadow) shadows++
    if (node.frustumCulled && !view.intersectsObject(node)) return
    calls++
    triangles += (n / 3) * instances
  })
  return { calls, triangles, shadows }
}

it('stays within the Haxterberg street-life budget in the chase camera', () => {
  const context = new Proxy({}, { get: () => () => {}, set: () => true })
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
  const stages = [roadside(course, ground), parking(pavedLevel(ground)), strollers(course, ground)]
  try {
    const paving = stages[0].root.children.filter((child) => child.name.startsWith('Vorplätze'))
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
    let error = 0,
      misses = 0
    const level = pavedLevel(ground)
    for (const { model, pose } of parked(level)) {
      const { track, axle } = models[model]
      for (const u of [-track, track])
        for (const v of [-axle, axle]) {
          const { x, z } = new Vector3(u, 0, v).applyMatrix4(pose.matrix)
          ray.ray.origin.set(x, 100, z)
          const hit = ray.intersectObjects(paving, false)[0]
          if (!hit) misses++
          else error = Math.max(error, Math.abs(hit.point.y - level(x, z)))
        }
    }
    console.info({ error, misses })
    expect(misses).toBe(0)
    expect(error).toBeLessThan(0.06)
    let maxCalls = 0,
      peak = 0,
      station = 0
    for (let s = 0; s < course.length; s += 20) {
      const p = course.at(s),
        view = frustum(s)
      let calls = 0,
        triangles = 0
      for (const stage of stages) {
        stage.update(p.x, p.z, s / 8)
        const c = cost(stage.root, view)
        calls += c.calls
        triangles += c.triangles
      }
      maxCalls = Math.max(maxCalls, calls)
      if (triangles > peak) {
        peak = triangles
        station = s
      }
    }
    console.info({ maxCalls, peak, station })
    expect(maxCalls).toBeLessThanOrEqual(25)
    expect(peak).toBeLessThan(120000)
  } finally {
    for (const stage of stages) stage.dispose()
    vi.unstubAllGlobals()
  }
}, 60000)

it('keeps the Seentour road visible under the rider while culling distant sections', () => {
  const loader = vi
    .spyOn(TextureLoader.prototype, 'load')
    .mockImplementation(() => new Texture<HTMLImageElement>())
  const stage = createLakeRoad(course)
  try {
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0.9, 1.1)
    let calls = 0,
      triangles = 0,
      samples = 0
    for (let s = 0; s < course.length; s += 20) {
      const p = course.at(s)
      stage.update(p.x, p.z)
      const frame = cost(stage.root, frustum(s))
      calls += frame.calls
      triangles += frame.triangles
      samples++
      ray.ray.origin.set(p.x, p.y + 1, p.z)
      const visible = stage.root.children.filter((child) => child.visible)
      expect(ray.intersectObjects(visible, false).length, `road at ${s} m`).toBeGreaterThan(0)
    }
    expect(calls / samples).toBeLessThan(18)
    expect(triangles / samples).toBeLessThan(30000)
  } finally {
    stage.dispose()
    loader.mockRestore()
  }
}, 30000)
