import { type Mesh, PerspectiveCamera, Vector3 } from 'three'
import { afterAll, expect, it } from 'vitest'
import { circuits } from '../world/course'
import { rideCamera, type CameraView } from '../world/rideCamera'
import { Builder, fabric } from './fabric'
import { createOldTowns, exclusions } from './index'
import { inscribe, setback, site } from './milestone'

const course = circuits.long
const at = 26196.5
const towns = createOldTowns(course.geography, () => 4.2)
const mesh = towns.root.children.find((m) => m.name.includes('Myriameterstein')) as Mesh
afterAll(() => towns.dispose())

const here = course.at(at)
/** Metres right of and ahead of the rider at the stone. */
function local(p: Vector3) {
  const x = p.x - here.x,
    z = p.z - here.z
  return { side: x * -here.dz + z * here.dx, ahead: x * here.dx + z * here.dz }
}
function vertices(test: (side: number, ahead: number) => boolean) {
  const { position } = mesh.geometry.attributes
  return Array.from({ length: position.count }, (_, i) =>
    new Vector3().fromBufferAttribute(position, i),
  ).filter((p) => {
    const { side, ahead } = local(p)
    return test(side, ahead)
  })
}
const stone = vertices((side, ahead) => Math.abs(ahead) < 0.9 && side > -4)

it('stands beside the mapped point with the documented setback', () => {
  const box = stone.map(local)
  const inner = Math.max(...box.map((p) => p.side))
  expect(inner).toBeCloseTo(-setback.stone + 0.305, 1)
  const centre = new Vector3()
  for (const p of stone) centre.addScaledVector(p, 1 / stone.length)
  expect(Math.hypot(centre.x - site.x, centre.z - site.z)).toBeLessThan(1.6)
  const top = Math.max(...stone.map((p) => p.y)) - 4.2
  expect(top).toBeGreaterThan(1.1)
  expect(top).toBeLessThan(1.2)
})

it('leaves 3 m beside the riding line and 35 cm beside every riding camera', () => {
  const points = vertices(() => true)
  expect(points.length).toBeGreaterThan(1000)
  let road = Infinity,
    lens = Infinity
  for (let s = at - 45; s < at + 45; s += 0.25) {
    const p = course.at(s)
    const eyes = (['chase', 'side', 'cockpit', 'wide'] as CameraView[]).map(
      (view) => rideCamera(course, s, view).eye,
    )
    for (const v of points) {
      road = Math.min(road, Math.hypot(v.x - p.x, v.z - p.z))
      for (const eye of eyes) lens = Math.min(lens, Math.hypot(v.x - eye.x, v.z - eye.z))
    }
  }
  expect(road).toBeGreaterThan(3)
  expect(lens).toBeGreaterThan(0.35)
})

it('stays recognisable in the 1080p chase view for several seconds', () => {
  const project = (s: number) => {
    const { eye, target, fov } = rideCamera(course, s, 'chase')
    const camera = new PerspectiveCamera(fov, 16 / 9, 0.1, 500)
    camera.position.set(eye.x, eye.y, eye.z)
    camera.lookAt(target.x, target.y, target.z)
    camera.updateMatrixWorld()
    // The plinth continues below the ground. Measure from the grass upwards.
    const screen = stone.map((p) => new Vector3(p.x, Math.max(4.2, p.y), p.z).project(camera))
    const y = screen.map((p) => p.y)
    return {
      height: (Math.max(...y) - Math.min(...y)) * 540,
      inside: screen.every((p) => Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1),
    }
  }
  for (const [ahead, pixels] of [
    [40, 25],
    [20, 50],
    [10, 85],
    [5, 125],
  ]) {
    const { height, inside } = project(at - ahead)
    expect(inside, `${ahead} m`).toBe(true)
    expect(height, `${ahead} m`).toBeGreaterThan(pixels)
  }
})

it('reads from the path, with Basel ahead of Rotterdam on the upright block', () => {
  const m = new Builder()
  inscribe(m, '590,000 K.M.', 1, 0, 0.408, 0.066)
  const { geometry } = m.build()
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox!
  expect(max.x - min.x).toBeCloseTo(0.408, 1)
  expect(min.y).toBeGreaterThan(0.99)
  expect(max.y).toBeLessThan(1.072)
  geometry.dispose()
  // Only the carved lines are this dark. Two faces, 422 strokes.
  const { color, position } = mesh.geometry.attributes
  const lines: Vector3[] = []
  for (let i = 0; i < color.count; i++)
    if (color.getX(i) < 0.07) lines.push(new Vector3().fromBufferAttribute(position, i))
  const west = lines.filter((p) => local(p).side > -setback.stone + 0.24)
  expect(west.length).toBeGreaterThan(900)
  expect(lines.length - west.length).toBeGreaterThan(600)
  const ends = stone.map((p) => local(p).ahead)
  const middle = (Math.min(...ends) + Math.max(...ends)) / 2
  for (const p of west) expect(Math.abs(local(p).ahead - middle)).toBeLessThan(0.23)
  for (const p of lines) {
    expect(p.y - 4.2).toBeGreaterThan(0.59)
    expect(p.y - 4.2).toBeLessThan(1.06)
  }
})

it('takes the grain from a joint-free patch of the masonry texture', () => {
  const { material, map } = fabric()
  const pixels = map.image.data as Uint8Array
  let low = 255,
    high = 0
  for (const u of [-0.305, 0, 0.305])
    for (const v of [-0.4, 0.35, 1.16]) {
      const x = Math.floor((0.0625 + u * 0.141) * 256),
        y = Math.floor((0.0332 + (v - 0.35) * 0.023) * 256)
      const value = pixels[(y * 256 + x) * 4 + 2]
      low = Math.min(low, value)
      high = Math.max(high, value)
    }
  expect(low).toBeGreaterThan(125)
  expect(high - low).toBeLessThan(60)
  material.dispose()
  map.dispose()
})

it('draws only near Wittlaer and leaves the vegetation filter alone', () => {
  const visible = (s: number) => {
    const p = course.at(s)
    towns.update(p.x, p.z, 0)
    return mesh.visible ? mesh.geometry.drawRange.count / 3 : 0
  }
  expect(visible(at - 400)).toBe(0)
  expect(visible(at + 400)).toBe(0)
  const [near, mid, far] = [visible(at), visible(at - 80), visible(at - 200)]
  expect(near).toBeLessThan(2600)
  expect(mid).toBeLessThan(600)
  expect(far).toBeGreaterThan(0)
  expect(exclusions.some((e) => Math.hypot(e.x - site.x, e.z - site.z) < e.radius + 5)).toBe(false)
})
