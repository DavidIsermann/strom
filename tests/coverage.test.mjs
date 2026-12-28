import { expect, it } from 'vitest'
import { coverageSettings, markCrossings } from '../tools/rides/coverage.mjs'

const ride = { advance: 0.25, readback: true, shotSpacing: 125, quality: 'high' }

it('takes each landmark once without changing the start or the simulation step', () => {
  const { marks, reviewHz } = coverageSettings({ MARKS: '0 8, 8.5 1046,10 8', REVIEW_HZ: '20' }, ride)
  expect(marks).toEqual([0, 8, 8.5, 10, 1046])
  expect(reviewHz).toBe(20)
  const take = markCrossings(marks, 0)
  expect([0, 4, 8.5, 9.98, 10, 10, 1047, 1049].map(take)).toEqual([
    false,
    false,
    true,
    false,
    true,
    false,
    true,
    false,
  ])
  expect(markCrossings(marks, 10)(11)).toBe(false)
  expect(markCrossings([], 5)(1050)).toBe(false)
})

it('rejects invalid stations and disabled JPEG capture', () => {
  for (const v of ['unclear', 'Infinity', '-5'])
    expect(() => coverageSettings({ MARKS: v }, ride)).toThrow('MARKS')
  for (const bad of [{ stations: [420] }, { readback: false }, { shotSpacing: 0 }]) {
    expect(() => coverageSettings({ MARKS: '50,76' }, { ...ride, ...bad })).toThrow('MARKS')
  }
})

it('never silently throttles a real-time test, adaptive run or still benchmark', () => {
  expect(coverageSettings({}, ride)).toEqual({ marks: [], reviewHz: 0 })
  for (const v of ['-2', 'x', '61', '5.2'])
    expect(() => coverageSettings({ REVIEW_HZ: v }, ride)).toThrow('REVIEW_HZ')
  for (const bad of [{ stations: [420] }, { advance: 0 }, { quality: 'auto' }]) {
    expect(() => coverageSettings({ REVIEW_HZ: '20' }, { ...ride, ...bad })).toThrow('REVIEW_HZ')
  }
})
