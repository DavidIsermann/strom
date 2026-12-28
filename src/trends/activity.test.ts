import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { Journal } from '../storage/journal'
import { activity, engine } from './fixtures.test-helper'
import { activitySensors, bestPowers, buildTrends } from './index'

const filter = { source: 'trainer', days: 7, now: new Date(2025, 0, 3, 12).getTime() } as const

describe('measured channels', () => {
  it('can enrich Journal.list from loaded seconds without treating the live frame as an average', async () => {
    const journal = new Journal('trends-' + crypto.randomUUID())
    const bike = engine()
    bike.advance(1, { powerW: 120, heartRateBpm: 120, cadenceRpm: 90 })
    const session = activity(bike).entry
    await journal.append(session, bike.snapshot(), 'open', 0)
    bike.advance(1, { powerW: 120, cadenceRpm: 0 })
    bike.advance(0.5, { powerW: 120, heartRateBpm: 150 })
    await journal.append(session, bike.snapshot(1), 'saved', 1)
    const entries = await journal.list()
    expect(buildTrends(entries, filter).current.totals).toMatchObject({
      avgHeartRateBpm: null,
      avgCadenceRpm: null,
    })
    const stats = activitySensors(await journal.load(session.id))
    expect(stats).toMatchObject({
      avgHeartRateBpm: 130,
      heartRateSeconds: 1.5,
      avgCadenceRpm: 45,
      cadenceSeconds: 2,
    })
    const sensors = new Map([[session.id, stats]])
    const enriched = buildTrends(entries, { ...filter, sensors })
    expect(enriched.current.totals.avgHeartRateBpm).toBe(130)
    expect(enriched.buckets.at(-1)?.totals.avgCadenceRpm).toBe(45)
    expect(enriched.routes[0].totals).toEqual(enriched.current.totals)
  })

  it('weights each channel by its own measured time and leaves missing rides out of its denominator', () => {
    const short = engine()
    short.advance(1, { powerW: 120, heartRateBpm: 100, cadenceRpm: 90 })
    short.advance(10, { powerW: 120 })
    const a = activity(short)
    const long = engine()
    long.advance(2, { powerW: 120, heartRateBpm: 140, cadenceRpm: 60 })
    long.advance(1, { powerW: 120, heartRateBpm: 140 })
    const b = activity(long, { id: 'two' })
    const prior = activity(short, { id: 'old', startedAt: new Date(2024, 11, 26).getTime() })
    const sensors = new Map([a, b, prior].map((x) => [x.entry.id, activitySensors(x)]))
    const entries = [a.entry, b.entry, prior.entry, { ...a.entry, id: 'unloaded' }]
    const { current, previous } = buildTrends(entries, { ...filter, sensors })
    expect(current.totals).toMatchObject({
      avgHeartRateBpm: 130,
      heartRateSeconds: 4,
      avgCadenceRpm: 70,
      cadenceSeconds: 3,
    })
    expect(previous?.totals).toMatchObject({ avgHeartRateBpm: 100, avgCadenceRpm: 90 })
  })

  it('drops incomplete channel readings and retains a recorded fractional zero cadence', () => {
    const bike = engine()
    bike.advance(0.5, { powerW: 100 })
    bike.advance(0.5, { powerW: 100, heartRateBpm: 120, cadenceRpm: 75 })
    bike.advance(0.25, { powerW: 100, cadenceRpm: 0 })
    expect(activitySensors(activity(bike))).toMatchObject({
      avgHeartRateBpm: null,
      heartRateSeconds: 0,
      avgCadenceRpm: 0,
      cadenceSeconds: 0.25,
    })
  })

  it('keeps open checkpoints, demos and mismatched cache entries out of trainer averages', () => {
    const bike = engine()
    bike.advance(1, { powerW: 120, heartRateBpm: 124, cadenceRpm: 85 })
    const demo = activity(bike, { source: 'demo' })
    const open = activity(bike, { status: 'open' })
    const saved = activity(bike)
    expect(activitySensors(demo).avgHeartRateBpm).toBeNull()
    expect(activitySensors(open).avgCadenceRpm).toBeNull()
    for (const data of [demo, open, activity(bike, { id: 'other' }), activity(bike, { revision: 3 })]) {
      const sensors = new Map([[saved.entry.id, activitySensors(data)]])
      expect(buildTrends([saved.entry], { ...filter, sensors }).current.totals).toMatchObject({
        avgHeartRateBpm: null,
        avgCadenceRpm: null,
      })
    }
  })
})

describe('best continuous power in a saved activity', () => {
  const absent = { 5: null, 60: null, 300: null, 1200: null }

  it('finds overlapping windows off the minute boundaries at all four durations', () => {
    const bike = engine()
    bike.advance(17, { powerW: 0 })
    bike.advance(900, { powerW: 100 })
    bike.advance(240, { powerW: 200 })
    bike.advance(55, { powerW: 300 })
    bike.advance(5, { powerW: 600 })
    bike.advance(12, { powerW: 0 })
    expect(bestPowers(activity(bike))).toEqual({
      5: 600,
      60: 325,
      300: 225,
      1200: 131.25,
    })
  })

  it('uses the mean of each complete second and includes coasting seconds', () => {
    const bike = engine()
    bike.advance(0.25, { powerW: 500 })
    bike.advance(4.75, { powerW: 0 })
    bike.advance(0.9, { powerW: 1000 })
    const saved = activity(bike)
    expect(bestPowers(saved)).toEqual({ ...absent, 5: 25 })
    expect(bestPowers(activity(bike, { status: 'open' }))).toEqual(absent)
  })

  it('distinguishes real zero watts from an incomplete window and never pads the tail', () => {
    const bike = engine()
    bike.advance(4.999, { powerW: 0 })
    expect(bestPowers(activity(bike))).toEqual(absent)
    bike.advance(0.001, { powerW: 0 })
    const legacy = activity(bike)
    Reflect.deleteProperty(legacy.entry, 'pauses')
    expect(bestPowers(legacy)).toEqual({ ...absent, 5: 0 })
  })

  it('allows windows ending and starting at a pause, without bridging the pause', () => {
    const bike = engine()
    bike.advance(3, { powerW: 0 })
    bike.advance(4, { powerW: 500 })
    bike.advance(3, { powerW: 50 })
    const paused = activity(bike, { pauses: [{ at: 5, duration: 123 }] })
    expect(bestPowers(paused)[5]).toBe(230)
    expect(bestPowers(activity(bike, { pauses: [{ at: 5, duration: 0 }] }))[5]).toBe(410)
    expect(bestPowers(activity(bike, { pauses: [{ at: 5.2, duration: 2 }] }))[5]).toBe(200)
  })

  it('discards the mixed second around a fractional pause and restarts after it', () => {
    const bike = engine()
    bike.advance(5, { powerW: 500 })
    const pauses = [{ at: 4.5, duration: 10 }]
    expect(bestPowers(activity(bike, { pauses }))).toEqual(absent)
    bike.advance(5, { powerW: 50 })
    expect(bestPowers(activity(bike, { pauses }))[5]).toBe(50)
  })

  it('does not bridge a missing or invalid power sample', () => {
    const bike = engine()
    bike.advance(9, { powerW: 300 })
    const ride = activity(bike)
    expect(bestPowers({ ...ride, samples: ride.samples.filter((s) => s.seconds !== 5) })).toEqual(absent)
    for (const powerW of [NaN, Infinity, -1]) {
      const samples = ride.samples.map((s) => (s.seconds === 5 ? { ...s, powerW } : s))
      expect(bestPowers({ ...ride, samples })).toEqual(absent)
    }
  })
})
