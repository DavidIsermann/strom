import { Mesh, Raycaster } from 'three'
import { expect, it, vi } from 'vitest'
import { offset } from '../world/path'
import { createHillRoad } from './road'
import { course, field } from './site.fixture'

vi.mock('../pack', () => ({ baseOnly: true }))

it('separates the uphill path from the B7 and lowers its kerb at real driveways', () => {
  const road = createHillRoad(course, undefined, field.ground)
  const ray = new Raycaster()
  ray.ray.direction.set(0, -1, 0)
  const surfaces = road.root.children.filter(
    (m): m is Mesh =>
      m instanceof Mesh && ['Asphalt', 'Bordsteine', 'Radfurt', 'Bankett'].includes(m.name),
  )
  function probe(s: number, lateral: number) {
    const p = offset(course.at(s, 3.8), lateral)
    ray.ray.origin.set(p.x, p.y + 1, p.z)
    const hit = ray.intersectObjects(surfaces)[0]
    return { name: hit?.object.name, height: hit?.point.y - p.y }
  }
  // Also probe between the long false openings, where the old verge
  // appeared and disappeared as the two mapped lines drifted apart.
  for (const [from, to] of [
    [10780, 11130],
    [11700, 12240],
  ]) {
    for (let s = from; s <= to; s += 5) {
      expect(probe(s, -2.08).name, String(s)).toBe('Bordsteine')
      expect(probe(s, -3).name, String(s)).toBe('Asphalt')
      for (const side of [-1.95, 1.95]) {
        const path = probe(s, side)
        expect(path.name, [s, side].join()).toBe('Asphalt')
        expect(Math.abs(path.height)).toBeLessThan(0.005)
      }
    }
  }
  for (const s of [10844, 11068, 11720, 11930, 12150])
    expect(probe(s, -2.1).height - probe(s, -2.3).height, String(s)).toBeGreaterThan(0.025)
  for (const s of [11729, 11808, 11935, 12018, 12039, 12116, 12231])
    expect(Math.abs(probe(s, -2.1).height - probe(s, -2.3).height), String(s)).toBeLessThan(0.012)
  // The gutter returns to the ordinary gravel crossfall without a step.
  for (const s of [10720, 11156, 11684, 12261]) {
    const before = probe(s - 1, -2.4)
    const after = probe(s + 1, -2.4)
    expect(Math.abs(after.height - before.height), String(s)).toBeLessThan(0.012)
  }
  for (const s of [11450.2, 11455, 11459.8]) {
    expect(probe(s, -0.65).name).toBe('Radfurt')
    expect(probe(s, -2.08).name).toBe('Asphalt')
  }
  road.dispose()
}, 15000)
