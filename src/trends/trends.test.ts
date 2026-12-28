import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Entry } from '../storage/journal'
import { activity, engine } from './fixtures.test-helper'
import { buildTrends, compareMetric } from './index'

describe('comparison with the preceding period', () => {
  it.each([
    [90, 80, 10, 12.5],
    [0, 40, -40, -100],
    [5, 0, 5, null],
    [0, 0, 0, null],
    [4, null, null, null],
    [null, 8, null, null],
    [Infinity, 8, null, null],
    [8, NaN, null, null],
  ])('compares %s with %s without inventing a baseline', (current, previous, delta, percent) => {
    expect(compareMetric(current, previous)).toEqual({ delta, percent })
  })
})

const local = (date: string) => new Date(date + 'T00:00:00').getTime()
const now = new Date(2025, 0, 3, 15, 7).getTime()
const filter = { source: 'trainer', days: 7, now } as const
function ride(id: string, startedAt: number, overrides: Partial<Entry> = {}) {
  const bike = engine()
  bike.advance(2, { powerW: 120 })
  return activity(bike, { id, startedAt, ...overrides }).entry
}

describe('local calendar and history', () => {
  afterEach(() => vi.unstubAllEnvs())

  it.each([
    [7, '2024-12-28', '2024-12-21', 'day', 7],
    [28, '2024-12-07', '2024-11-09', 'day', 28],
    [84, '2024-10-12', '2024-07-20', 'week', 12],
    [365, '2024-01-05', '2023-01-05', 'month', 13],
  ] as const)(
    'uses adjacent half-open %i-day periods across New Year',
    (days, first, before, size, n) => {
      const start = local(first)
      const earlier = local(before)
      const end = local('2025-01-04')
      const rides = [
        ride('before', earlier - 1),
        ride('oldest', earlier),
        ride('previous', start - 1),
        ride('first', start),
        ride('today', now),
        ride('tomorrow', end),
      ]
      const trend = buildTrends(rides, { ...filter, days })
      expect(trend.current).toMatchObject({ start, end, totals: { count: 2 } })
      expect(trend.previous).toMatchObject({ start: earlier, end: start, totals: { count: 2 } })
      expect(trend.current.entries.map((e) => e.id)).toEqual(['today', 'first'])
      expect(trend.previous?.entries.map((e) => e.id)).toEqual(['previous', 'oldest'])
      expect(trend.bucketSize).toBe(size)
      expect(trend.buckets).toHaveLength(n)
      expect(trend.buckets[0]).toMatchObject({ start, totals: { count: 1 } })
      expect(trend.buckets.at(-1)).toMatchObject({ end, totals: { count: 1 } })
      expect(trend.buckets[1].totals.count).toBe(0)
      for (let i = 1; i < n; i++) expect(trend.buckets[i].start).toBe(trend.buckets[i - 1].end)
    },
  )

  it.each([
    ['2026-03-29', '2026-03-30', 23],
    ['2026-10-25', '2026-10-26', 25],
  ] as const)('keeps both ends of %s in one Berlin day', (day, tomorrow, hours) => {
    vi.stubEnv('TZ', 'Europe/Berlin')
    const start = local(day)
    const end = local(tomorrow)
    const rides = [
      ride('left', start - 1),
      ride('start', start),
      ride('last', end - 1),
      ride('next', end),
    ]
    const trend = buildTrends(rides, { ...filter, now: end + 5000 })
    expect(trend.buckets[5]).toMatchObject({ start, end, totals: { count: 2 } })
    expect((trend.buckets[5].end - trend.buckets[5].start) / 3600000).toBe(hours)
    expect(trend.buckets.map((b) => b.totals.count)).toEqual([0, 0, 0, 0, 1, 2, 1])
  })

  it('uses rolling weeks and clips calendar months including leap day', () => {
    const week = buildTrends([], { ...filter, days: 84 })
    expect(week.buckets.at(-1)).toMatchObject({ start: local('2024-12-28'), end: local('2025-01-04') })
    const year = buildTrends([ride('leap', local('2024-02-29')), ride('march', local('2024-03-01'))], {
      ...filter,
      days: 365,
    })
    expect(year.buckets[1]).toMatchObject({
      start: local('2024-02-01'),
      end: local('2024-03-01'),
      totals: { count: 1 },
    })
    expect(year.buckets[2].totals.count).toBe(1)
    expect(year.buckets.at(-1)?.start).toBe(local('2025-01-01'))
  })

  it.each([
    ['2024-12-15', 'day', 20],
    ['2024-12-01', 'week', 5],
    ['2024-05-07', 'month', 9],
    ['2019-04-03', 'year', 7],
  ] as const)('adapts full history since %s to the filtered rides', (day, size, n) => {
    const start = local(day)
    const trend = buildTrends(
      [
        ride('older demo', local('2012-01-04'), { source: 'demo' }),
        ride('older course', local('2012-01-03'), { route: 'north' }),
        ride('open', local('2012-01-01'), { status: 'open' }),
        ride('first', start + 555),
        ride('future', local('2025-01-04')),
      ],
      { ...filter, route: 'city', days: 'all' },
    )
    expect(trend.previous).toBeNull()
    expect(trend.current).toMatchObject({ start, end: local('2025-01-04'), totals: { count: 1 } })
    expect(trend.bucketSize).toBe(size)
    expect(trend.buckets).toHaveLength(n)
    expect(trend.buckets[0]).toMatchObject({ start, totals: { count: 1 } })
    expect(trend.buckets.at(-1)?.end).toBe(trend.current.end)
  })
})

