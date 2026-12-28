import { describe, expect, it } from 'vitest'
import { activity, engine } from './fixtures.test-helper'
import { buildTrends } from './index'
import { axisTop, closestIndex, series } from './plot'
import { exampleEntries, exampleRide } from './example'

describe('chart projection', () => {
  const now = new Date(2026, 2, 31, 16).getTime()
  const e = engine()
  e.advance(60, { powerW: 123 })
  const { entry } = activity(e, { startedAt: new Date(2026, 2, 29, 12).getTime() })
  const { buckets } = buildTrends([entry], { now, days: 7, source: 'trainer' })
  it('accumulates km on rest days without averaging non-measurements into power', () => {
    const distance = series(buckets, 'distanceM', 'day', true)
    const power = series(buckets, 'avgPowerW', 'day', true)
    expect(distance.running).toBe(true)
    expect(distance.points.map((p) => p.x)).toEqual([1, 2, 3, 4, 5, 6, 7].map((n) => n / 7))
    expect(distance.points.map((p) => p.total)).toEqual([
      0,
      0,
      0,
      0,
      ...Array(3).fill(e.frame.distanceM * 0.001),
    ])
    expect(power.running).toBe(false)
    expect(power.points.map((p) => p.total)).toEqual([
      null,
      null,
      null,
      null,
      expect.closeTo(123),
      null,
      null,
    ])
    expect(power.points[4].x).toBe(4.5 / 7)
  })
  it('aligns clipped months by local calendar day even across clock changes', () => {
    const april = new Date(2026, 3, 12, 17).getTime()
    const { buckets } = buildTrends([entry], { now: april, days: 365, source: 'trainer' })
    const rows = series(buckets, 'seconds', 'month', true)
    expect(rows.points[0].x).toBe(18 / 365)
    expect(rows.points.at(-1)?.x).toBe(1)
    expect(rows.points.at(-1)?.total).toBe(1)
  })
  it('provides a finite nonzero scale for zero rides and fractional durations', () => {
    for (const n of [0, 0.001, 8, 15.2, 680, 900, 165000]) {
      expect(axisTop(n)).toBeGreaterThanOrEqual(n)
      expect(axisTop(n)).toBeGreaterThan(0)
    }
    expect(axisTop(NaN)).toBe(4)
    expect(closestIndex([], 1)).toBe(-1)
    expect(closestIndex([{ x: 0.2 }, { x: 0.3 }, { x: 0.8 }], 0.58)).toBe(2)
    expect(closestIndex([{ x: 0.2 }, { x: 0.3 }, { x: 0.8 }], -1)).toBe(0)
    expect(closestIndex([{ x: 0.2 }, { x: 0.3 }, { x: 0.8 }], 10)).toBe(2)
  })
  it('replays example rides consistently with no personal readings', async () => {
    const entries = await exampleEntries(now)
    const { current, previous } = buildTrends(entries, { days: 28, source: 'demo', now })
    expect(current.entries).toHaveLength(10)
    expect(previous?.entries).toHaveLength(8)
    expect(buildTrends(entries, { days: 'all', source: 'trainer', now }).current.entries).toHaveLength(0)
    expect(exampleRide(entries[0].id, now).entry).toEqual(entries[0])
    expect(entries.every((row) => !row.state.samples.length && !row.sensorSummary)).toBe(true)
    expect(() => exampleRide('invalid', now)).toThrow()
  })
})
