import { describe, it, expect } from 'vitest'
import { DRINK_DURATION_S } from '../rider/timing'
import { circuits } from '../world/course'
import { DrinkSequence } from './drink'

describe('bottle animation schedule', () => {
  it('uses the moving clock, waits for steady riding, and cannot restart in mid air', () => {
    const bottle = new DrinkSequence()
    bottle.reset(0, true)
    const advance = (s: number, speed = 6, effort = 0.6) => {
      bottle.advance(s, speed, effort, 100, circuits.city)
      return bottle.phase(s)
    }
    expect(advance(12)).toBe(0)
    expect(advance(25, 1)).toBe(0)
    expect(advance(27, 8, 1.3)).toBe(0)
    expect(advance(28)).toBe(0)
    expect(advance(29)).toBe(0)
    expect(advance(29 + DRINK_DURATION_S / 2)).toBeCloseTo(0.5)
    expect(bottle.manual(33, 7)).toBe(false)
    expect(advance(36)).toBe(0)
    expect(advance(400)).toBe(0)
    advance(470)
    expect(advance(471)).toBeGreaterThan(0)
  })
  it('allows a deliberate request on the move and defers the first automatic reach after recovery', () => {
    const bottle = new DrinkSequence()
    bottle.reset(403, true)
    expect(bottle.manual(404, 0)).toBe(false)
    expect(bottle.manual(406, 8)).toBe(true)
    expect(bottle.phase(409)).toBeCloseTo(3 / DRINK_DURATION_S)
    bottle.reset(200, false)
    bottle.advance(345, 6, 0.64, 100, circuits.city)
    expect(bottle.phase(346)).toBe(0)
    bottle.advance(351, 6, 0.64, 100, circuits.city)
    expect(bottle.phase(352)).toBeGreaterThan(0)
  })
  it('finds several quiet sections on each full lap and avoids sharp bends', () => {
    for (const course of Object.values(circuits)) {
      const bottle = new DrinkSequence()
      bottle.reset(0, false)
      let count = 0
      let last = -Infinity,
        previous = 0
      for (let second = 1; second * 8 < course.length; second++) {
        bottle.advance(second, 8, 0.7, second * 8, course)
        const phase = bottle.phase(second)
        if (!previous && phase > 0) {
          expect(second - last).toBeGreaterThan(320)
          expect(Math.abs(course.grade(second * 8))).toBeLessThanOrEqual(3.2)
          count++
          last = second
        }
        previous = phase
      }
      expect(count).toBeGreaterThanOrEqual(2)
    }
  })
})
