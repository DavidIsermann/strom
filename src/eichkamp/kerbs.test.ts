import { expect, it } from 'vitest'
import { groundFor } from '../../tools/encounters/ground'
import { circuits } from '../world/course'
import { havelSites } from '../world/havelSites'
import type { XYZ } from '../world/path'
import { crossings } from './footprint'
import { lampKerbs } from './kerbs'
import { data, streetLevel, track } from './pavement'
import streets from './streets.json'

function covers(p: XYZ, a: XYZ, b: XYZ, c: XYZ) {
  function side(u: XYZ, v: XYZ) {
    return (p.x - u.x) * (v.z - u.z) - (p.z - u.z) * (v.x - u.x)
  }
  const x = side(a, b),
    y = side(b, c),
    z = side(c, a)
  return Math.min(x, y, z) >= -1e-8 || Math.max(x, y, z) <= 1e-8
}

it('sets street lamps on raised paving clear of the rider and the passing vehicles', async () => {
  const course = circuits.havel
  const ground = await groundFor(course)
  const { lights } = havelSites(course, ground)
  const asphalt = crossings(data.asphalt)
  const posts = lights.filter((p) => asphalt(p.x, p.z))
  const level = streetLevel(course, ground)
  expect(posts.length).toBeGreaterThan(60)
  const uncovered = new Set(posts)
  const lanes = streets.paths.map(track)
  let traffic = Infinity,
    clearance = Infinity,
    parked = Infinity,
    faces = 0
  lampKerbs(posts, course, level, (a, b, c, d, kind) => {
    faces++
    if (kind !== 4) {
      for (const post of uncovered) {
        if (covers(post, a, b, c) || covers(post, a, c, d)) uncovered.delete(post)
      }
      return
    }
    for (const v of [a, b]) {
      const { distance: s, separation } = course.project(v)
      const { dx, dz, x, z } = course.at(s, 4)
      const r = (v.z - z) * dx - (v.x - x) * dz
      clearance = Math.min(clearance, separation - (r > 0 ? 2.33 : 3.83))
      for (const [i, lane] of lanes.entries()) {
        traffic = Math.min(traffic, lane.project(v).separation - [5.05, 3.54, 2.1, 2.1][i])
      }
      for (const [at, lateral] of streets.spaces) {
        if (Math.abs(s - at) > 8) continue
        parked = Math.min(
          parked,
          Math.hypot(Math.max(0, Math.abs(s - at) - 2.51), Math.max(0, Math.abs(r - lateral) - 1.04)),
        )
      }
    }
  })
  expect([...uncovered]).toEqual([])
  expect(traffic).toBeGreaterThan(0.1)
  expect(clearance).toBeGreaterThan(0)
  expect(parked).toBeGreaterThan(0.01)
  expect(faces).toBeLessThan(7000)
}, 15000)
