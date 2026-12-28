import { it, expect } from 'vitest'
import * as course from '../long-course'
import { terminals } from './crossing'
import { approach } from './shore'

it('meets both fixed access roads at the gate and limits grades over the cut waterline', () => {
  const [west, east] = terminals(course)
  for (const p of [west, east]) {
    const terrain = (x: number, z: number) =>
      Math.min(3.2, Math.max(-2, (Math.hypot(x - p.x, z - p.z) - 6) * 0.18))
    const { at } = approach(p, terrain)
    expect(at(0)[1]).toBeCloseTo(0.55)
    for (let i = 1; i <= 86; i++) {
      const [x, y, z] = at(i)
      expect(Math.abs(y - at(i - 1)[1])).toBeLessThan(0.14)
      expect(y).toBeGreaterThan(terrain(p.x + x * p.dz + z * p.dx, p.z - x * p.dx + z * p.dz))
    }
    const [x, , z] = at(p.east ? 62 : 88)
    expect(
      Math.hypot(
        p.x + x * p.dz + z * p.dx - (p.east ? -2869 : -3236),
        p.z - x * p.dx + z * p.dz - (p.east ? -7399 : -7651),
      ),
    ).toBeLessThan(2)
  }
})
