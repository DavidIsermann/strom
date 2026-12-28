import { expect, it } from 'vitest'
import * as course from '../long-course'
import { crossing, terminals } from './crossing'

it('comes to a stop before opening and casts off only after closing the gates and ramps', () => {
  const pose = crossing(terminals(course))
  let maxSpeed = 0,
    maxAcceleration = 0,
    maxYawRate = 0
  for (let i = 0; i < 3360; i++) {
    const t = i * 0.1,
      a = pose(t - 0.1),
      b = pose(t),
      c = pose(t + 0.1)
    const speed = Math.hypot(c.x - a.x, c.z - a.z) * 5
    maxSpeed = Math.max(maxSpeed, speed)
    maxAcceleration = Math.max(
      maxAcceleration,
      Math.hypot(c.x + a.x - 2 * b.x, c.z + a.z - 2 * b.z) * 100,
    )
    maxYawRate = Math.max(maxYawRate, Math.abs(c.yaw - a.yaw) * 5)
    if (b.open > 0) expect(speed).toBeLessThan(1e-6)
    if (b.gate > 0) expect(b.open).toBe(1)
  }
  expect(maxSpeed).toBeLessThan(4.17)
  expect(maxAcceleration).toBeLessThan(0.25)
  expect(maxYawRate).toBeLessThan(0.055)
  expect(pose(-34)).toEqual(pose(302))
})
