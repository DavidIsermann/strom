import 'fake-indexeddb/auto'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RideEngine } from '../ride'
import { exportArchive, previewArchive } from '../storage/archive'
import { Journal, type Entry } from '../storage/journal'
import type { PulseSession } from '../training/pulse'
import { TrendView } from '../ui/TrendView'
import type { Goal, StoredWorkout } from '../workout'
import { watts, zone } from '../workout/testing'
import { activity, engine } from './fixtures.test-helper'
import { activitySensors, buildTrends, pulseTargetTime, type SensorStats, type Trends } from './index'

// Entirely synthetic numbers, no training advice.
const now = new Date(2025, 0, 3, 15).getTime()
const lastWeek = new Date(2024, 11, 25, 10).getTime()
const filter = { source: 'trainer', days: 7, now } as const
const pulse = (min: number, max: number) => ({ ...zone, min, max })
const global = { target: { min: 90, max: 200 }, measuredSeconds: 12, inZoneSeconds: 11 }

function workoutOf(...parts: [Goal, number][]): StoredWorkout {
  let clock = 0
  const sections = parts.map(([goal, seconds], i) => {
    const from = clock
    clock += seconds
    const begunBy = i ? ('change' as const) : ('plan' as const)
    return { phase: 'main' as const, goal, begunBy, from, ...(i < parts.length - 1 && { to: clock }) }
  })
  return { version: 2, sections, requests: [], clock, ceilingWatts: null, heldWatts: null }
}
function ridden(...parts: [bpm: number | undefined, seconds: number][]) {
  const bike = engine()
  for (const [heartRateBpm, seconds] of parts) bike.advance(seconds, { powerW: 100, heartRateBpm })
  return bike
}
/** As the journal lists it: the summary, but no samples. */
function listed(bike: RideEngine, more: Partial<Entry & PulseSession> = {}): Entry {
  const ride = activity(bike, more)
  return { ...ride.entry, sensorSummary: activitySensors(ride) }
}
/** 125 bpm is inside the first target only, 145 bpm inside the last only. The middle has none. */
const planned = (more: Partial<Entry & PulseSession> = {}) =>
  listed(ridden([125, 4], [125, 2], [125, 3], [145, 3]), {
    workout: workoutOf([zone, 4], [watts(150), 2], [pulse(140, 150), 6]),
    pulseZone: global,
    ...more,
  })
const classic = (more: Partial<Entry & PulseSession> = {}) =>
  listed(ridden([125, 12]), { id: 'classic', pulseZone: global, ...more })
const damaged = (more: Partial<Entry & PulseSession> = {}) =>
  planned({ id: 'damaged', workout: { version: 9 } as unknown as StoredWorkout, ...more })

const zoneOf = ({ current }: Trends) => {
  const { zone2Seconds, zoneMeasuredSeconds, sectionMeasuredSeconds } = current.totals
  return [zone2Seconds, zoneMeasuredSeconds, sectionMeasuredSeconds]
}

describe('time within the pulse targets of a workout', () => {
  it('uses the target of each section, and never adds the global zone of the same ride', () => {
    const entry = planned()
    expect(entry.sensorSummary!.targetTime).toEqual({ measuredSeconds: 10, insideSeconds: 7 })
    expect(pulseTargetTime(entry)).toEqual({ by: 'sections', measuredSeconds: 10, insideSeconds: 7 })
    expect(zoneOf(buildTrends([entry], filter))).toEqual([7, 10, 10])
  })

  it('adds up with older rides, equally in total, per day and per route', () => {
    const trend = buildTrends([planned(), classic()], filter)
    expect(zoneOf(trend)).toEqual([7 + 11, 10 + 12, 10])
    expect(trend.buckets.at(-1)!.totals).toEqual(trend.current.totals)
    expect(trend.routes[0].totals).toEqual(trend.current.totals)
  })

  it('keeps the counted time of older rides, with or without a summary', () => {
    const entry = classic()
    expect(entry.sensorSummary).not.toHaveProperty('targetTime')
    const { sensorSummary: _, ...bare } = entry
    for (const old of [entry, bare]) expect(zoneOf(buildTrends([old], filter))).toEqual([11, 12, 0])
  })

  it('distinguishes nothing measured, and no pulse goal, from zero seconds inside', () => {
    const missed = planned({ workout: workoutOf([pulse(170, 180), 12]) })
    expect(zoneOf(buildTrends([missed], filter))).toEqual([0, 12, 12])
    const silent = listed(ridden([undefined, 12]), { workout: workoutOf([zone, 12]), pulseZone: global })
    const untargeted = planned({ workout: workoutOf([watts(150), 12]) })
    for (const entry of [silent, untargeted])
      expect(zoneOf(buildTrends([entry], filter))).toEqual([null, 0, 0])
  })

  it('invents nothing from a missing, stale or impossible summary', () => {
    const entry = planned()
    const good = entry.sensorSummary!
    const time = (measuredSeconds: number, insideSeconds: number) => ({
      ...good,
      targetTime: { measuredSeconds, insideSeconds },
    })
    const { targetTime: _, ...before } = good
    const bad: (SensorStats | undefined)[] = [
      undefined,
      before,
      { ...good, revision: 7 },
      { ...good, id: 'other' },
      { ...good, source: 'demo' },
      time(5, 6),
      time(13, 6),
      time(NaN, 0),
      time(5, -1),
    ]
    for (const sensorSummary of bad)
      expect(zoneOf(buildTrends([{ ...entry, sensorSummary }], filter))).toEqual([null, 0, 0])
    const demo = planned({ source: 'demo' })
    expect(demo.sensorSummary).not.toHaveProperty('targetTime')
    expect(zoneOf(buildTrends([demo], { ...filter, source: 'demo' }))).toEqual([null, 0, 0])
  })
})

