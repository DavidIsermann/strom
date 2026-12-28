import { expect, it } from 'vitest'
import { course, field, visit } from '../grafenberg/site.fixture'
import { railings, stands, tribune } from '.'

it('keeps both covered stands on their measured sites beyond the woodland', () => {
  for (const [i, stand] of stands.entries()) {
    const { separation, distance } = course.project(stand)
    expect(separation).toBeGreaterThan(210)
    const box = visit(tribune(i), distance, 1300, 4)
    expect(box.max.y).toBeCloseTo(stand.y + stand.top, 0)
  }
})

it('keeps the track and Wildpark boards on the approach side of each entrance', () => {
  const stage = railings(course, field)
  const boards = stage.root.children.filter((c) => c.type === 'Mesh' && c.position.y > 0)
  expect(boards).toHaveLength(2)
  for (const [i, board] of boards.entries()) {
    const { distance, separation } = course.project(board.position)
    expect(distance).toBeCloseTo(i ? 6952 : 6500, 0)
    expect(separation).toBeGreaterThan(7)
  }
  visit(stage, 6500, 31500, 4)
})