describe('saved rides and totals', () => {
  it('applies the same source, status, route and date filters to every view without mutating input', () => {
    const selection = Object.freeze([
      ride('north', now - 2, { route: 'north' }),
      ride('demo', now, { source: 'demo' }),
      ride('open', now, { status: 'open' }),
      ride('demo-open', now, { source: 'demo', status: 'open' }),
      ride('city', now),
      ride('north2', now - 1, { route: 'north' }),
      ride('prior', local('2024-12-27'), { route: 'north' }),
      ride('other', local('2024-12-27'), { route: 'long' }),
      ride('prior-demo', local('2024-12-27'), { source: 'demo', route: 'north' }),
    ])
    const all = buildTrends(selection, filter)
    expect(all.current.entries.map((e) => e.id)).toEqual(['city', 'north2', 'north'])
    expect(all.routes).toMatchObject([
      { route: 'city', totals: { count: 1, seconds: 2 } },
      { route: 'north', totals: { count: 2, seconds: 4 } },
    ])
    const north = buildTrends(selection, { ...filter, route: 'north' })
    expect(north.current.entries.map((e) => e.id)).toEqual(['north2', 'north'])
    expect(north.previous?.entries.map((e) => e.id)).toEqual(['prior'])
    expect(north.buckets.at(-1)?.totals).toEqual(north.current.totals)
    expect(north.routes).toEqual([{ route: 'north', totals: north.current.totals }])
    const demo = buildTrends(selection, { ...filter, source: 'demo' })
    expect(demo.current.entries.map((e) => e.id)).toEqual(['demo'])
    expect(demo.previous?.entries.map((e) => e.id)).toEqual(['prior-demo'])
    expect(demo.routes).toEqual([{ route: 'city', totals: demo.current.totals }])
  })

  it('keeps an empty selection empty, leaving unknown metrics blank', () => {
    const empty = buildTrends([], { ...filter, days: 'all' })
    expect(empty.routes).toEqual([])
    expect(empty.current.start).toBe(local('2025-01-03'))
    expect(empty.current.entries).toEqual([])
    expect(empty.current.totals).toEqual({
      count: 0,
      distanceM: 0,
      seconds: 0,
      ascentM: 0,
      avgPowerW: null,
      avgSpeedKmh: null,
      avgHeartRateBpm: null,
      avgCadenceRpm: null,
      heartRateSeconds: 0,
      cadenceSeconds: 0,
      zoneMeasuredSeconds: 0,
      sectionMeasuredSeconds: 0,
      zone2Seconds: null,
    })
  })

  it('weights by active fractional seconds and counts true zero power and speed', () => {
    const bike = engine()
    bike.advance(1.5, { powerW: 200, heartRateBpm: 120, cadenceRpm: 70 })
    const fast = activity(bike, { pauses: [{ at: 1, duration: 3600 }] }).entry
    fast.state.frame = { ...fast.state.frame, distanceM: 25, ascentM: 2.5 }
    const coast = engine()
    coast.advance(3.5, { powerW: 0 })
    const still = activity(coast, { id: 'still', route: 'long' }).entry
    expect(buildTrends([still], filter).current.totals).toMatchObject({ avgPowerW: 0, avgSpeedKmh: 0 })
    const trend = buildTrends([fast, still], filter)
    expect(trend.current.totals).toMatchObject({
      count: 2,
      seconds: 5,
      distanceM: 25,
      ascentM: 2.5,
      avgSpeedKmh: 18,
      avgHeartRateBpm: null,
      avgCadenceRpm: null,
    })
    expect(trend.current.totals.avgPowerW).toBeCloseTo(60)
  })

  it('only credits recorded personal pulse targets, including confirmed zero', () => {
    const powerOnly = ride('legacy', now)
    expect(powerOnly.state.frame.zoneSeconds[2]).toBe(2)
    const target = { min: 115, max: 140 }
    const missed = {
      ...ride('missed', now),
      pulseZone: { target, measuredSeconds: 1.5, inZoneSeconds: 0 },
    }
    const reached = {
      ...ride('reached', now),
      pulseZone: { target, measuredSeconds: 2, inZoneSeconds: 0.75 },
    }
    const invalid = {
      ...ride('invalid', now),
      pulseZone: { target, measuredSeconds: 3, inZoneSeconds: 2 },
    }
    const demo = { ...reached, source: 'demo' as const }
    expect(buildTrends([powerOnly, invalid], filter).current.totals.zone2Seconds).toBeNull()
    expect(buildTrends([demo], { ...filter, source: 'demo' }).current.totals.zone2Seconds).toBeNull()
    expect(buildTrends([missed], filter).current.totals.zone2Seconds).toBe(0)
    const trend = buildTrends([powerOnly, invalid, reached, missed], filter)
    expect(trend.current.totals).toMatchObject({ zone2Seconds: 0.75, zoneMeasuredSeconds: 3.5 })
    expect(trend.buckets.at(-1)?.totals).toEqual(trend.current.totals)
    expect(trend.routes[0].totals).toEqual(trend.current.totals)
  })

  it('skips invalid dates and empty rides and uses a historical mean only when work is unavailable', () => {
    const bad = ride('no-date', NaN)
    const outOfRange = ride('corrupt-date', -Number.MAX_VALUE)
    const empty = activity(engine()).entry
    const older = ride('older', now)
    older.state.frame = { ...older.state.frame, workKj: NaN }
    const missing = ride('missing', now)
    missing.state.frame = { ...missing.state.frame, workKj: NaN, avgPowerW: NaN }
    const trend = buildTrends([bad, outOfRange, empty, older, missing], { ...filter, days: 'all' })
    expect(trend.current.totals).toMatchObject({ count: 2, seconds: 4, avgPowerW: 120 })
    expect(buildTrends([missing], filter).current.totals.avgPowerW).toBeNull()
  })
})
