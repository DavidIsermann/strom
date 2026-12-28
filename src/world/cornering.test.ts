import { Euler, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { MAX_BANK, bankAngle, bendAt, orientRider } from './cornering'
import { circuits } from './course'
import { Path } from './path'

describe('rider banking', () => {
  it.each([-1, 1])('leans towards the centre in either direction of a circle (%i)', (direction) => {
    const circle = new Path(Array.from({ length: 3600 }, (_, i) => {
      const t = direction * (i / 3600) * Math.PI * 2
      return { x: 50 * Math.cos(t), y: 0, z: 50 * Math.sin(t) }
    }))
    const rotation = new Euler()
    const speed = 8.5
    for (let i = 0; i <= 16; i++) {
      const s = circle.length * i / 8
      const p = circle.at(s, 3.8)
      const k = bendAt(circle, s)
      expect(k).toBeCloseTo(-direction / 50, 5)
      orientRider(rotation, p, i % 2 === 0 ? 6 : -6, k, speed)
      const up = new Vector3(0, 1, 0).applyEuler(rotation)
      const inward = new Vector3(-p.x, 0, -p.z).normalize()
      expect(up.dot(inward)).toBeCloseTo(Math.sin(Math.atan(speed ** 2 / (9.81 * 50))), 4)
      const forward = new Vector3(0, 0, -1).applyEuler(rotation)
      expect(forward.dot(inward)).toBeCloseTo(0, 6)
      expect(forward.y * (i % 2 === 0 ? 1 : -1)).toBeGreaterThan(0)
    }
  })

  it('stays upright when stopped or rolling straight, and within the measured clearance', () => {
    const straight = new Path([{ x: -40, y: 0, z: 10 }, { x: 40, y: 6, z: -10 }], false)
    expect(bankAngle(bendAt(straight, 12), 10)).toBeCloseTo(0, 8)
    expect(bankAngle(-0.02, 0)).toBe(0)
    expect(bankAngle(0.02, 5)).toBeCloseTo(Math.atan(0.5 / 9.81), 8)
    expect(bankAngle(0.09, 30)).toBeCloseTo(MAX_BANK, 8)
    expect(bankAngle(-0.09, 30, 0.085)).toBeCloseTo(-0.085, 8)
  })

  it.each(Object.values(circuits))('banks continuously along $title, including the lap seam', (course) => {
    let last = bankAngle(bendAt(course, -0.5), 10)
    let fastest = 0
    for (let s = 0; s <= course.length + 0.5; s += 0.5) {
      const next = bankAngle(bendAt(course, s), 10)
      fastest = Math.max(fastest, Math.abs(next - last) * 20)
      last = next
    }
    // At 36 km/h successive samples are 50 ms apart.
    expect(fastest).toBeLessThan(0.2)
    expect(bendAt(course, 1)).toBeCloseTo(bendAt(course, 1 + course.length), 9)
  })
})