describe('in the journal', () => {
  it('saves, lists and imports the time without loading a series', async () => {
    const journal = new Journal('target-time-' + crypto.randomUUID())
    const load = vi.spyOn(journal, 'load')
    const save = async (entry: Entry, bike: RideEngine) => {
      const {
        state: _,
        status: __,
        revision: ___,
        updatedAt: ____,
        sensorSummary: _____,
        ...rest
      } = entry
      return journal.append(rest, bike.snapshot(), 'saved', 0, bike.samples)
    }
    const bike = ridden([125, 4], [125, 2], [125, 3], [145, 3])
    await save(planned(), bike)
    expect(zoneOf(buildTrends(await journal.list(), filter))).toEqual([7, 10, 10])

    const archive = await exportArchive(journal)
    const copy = new Journal('target-time-' + crypto.randomUUID())
    await (await previewArchive(copy, archive.blob)).apply()
    expect(zoneOf(buildTrends(await copy.list(), filter))).toEqual([7, 10, 10])

    // A damaged workout costs neither the ride nor its other values, and gets no replacement.
    load.mockClear()
    await save(damaged(), bike)
    const trend = buildTrends(await journal.list(), filter)
    expect(trend.current.totals).toMatchObject({ count: 2, seconds: 24, heartRateSeconds: 24 })
    expect(zoneOf(trend)).toEqual([7, 10, 10])
    expect(load).not.toHaveBeenCalled()
    expect((await journal.load('damaged')).samples).toHaveLength(12)
  })

  it('stores two numbers per ride, however long it is, and reads no workout for 1000 rides', () => {
    const goals = Array.from({ length: 60 }, (_, i): [Goal, number] => [pulse(100 + i, 130 + i), 60])
    const long = listed(ridden([125, 3600]), { workout: workoutOf(...goals) })
    const keys = (entry: Entry) => [
      Object.keys(entry.sensorSummary!),
      Object.keys(entry.sensorSummary!.targetTime!),
    ]
    expect(keys(long)).toEqual(keys(planned()))
    expect(JSON.stringify(long.sensorSummary).length).toBeLessThan(300)

    let opened = 0
    const workout = new Proxy(long.workout!, {
      get(target, key, self) {
        opened++
        return Reflect.get(target, key, self)
      },
    })
    const rides = Array.from({ length: 1000 }, (_, i): Entry => {
      const id = 'ride-' + i
      return { ...long, id, workout, sensorSummary: { ...long.sensorSummary!, id } }
    })
    const { insideSeconds, measuredSeconds } = long.sensorSummary!.targetTime!
    expect([insideSeconds, measuredSeconds]).toEqual([26 * 60, 3600])
    expect(zoneOf(buildTrends(rides, filter))).toEqual([1_560_000, 3_600_000, 3_600_000])
    expect(opened).toBe(0)
  })
})

describe('name in the trend', () => {
  beforeEach(() => {
    vi.stubGlobal('innerWidth', 1440)
    vi.stubGlobal('innerHeight', 900)
  })
  afterEach(() => vi.unstubAllGlobals())
  const nothing = () => {}
  function shown(...entries: Entry[]) {
    const trends = buildTrends(entries, filter)
    const html = renderToStaticMarkup(
      createElement(TrendView, {
        source: 'trainer',
        setSource: nothing,
        days: 7,
        setDays: nothing,
        trends,
        filter: nothing,
        resetFilter: nothing,
        openRides: [],
        hasActivity: true,
        loading: false,
        busy: false,
        sample: false,
        toggleSample: nothing,
        show: nothing,
        close: nothing,
        notes: null,
      }),
    )
    return ['Zone 2', 'Im Pulsziel'].filter((name) => html.includes(name))
  }
  it('says Zone 2 only if the global zone alone judged both compared periods', () => {
    expect(shown(classic())).toEqual(['Zone 2'])
    expect(shown(planned())).toEqual(['Im Pulsziel'])
    expect(shown(planned(), classic())).toEqual(['Im Pulsziel'])
    expect(shown(classic(), planned({ startedAt: lastWeek }))).toEqual(['Im Pulsziel'])
    expect(shown(classic(), damaged())).toEqual(['Zone 2'])
    expect(shown(damaged())).toEqual([])
  })
})
