import { Mesh, Raycaster, Triangle, Vector3 } from 'three'
import { expect, it, vi } from 'vitest'
import { offset } from '../world/path'
import { createHillRoad } from './road'
import { course, field } from './site.fixture'
import { streets } from './sites.json'
import { district } from './town'

vi.mock('../pack', () => ({ baseOnly: true }))

it('joins the four arms and marks the oblique crossings at the top of Bergische Landstraße', async () => {
  const road = createHillRoad(course, undefined, field.ground)
  const town = await district(field, async () => {}, { buildings: [], streets }, road)
  const ray = new Raycaster()
  ray.ray.direction.set(0, -1, 0)
  const p = course.at(13345)
  town.update(p.x, p.z)
  const centre = new Vector3(p.x, p.y, p.z)
  const meshes = [...road.root.children, ...town.root.children].filter(
    (m): m is Mesh =>
      m instanceof Mesh && m.visible && m.geometry.boundingSphere.distanceToPoint(centre) < 70,
  )
  const hits = (x: number, z: number) => {
    ray.ray.origin.set(x, 130, z)
    return ray.intersectObjects(meshes)
  }
  // Survey control points between the original OSM ribbons, including
  // both turning lanes and the bus pocket west of the first crossing.
  for (const [x, z] of [
    [7496.83, -3140.68],
    [7510.07, -3143.56],
    [7524.69, -3150.32],
    [7538.07, -3154.21],
    [7542.31, -3157.17],
    [7531.75, -3165.53],
    [7532.39, -3131.87],
    [7520.42, -3165.7],
  ])
    expect(hits(x, z)[0]?.object.name, [x, z].join()).toBe('Knittkuhler Straße · Asphalt')
  // The three refuges and the first dash of each side of the six crossings.
  for (const [x, z] of [
    [7522.63, -3158.43],
    [7529.11, -3164.79],
    [7537.68, -3161.87],
  ])
    expect(hits(x, z)[0]?.object.name, [x, z].join()).toBe('Knittkuhler Straße · Inseln')
  for (const [x, z] of [
    [7515.933, -3137.743],
    [7519.74, -3138.537],
    [7513.169, -3157.374],
    [7515.259, -3159.935],
    [7524.129, -3158.358],
    [7523.726, -3155.011],
    [7521.736, -3137.444],
    [7524.475, -3134.856],
    [7539.491, -3158.586],
    [7543.122, -3159.691],
    [7540.212, -3164.76],
    [7543.773, -3162.528],
  ])
    expect(hits(x, z)[0]?.object.name, [x, z].join()).toBe('Knittkuhler Straße · Markierungen')
  for (let s = 13333; s < 13389; s += 1) {
    const a = course.ride(s, 3.8)
    for (const side of [-1.95, 0, 1.95]) {
      const q = offset(a, side)
      const top = hits(q.x, q.z)[0]
      expect(Math.abs(top.point.y - a.y), [s, side].join()).toBeLessThan(0.013)
      expect(top.object.name, [s, side].join()).toMatch(/Asphalt|Knittkuhler Straße · Markierungen/)
    }
  }
  // Project through the actual meshes, including the path ribbons underneath.
  // Sample every fifth triangle, skipping tiny slivers at grid corners.
  const parts = meshes.filter((m) => m.name.startsWith('Knittkuhler Straße'))
  const paint = parts.find((m) => m.name.endsWith('Markierungen'))!
  const {
    index,
    attributes: { position },
  } = paint.geometry
  const tri = new Triangle(),
    q = new Vector3()
  const layers = meshes.filter((m) => m !== paint)
  let low = Infinity,
    high = -Infinity
  for (let i = 0; i < index!.count; i += 15) {
    tri.setFromAttributeAndIndices(position, index!.getX(i), index!.getX(i + 1), index!.getX(i + 2))
    if (tri.getArea() < 0.00001) continue
    tri.getMidpoint(q)
    ray.ray.origin.set(q.x, 130, q.z)
    const below = ray.intersectObjects(layers)[0]
    expect(below?.object.name, [q.x, q.z].join()).toMatch(/Asphalt$/)
    const h = q.y - below.point.y
    low = Math.min(low, h)
    high = Math.max(high, h)
  }
  expect(parts).toHaveLength(3)
  expect(low).toBeGreaterThan(0.007)
  expect(high).toBeLessThan(0.016)
  town.update(-2000, -5000)
  expect(parts.every((m) => !m.visible)).toBe(true)
  town.dispose()
  road.dispose()
}, 15000)
