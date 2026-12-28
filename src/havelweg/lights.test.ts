import { describe, it, expect } from 'vitest'
import { Mesh } from 'three'
import { circuits } from '../world/course'
import { spans, underpasses } from '../havel-course'
import { lightsAlong, createHavelLights } from './lights'
import { sites } from './sites'

describe('Öffentliche Beleuchtung', () => {
  const course = circuits.havel
  const ground = () => 12
  const poles = lightsAlong(
    course,
    (x, z) => course.position(course.project({ x, z }).distance).y,
    [],
    [],
  )

  it('uses the Berlin register and leaves the forest, bridge decks and cycle track unobstructed', () => {
    expect(sites.length).toBeGreaterThan(300)
    expect(poles.length).toBeGreaterThan(200)
    let clearance = Infinity
    for (const light of poles) {
      const fix = course.project(light)
      clearance = Math.min(clearance, fix.separation)
      expect(light.station < 400 || light.station > 13500).toBe(true)
      for (const span of [...spans, ...underpasses]) {
        expect(light.station < span.from - 15 || light.station > span.to + 15).toBe(true)
      }
    }
    expect(clearance).toBeGreaterThan(3.3)
  })
  it('honours cutouts in both the position register and the actual road network', () => {
    const closed = lightsAlong(course, ground, [{ x: 0, z: 0, radius: 15000 }], [])
    expect(closed).toHaveLength(0)
    expect(lightsAlong(course, ground, [], [{ path: course, clearance: 25 }])).toHaveLength(0)
    expect(lightsAlong(course, () => -1, [], [])).toHaveLength(0)
  })
  it('batches the lanterns and keeps the distant lenses fed while changing light', () => {
    const stage = createHavelLights(poles)
    const lights = stage.lamps!
    expect(lights.length).toBeGreaterThanOrEqual(poles.length)
    expect(lights.every((l) => [l.x, l.y, l.z].every(Number.isFinite))).toBe(true)
    const meshes = stage.root.children as Mesh[]
    expect(meshes.length).toBeLessThan(48)
    let draws = 0,
      triangles = 0
    for (let i = 0; i < course.length; i += 40) {
      const p = course.position(i)
      stage.setDusk?.(i % 80 === 0)
      stage.update(p.x, p.z, 0)
      const active = meshes.filter((m) => m.visible)
      draws = Math.max(draws, active.length)
      triangles = Math.max(
        triangles,
        active.reduce((count, m) => count + m.geometry.drawRange.count / 3, 0),
      )
    }
    expect(draws).toBeLessThan(10)
    expect(triangles).toBeLessThan(15000)
    stage.dispose()
    expect(stage.root.children.length).toBe(0)
  })
})
