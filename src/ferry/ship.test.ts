import { expect, it } from 'vitest'
import { Builder } from '../riverlife/geometry'
import { ship, ramp } from './ship'

it('models the 44 × 11 m vessel at water level and keeps the vehicle deck open', () => {
  let last = 0
  for (const detail of [0, 1, 2] as const) {
    const b = new Builder(detail),
      r = new Builder(detail)
    ship(b)
    ramp(r)
    const hull = b.finish(),
      flap = r.finish()
    hull.computeBoundingBox()
    flap.computeBoundingBox()
    const { min, max } = hull.boundingBox!
    expect(min.y).toBeLessThan(0)
    expect(max.y).toBeGreaterThan(8)
    expect(max.x - min.x).toBeCloseTo(11, 0)
    expect(max.z - min.z + 2 * flap.boundingBox!.max.z).toBeCloseTo(44, 0)
    const p = hull.attributes.position
    let blocked = 0
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getX(i)) < 3.12 && p.getY(i) > 1.21 && p.getY(i) < 3.65) blocked++
    }
    expect(blocked).toBe(0)
    expect(hull.attributes.glazing.array.some((v) => v > 0)).toBe(true)
    expect(hull.index!.count).toBeGreaterThan(last)
    last = hull.index!.count
    hull.dispose()
    flap.dispose()
  }
})

it('keeps the standing passengers within the promenade railings on both sides', () => {
  const b = new Builder(2)
  ship(b)
  const geometry = b.finish()
  const p = geometry.getAttribute('position')
  for (const side of [-1, 1]) {
    const passengers = Array.from({ length: p.count }, (_, i) => i).filter(
      (i) =>
        p.getX(i) * side > 3.9 &&
        p.getX(i) * side < 5.2 &&
        p.getY(i) > 5.45 &&
        p.getY(i) < 6.08 &&
        p.getZ(i) < -1,
    )
    expect(passengers.length).toBeGreaterThan(30)
  }
  geometry.dispose()
})
