import { Frustum, Matrix4, Mesh, PerspectiveCamera, Scene, Vector3 } from 'three'
import { expect, it, vi } from 'vitest'
import { silhouettes } from '../flusslicht/silhouettes'
import { fairway } from '../riverlife/navigation'
import { circuits } from '../world/course'
import { relief } from '../world/fallback/relief'
import { rideCamera } from '../world/rideCamera'
import { createMarina } from './index'
import { afloat, harbour, site } from './layout'

const water = () => -2
const layout = harbour()
const boats = layout.flatMap((g) => g.boats)
const footprints = [
  ...boats.map((b) => ({ u: b.u, v: b.v, width: b.length, depth: b.beam })),
  ...layout.flatMap((g) => g.floats),
]

it('keeps clear of neighbouring berths including the unoccupied fingers', () => {
  expect(harbour()).toEqual(layout)
  expect(layout.flatMap((g) => g.piers)).toHaveLength(7)
  expect(boats).toHaveLength(48)
  expect(boats.filter((b) => b.kind === 'sloop').length).toBeGreaterThan(10)
  let gap = Infinity
  for (const [i, a] of footprints.entries())
    for (const b of footprints.slice(i + 1)) {
      const du = Math.abs(a.u - b.u) - (a.width + b.width) * 0.5
      const dv = Math.abs(a.v - b.v) - (a.depth + b.depth) * 0.5
      const separation = Math.max(du, dv)
      if (i < boats.length) gap = Math.min(gap, separation)
      else expect(separation).toBeGreaterThan(-1e-6)
    }
  expect(gap).toBeGreaterThan(0.55)
})

it.each(['city', 'north'] as const)('leaves the road and fallback clear on %s', (id) => {
  const course = circuits[id]
  const road = course.sections(1)
  for (const f of footprints) {
    const p = site(f.u, f.v)
    if (course.project(p).separation > Math.hypot(f.width, f.depth) / 2 + 12) continue
    for (const { x, z } of road) {
      const u = (x - p.x) * Math.sqrt(0.75) - (z - p.z) * 0.5
      const v = -(x - p.x) * 0.5 - (z - p.z) * Math.sqrt(0.75)
      const d = Math.hypot(
        Math.max(0, Math.abs(u) - f.width / 2),
        Math.max(0, Math.abs(v) - f.depth / 2),
      )
      if (d < 12) throw Error('Insufficient clearance ' + d)
    }
  }
  const stage = createMarina(course, relief(course).ground)
  stage.update(-806, 1419, 5)
  expect(stage.root.visible).toBe(false)
  expect(stage.root.children).toHaveLength(0)
  stage.dispose()
})

it('rejects dry interiors and missing soundings, and never surveys the long circuit', () => {
  const shoal = site(86.55, 29)
  expect(afloat(layout[1], (x, z) => (Math.hypot(x - shoal.x, z - shoal.z) < 1 ? 1 : -2))).toBe(false)
  for (const value of [0, NaN, 8])
    expect(createMarina(circuits.city, () => value).root.children).toHaveLength(0)
  const ground = vi.fn(water)
  expect(createMarina(circuits.long, ground).root.children).toHaveLength(0)
  expect(ground).not.toHaveBeenCalled()
})

it('stays clear of both shipping lanes even at the outermost berth', () => {
  for (const upstream of [true, false]) {
    const lane = fairway(circuits.city.geography, upstream)
    let gap = Infinity
    for (let i = 0; i < lane.length; i += 5) {
      const p = lane.pose(i, 110)
      for (const f of footprints) {
        const { x, z } = site(f.u, f.v)
        gap = Math.min(gap, Math.hypot(x - p.x, z - p.z) - Math.hypot(f.width, f.depth) / 2)
      }
    }
    expect(gap).toBeGreaterThan(80)
  }
})

