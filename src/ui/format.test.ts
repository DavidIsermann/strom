import { expect, it } from 'vitest'
import { elapsed, rideTicks, travelled, work } from './format'

it('shows actual progress for a hand test and retains two decimal places at cruising distance', () => {
  expect([0, 0.02, 0.22, 4.14, 10.48, 999.4, 999.5, 1840, 9262].map(travelled)).toEqual([
    '0 m',
    '< 0,1 m',
    '0,2 m',
    '4,1 m',
    '10 m',
    '999 m',
    '1,00 km',
    '1,84 km',
    '9,26 km',
  ])
  expect([0, 0.0001, 0.0214, 0.952, 0.9998, 30.19].map(work)).toEqual([
    '0 J',
    '< 1 J',
    '21 J',
    '952 J',
    '1,0 kJ',
    '30,2 kJ',
  ])
})

it('anchors short and long time scales without overlapping or duplicate second labels', () => {
  expect(rideTicks(0)).toEqual([{ x: 0, text: '00:00' }])
  expect(rideTicks(0.35).map((t) => t.text)).toEqual(['00:00', '< 1 s'])
  expect(rideTicks(6.25).map((t) => t.text)).toEqual(['00:00', '00:02', '00:04', '00:06'])
  for (const s of [
    1, 1.3, 1.999, 2.7, 5.1, 7, 10, 57, 62.15, 678, 1800, 3599.8, 3600, 4823, 60100, 86400,
  ]) {
    const ticks = rideTicks(s)
    expect(ticks.at(-1)).toEqual({ x: 1, text: elapsed(s) })
    expect(ticks.length).toBeLessThanOrEqual(6)
    expect(new Set(ticks.map((t) => t.text)).size).toBe(ticks.length)
    for (let i = 1; i < ticks.length; i++) {
      expect(ticks[i].x - ticks[i - 1].x).toBeGreaterThanOrEqual(0.169)
      expect(ticks[i].text).toBe(elapsed(ticks[i].x * s + 1e-8, s >= 3600))
    }
  }
})
