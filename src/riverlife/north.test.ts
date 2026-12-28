import { describe, expect, it } from 'vitest'
import * as course from '../long-course'
import { Path } from '../world/path'
import { createRiverLife } from './index'
import { fairway } from './navigation'

describe('Schifffahrt auf der Uerdinger Runde', () => {
  it('keeps full-size hulls in separate lanes, clear of the shore and both bridge portals', () => {
    const banks = [new Path(course.westBank, false), new Path(course.eastBank, false)]
    const pylons = course.bridges.flatMap((b) => b.pylons)
    const up = fairway(course, true)
    const down = fairway(course, false)
    const axis = new Path(
      Array.from({ length: Math.floor(up.length / 8) }, (_, i) => ({ ...up.pose(i * 8, 110), y: 0 })),
      false,
    )
    let shore = Infinity,
      portal = Infinity,
      separation = Infinity
    for (const lane of [up, down]) {
      for (let s = 110; s < lane.length - 110; s += 16) {
        const { x, z, yaw } = lane.pose(s, 110)
        if (lane === down) separation = Math.min(separation, axis.project({ x, z }).separation)
        for (const dz of [-55, 0, 55]) {
          const p = { x: x + dz * Math.sin(yaw), z: z + dz * Math.cos(yaw) }
          for (const bank of banks) shore = Math.min(shore, bank.project(p).separation - 6)
          for (const pole of pylons)
            portal = Math.min(portal, Math.hypot(pole.x - p.x, pole.z - p.z) - 6)
        }
      }
    }
    expect(shore).toBeGreaterThan(43)
    expect(portal).toBeGreaterThan(51)
    expect(separation).toBeGreaterThan(48)
  })

  it('keeps the wrap at the end of the river outside the riders’ sight range', () => {
    const ships = createRiverLife(course)
    const lane = fairway(course, true)
    const route = new Path(course.route)
    const position = route.position(route.project(lane.pose(110, 110)).distance)
    let nearest = Infinity
    for (let t = 0; t < 400; t++) {
      ships.update(position.x, position.z, t)
      for (const boat of ships.root.children) {
        if (boat.visible)
          nearest = Math.min(nearest, Math.hypot(boat.position.x + 7620, boat.position.z + 15071))
      }
    }
    expect(nearest).toBeGreaterThan(200)
    ships.dispose()
  })

  it('provides regular freight passages and keeps both ferry crossings clear even after several hours', () => {
    const { root, update, dispose } = createRiverLife(course)
    expect(root.getObjectByName('Anleger')).toBeUndefined()
    const fleet = root.children
    expect(fleet.filter((obj) => /bulk|container/.test(obj.name)).length).toBeGreaterThan(
      fleet.length * 0.75,
    )
    for (const start of [0, 336 * 113]) {
      let passages = 0,
        closest = Infinity
      for (let t = 0; t < 336; t++) {
        update(-3025, -7550, start + t)
        for (const v of fleet) {
          if (!v.visible) continue
          const d = Math.hypot(v.position.x + 3025, v.position.z + 7550)
          if (d < 65) passages++
          if (t % 168 >= 66 && t % 168 < 161) closest = Math.min(closest, d)
        }
      }
      expect(passages).toBeGreaterThan(22)
      expect(closest).toBeGreaterThan(118)
    }
    dispose()
  })
})
