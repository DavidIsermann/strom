import { expect, it } from 'vitest'
import { course, field, visit } from '../grafenberg/site.fixture'
import { margareta, crossing } from '.'
import { reliefBytes } from '../twin/facades'
import { Masonry, shop, Wall } from '../twin/relief'
import { oldTown } from './streets'

it('keeps the west portal on the approach to the crossing tower', () => {
  const box = visit(margareta(), 9370, 3300, 16)
  expect(box.min.x).toBeLessThan(crossing.x - 32)
  expect(box.max.y).toBeCloseTo(crossing.y + 49.4 + 1.85, 1)
  expect(course.project(crossing).separation).toBeGreaterThan(12)
})

it('locates the relief along the four surveyed streets', () => {
  const ranges = [
    [3700, 4350, 12],
    [5070, 5340, 29],
    [8200, 9170, 34],
    [9250, 9470, 43],
  ]
  const stations = oldTown.walls.map(({ edge: [x, z, a, b] }) => {
    const { distance, separation } = course.project({ x: (x + a) / 2, z: (z + b) / 2 })
    expect(separation).toBeGreaterThan(4)
    // The tall bay and its gable continue beyond the corner shop.
    expect(separation).toBeLessThan(distance > 9340 && distance < 9350 ? 31 : 26)
    return distance
  })
  for (const [from, to, count] of ranges)
    expect(stations.filter((d) => d >= from && d <= to)).toHaveLength(count)
})

it('keeps the glazing above the hillside and the shared relief within the atlas budget', () => {
  const batch = new Masonry()
  for (const {
    edge: [x, z, a, b],
    decorate,
  } of oldTown.walls) {
    const width = Math.hypot(a - x, b - z)
    decorate(new Wall(batch, x, z, (a - x) / width, (b - z) / width, width, () => [0, 0]))
  }
  let clearance = Infinity
  for (let i = 0; i < batch.positions.length; i += 3) {
    if (batch.surface[i + 2] < shop) continue
    const [x, y, z] = batch.positions.slice(i, i + 3)
    clearance = Math.min(clearance, y - field.ground(x, z))
  }
  expect(Number.isFinite(clearance)).toBe(true)
  expect(clearance).toBeGreaterThan(0.08)
  const geometry = batch.finish()
  expect(geometry.index!.count / 3).toBeLessThan(30000)
  // Reserve the remaining space for the TWN1 atlas and the dusk lightmap.
  expect(reliefBytes([{ geometry }])).toBeLessThan(2800000)
  geometry.dispose()
})
