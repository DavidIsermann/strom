import { expect, it } from 'vitest'
import { course, visit } from '../grafenberg/site.fixture'
import { margareta, crossing } from '.'
import { oldTown } from './streets'

it('keeps the west portal on the approach to the crossing tower', () => {
  const box = visit(margareta(), 9370, 3300, 16)
  expect(box.min.x).toBeLessThan(crossing.x - 32)
  expect(box.max.y).toBeCloseTo(crossing.y + 49.4 + 1.85, 1)
  expect(course.project(crossing).separation).toBeGreaterThan(12)
})

it('locates the shopfronts along the Flachsmarkt approach', () => {
  expect(oldTown.walls).toHaveLength(14)
  for (const {
    edge: [x, z, a, b],
  } of oldTown.walls) {
    const { distance, separation } = course.project({ x: (x + a) / 2, z: (z + b) / 2 })
    expect(distance).toBeGreaterThan(9250)
    expect(distance).toBeLessThan(9420)
    expect(separation).toBeGreaterThan(4)
    expect(separation).toBeLessThan(25)
  }
})
