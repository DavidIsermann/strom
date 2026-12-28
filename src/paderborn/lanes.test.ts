import { expect, it } from 'vitest'
import { circuits } from '../world/course'
import { EDGE, laneAt, lanes } from './lanes'

const { length } = circuits.haxterberg
const lane = laneAt(length)

it('covers the loop in order and starts at the lap seam', () => {
  expect(lanes[0][0]).toBe(0)
  for (let i = 1; i < lanes.length; i++) expect(lanes[i][0]).toBeGreaterThan(lanes[i - 1][0])
  expect(lanes.at(-1)![0]).toBeLessThan(length)
})

it('always leaves two level metres to each side and never reaches the houses', () => {
  let previous = lane(-0.5)
  for (let s = 0; s < length; s += 0.5) {
    const now = lane(s)
    for (const side of ['left', 'right'] as const) {
      expect(now[side]).toBeGreaterThanOrEqual(2)
      expect(now[side]).toBeLessThanOrEqual(EDGE)
      expect(Math.abs(now[side] - previous[side])).toBeLessThan(0.2)
    }
    previous = now
  }
})
