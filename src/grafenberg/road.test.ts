import { Mesh, Raycaster, Vector3 } from 'three'
import { expect, it, vi } from 'vitest'
import { mapSound } from '../ambience/places'
import { surfaceAt } from '../grafenberg-course'
import { surfaces } from '../grafenberg-course/route.json'
import { offset } from '../world/path'
import { course, field } from './site.fixture'
import { createHillRoad } from './road'

vi.mock('../pack', () => ({ baseOnly: true }))

it('joins the deck approaches and keeps kerbs continuous through bends and driveways', () => {
  const road = createHillRoad(course, undefined, field.ground)
  const ray = new Raycaster()
  ray.ray.direction.set(0, -1, 0)
  for (const { from, to } of course.geography.spans)
    for (const s of [from - 0.15, to + 0.15])
      for (const side of [-3.6, 3.6]) {
        const p = offset(course.at(s, 3.8), side)
        ray.ray.origin.set(p.x, p.y + 1, p.z)
        const hit = ray.intersectObject(road.root)[0]
        expect(hit?.point.y).toBeCloseTo(p.y, 2)
      }

  // Every upright edge above the lane must meet its neighbour. A lowered
  // kerb has zero height at the shared vertex with the driveway.
  const ends = new Map<string, number>()
  const bend = course.at(5080)
  const right: Vector3[] = []
  for (const mesh of road.root.children) {
    if (!(mesh instanceof Mesh) || mesh.name !== 'Bordsteine') continue
    const positions = mesh.geometry.getAttribute('position')
    const point = (i: number) => new Vector3().fromBufferAttribute(positions, i)
    for (let i = 0; i < positions.count; i += 4)
      for (const j of [i, i + 2]) {
        const a = point(j),
          b = point(j + 1)
        if (a.x !== b.x || a.z !== b.z || a.y === b.y) continue
        const key = [a.x, Math.max(a.y, b.y), a.z].join()
        if (!ends.has(key) && Math.hypot(a.x - bend.x, a.z - bend.z) < 11) {
          const side = (a.z - bend.z) * bend.dx - (a.x - bend.x) * bend.dz
          if (side > 0) right.push(a)
        }
        ends.set(key, (ends.get(key) ?? 0) + 1)
      }
  }
  expect(ends.size).toBeGreaterThan(1000)
  expect([...ends.values()].every((n) => n === 2)).toBe(true)
  // The inside kerb in the right turn must never kink back to the left.
  expect(right.length).toBeGreaterThan(8)
  for (let i = 2; i < right.length; i++) {
    const a = right[i - 2],
      b = right[i - 1],
      c = right[i]
    expect((b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x)).toBeGreaterThan(0)
  }
  road.dispose()
})

it('changes material at the same stations as the tyres and carries crossings to the flush edges', () => {
  const road = createHillRoad(course, undefined, field.ground)
  const sound = mapSound(course)
  const ray = new Raycaster()
  ray.ray.direction.set(0, -1, 0)
  const ground = road.root.children.filter((m) => ['Asphalt', 'Pflaster', 'Bankett'].includes(m.name))
  function material(s: number, side: number) {
    const p = offset(course.ride(s, 3.8), side)
    ray.ray.origin.set(p.x, p.y + 1, p.z)
    return ray.intersectObjects(ground)[0]?.object.name
  }
  for (const [index] of surfaces.slice(1)) {
    for (const delta of [-0.02, 0.02]) {
      const s = course.distances[index] + delta
      const kind = surfaceAt(s)
      expect(material(s, 0.05), String(s)).toBe(
        { paving: 'Pflaster', asphalt: 'Asphalt', gravel: 'Bankett' }[kind],
      )
      expect(sound(s, 7, 42).paving).toBe({ paving: 0.65, asphalt: 0, gravel: 0.28 }[kind])
    }
  }

  // Islands and short entrances on Grafenberger Allee, at Gerresheim,
  // Knittkuhl and on the way back to the ARAG tower.
  for (const s of [3354, 3630, 3638, 3647, 7920, 9212, 14476.8, 21993, 21995])
    for (const side of [-3, 3]) expect(material(s, side), [s, side].join()).toBe('Pflaster')
  for (const s of [3368, 7924, 8004, 9205, 9217, 21999])
    for (const side of [-3, 3]) expect(material(s, side), [s, side].join()).toBe('Asphalt')
  // Adjacent carriageways at the two tram stops stay separate.
  for (const s of [8420, 8665, 8700, 11478]) {
    expect(material(s, -3)).toBe('Asphalt')
    expect(material(s, 3)).toBe('Pflaster')
  }
  road.dispose()
})
