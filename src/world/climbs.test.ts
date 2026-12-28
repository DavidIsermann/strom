import { describe, expect, it } from 'vitest'
import { circuits } from './course'
import { climbAt, climbs } from './climbs'

describe.each(Object.values(circuits))('$title climbs', (course) => {
  it('covers sustained rises in order, right up to the surveyed crest', () => {
    let last = 0
    const list = climbs(course)
    expect(list.length).toBe(
      course.id === 'seentour' ? 0 : course.id === 'havel' ? 5 : course.id === 'haxterberg' ? 3 : 2,
    )
    for (const { from, to, rise } of list) {
      expect(from).toBeGreaterThan(last)
      expect(to).toBeLessThan(course.length)
      expect(to - from).toBeGreaterThan(500)
      expect(rise).toBeGreaterThan(7)
      expect(Math.abs(course.gradeAt(to))).toBeLessThan(0.08)
      let minimum = Infinity
      for (let d = from; d < to; d += 2) minimum = Math.min(minimum, course.gradeAt(d))
      expect(minimum).toBeGreaterThan(-0.05)
      last = to
    }
  })

  it('counts down only on the active climb across the selected start and multiple laps', () => {
    for (const hill of climbs(course)) {
      for (const offset of [0, -course.length, 3 * course.length]) {
        const { from, to } = hill
        expect(climbAt(course, offset + from - 0.1)).toBeUndefined()
        expect(climbAt(course, offset + from)?.ascentLeft).toBeCloseTo(hill.rise, 6)
        const mid = climbAt(course, offset + (to + from) / 2)!
        expect(mid.hill).toBe(hill)
        expect(mid.distanceLeft).toBeCloseTo((to - from) / 2, 6)
        expect(mid.ascentLeft).toBeGreaterThan(0)
        expect(mid.ascentLeft).toBeLessThan(hill.rise)
        expect(climbAt(course, offset + to - 0.01)?.distanceLeft).toBeCloseTo(0.01, 6)
        expect(climbAt(course, offset + to)).toBeUndefined()
      }
    }
  })
})

it('distinguishes the Willi approach, panorama and summit', () => {
  const { havel } = circuits
  const view = climbAt(havel, 11184)!
  expect(view.hill.name).toBe('Willi')
  expect(view.hill.rise).toBeCloseTo(47.6, 1)
  expect(view.distanceLeft).toBeCloseTo(114, 6)
  expect(view.ascentLeft).toBeGreaterThan(3)
  expect(view.ascentLeft).toBeLessThan(5)
})