it('culls per camera sector, keeps the rigs in the approach and reuses GPU buffers', () => {
  const course = circuits.city
  const stage = createMarina(course, water)
  const scene = new Scene()
  scene.add(stage.root)
  scene.updateMatrixWorld()
  const camera = new PerspectiveCamera(50, 16 / 9, 0.12, 4250)
  const frustum = new Frustum()
  const meshes = stage.root.children as Mesh[]
  const resources = new Set(meshes.flatMap((m) => [m.geometry, m.material].flat()))
  const released = vi.fn()
  for (const r of resources) r.addEventListener('dispose', released)
  expect(stage.root.visible).toBe(false)
  function shot(s: number) {
    const p = course.at(s)
    const { eye, target, fov } = rideCamera(course, s, 'chase')
    camera.position.copy(eye)
    camera.lookAt(target.x, target.y, target.z)
    camera.fov = fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    stage.update(p.x, p.z, s / 8)
    return meshes.filter((m) => m.visible && frustum.intersectsObject(m)).map((m) => m.name)
  }
  const outer = meshes.find((m) => m.name === 'Hafeneinfahrt')!
  const vertices = outer.geometry.attributes.position
  expect(shot(1300)).toContain('Hafenmeisterei')
  expect(outer.visible).toBe(true)
  expect(outer.geometry.drawRange.count).toBeLessThan(outer.geometry.index!.count)
  expect(shot(1545)).toContain('Hafeneinfahrt')
  expect(outer.geometry.drawRange.count).toBe(outer.geometry.index!.count)
  expect(outer.geometry.attributes.position).toBe(vertices)
  expect(shot(1655)).toContain('Rheinturm')
  expect(shot(1980)).toEqual([])
  expect(shot(3100)).toEqual([])
  expect(stage.root.visible).toBe(false)
  stage.dispose()
  stage.dispose()
  expect(released).toHaveBeenCalledTimes(resources.size)
  expect(stage.root.children).toHaveLength(0)
  expect(stage.root.parent).toBeNull()
})

it('bounds full geometry including a simultaneous Flusslicht capture', () => {
  const stage = createMarina(circuits.north, water)
  const scene = new Scene()
  scene.add(stage.root)
  scene.updateMatrixWorld()
  const centre = site(112, 25)
  stage.update(centre.x, centre.z, 3)
  const camera = new PerspectiveCamera(68, 16 / 9, 0.1, 1000)
  camera.position.set(centre.x, -12, centre.z + 246)
  camera.lookAt(centre.x, 2, centre.z)
  camera.updateMatrixWorld()
  const mirror = silhouettes(new Vector3(1, 1, 1).normalize())
  mirror.update(scene, camera)
  const direct = stage.root.children as Mesh[]
  const reflections = mirror.scene.children.slice(1).filter((m) => m.visible) as Mesh[]
  expect(reflections).toHaveLength(3)
  const all = [...direct, ...reflections]
  const triangles = all.reduce((t, m) => t + m.geometry.index!.count / 3, 0)
  expect(all.length).toBeLessThan(10)
  expect(triangles).toBeLessThan(100000)
  for (const mesh of direct) {
    const { position, moored, glazing } = mesh.geometry.attributes
    expect(position.array.every(Number.isFinite)).toBe(true)
    if (!moored) continue
    expect(glazing.array.some((v) => v === 1)).toBe(true)
    const ranges = new Map<number, [number, number]>()
    for (let i = 0; i < position.count; i++) {
      const phase = moored.getY(i)
      if (phase === 0) continue
      const [min, max] = ranges.get(phase) ?? [Infinity, -Infinity]
      const y = position.getY(i)
      ranges.set(phase, [Math.min(y, min), Math.max(y, max)])
    }
    expect(ranges.size).toBe(layout.find((g) => g.name === mesh.name)!.boats.length)
    for (const [min, max] of ranges.values()) {
      expect(min).toBeLessThan(-0.4)
      expect(max).toBeGreaterThan(1.3)
    }
  }
  mirror.dispose()
  stage.dispose()
})

it('locates guide lights on the mirrored pontoons and moves the two-master lights with the hull', () => {
  const stage = createMarina(circuits.city, water)
  const eye = site(185, 19)
  stage.update(eye.x, eye.z, 17)
  stage.setDusk(true)
  const lights = stage.reflectionLights
  const head = site(220.5 - (7.36 - 19.6 * 0.022), 35.2)
  const post = site(176 - 0.49, 12.5)
  function find(x: number, z: number) {
    for (let i = 0; i < lights.length; i += 6)
      if (Math.hypot(lights[i] - x, lights[i + 2] - z) < 0.12) return lights.slice(i, i + 6)
    throw Error('Missing light at the berth')
  }
  const mast = find(head.x, head.z)
  const dock = find(post.x, post.z)
  expect(mast[1]).toBeCloseTo(21.02, 1)
  expect(dock[1]).toBeCloseTo(1.37)
  stage.update(eye.x, eye.z, 19)
  expect(find(head.x, head.z)).not.toEqual(mast)
  expect(find(post.x, post.z)).toEqual(dock)
  stage.update(0, 0, 19)
  expect(lights.every((v) => v === 0)).toBe(true)
  stage.dispose()
  const dry = createMarina(circuits.city, () => 1)
  dry.setDusk(true)
  expect(dry.reflectionLights).toHaveLength(0)
  expect(dry.root.children).toHaveLength(0)
  dry.dispose()
})
