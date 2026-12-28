import { describe, expect, it } from 'vitest'
import { RideEngine, type Reading, type RideFrame } from '../ride'
import type { Activity } from '../storage/journal'
import {
  createWorkout,
  decodeWorkout,
  dispatch,
  restoreWorkout,
  storeWorkout,
  view,
  type Event,
  type Plan,
  type Section,
  type StoredWorkout,
} from '../workout'
import { free, freeze, limits, watts, zone } from '../workout/testing'
import { activitySeries } from './analysis'
import { summarizeWorkout } from './workoutSummary'

// Entirely synthetic numbers, no training advice.
const flat = () => 0
const config = { weightKg: 70, bikeKg: 8, ftp: 200 }
type Command = Event extends infer E ? (E extends { at: unknown } ? Omit<E, 'at'> : E) : never

/** The real engine and the real machine on one riding time. */
function bike(before = 0) {
  let engine = new RideEngine(config, flat)
  engine.advance(before, { powerW: 90 })
  let state: ReturnType<typeof createWorkout>
  let atMs = 1_000
  const send = (event: Command) => {
    const outcome = dispatch(state, { at: view(state).section, ...event } as Event)
    expect(outcome.refused).toBeUndefined()
    state = outcome.state
  }
  const tick = (reading: Partial<Reading>, riding = true) =>
    send({
      type: 'tick',
      atMs,
      activeSeconds: engine.frame.seconds,
      riding,
      connected: true,
      heartRateAgeSeconds: 0,
      ...reading,
    })
  const series = () => {
    const snapshot = engine.snapshot()
    return activitySeries({
      entry: { state: snapshot },
      samples: snapshot.samples,
    } as unknown as Activity)
  }
  return {
    send,
    start: (plan: Plan) => void (state = createWorkout(plan, engine.frame.seconds)),
    ride(seconds: number, reading: Reading, step = 0.25) {
      for (let left = seconds; left > 1e-9; left -= step) {
        const dt = Math.min(step, left)
        engine.advance(dt, reading)
        atMs += dt * 1000
        tick(reading)
      }
    },
    pause(seconds: number) {
      tick({}, false)
      atMs += seconds * 1000
      tick({}, false)
    },
    engage(reading: Reading) {
      tick(reading)
      send({ type: 'engage', atMs, ...limits })
    },
    reload() {
      engine = RideEngine.restore(JSON.parse(JSON.stringify(engine.snapshot())), flat)
      const restored = restoreWorkout(
        JSON.parse(JSON.stringify(storeWorkout(state))),
        engine.frame.seconds,
      )
      if (!restored.ok) throw new Error(restored.problem)
      state = restored.state
    },
    get stored() {
      return storeWorkout(state)
    },
    series,
    get summary() {
      const workout = freeze(storeWorkout(state))
      expect(decodeWorkout(workout).ok).toBe(true)
      return summarizeWorkout(workout, freeze([...series()]), engine.frame.seconds)!
    },
  }
}

const frame = (seconds: number, powerW: number, heartRateBpm?: number) =>
  ({ seconds, powerW, heartRateBpm }) as RideFrame
const whole = (count: number, powerW = 100, heartRateBpm?: number) =>
  Array.from({ length: count }, (_, i) => frame(i + 1, powerW, heartRateBpm))
const section = (from: number, to?: number, more: Partial<Section> = {}): Section => ({
  phase: 'main',
  goal: watts(150),
  begunBy: from ? 'change' : 'plan',
  from,
  ...(to !== undefined && { to }),
  ...more,
})
const stored = (sections: Section[], clock: number): StoredWorkout => {
  const workout = {
    version: 2,
    sections,
    requests: [],
    clock,
    ceilingWatts: null,
    heldWatts: null,
  } as const
  expect(decodeWorkout(workout).ok).toBe(true)
  return freeze({ ...workout, requests: [] })
}

describe('a recorded ride', () => {
  it('separates warm-up, main part, cooldown and free riding with their own measurements', () => {
    const b = bike()
    b.start({
      warmup: { goal: watts(80), seconds: 10 },
      main: { goal: zone, seconds: 20 },
      cooldown: { goal: free, seconds: 5 },
    })
    b.ride(10, { powerW: 70, heartRateBpm: 100 })
    b.ride(5, { powerW: 130, heartRateBpm: 119 })
    b.ride(5, { powerW: 130, heartRateBpm: 120 })
    b.ride(6, { powerW: 140, heartRateBpm: 130 })
    b.ride(4, { powerW: 140, heartRateBpm: 131 })
    b.ride(5, { powerW: 0, heartRateBpm: 125 })
    b.ride(2.5, { powerW: 60 })
    const summary = b.summary
    expect(summary).toEqual([
      {
        phase: 'warmup',
        begunBy: 'plan',
        goal: watts(80),
        plannedSeconds: 10,
        from: 0,
        to: 10,
        seconds: 10,
        mixedSeconds: 0,
        power: { measuredSeconds: 10, meanWatts: 70 },
        heartRate: { measuredSeconds: 10, meanBpm: 100 },
      },
      {
        phase: 'main',
        begunBy: 'plan',
        goal: zone,
        plannedSeconds: 20,
        from: 10,
        to: 30,
        seconds: 20,
        mixedSeconds: 0,
        power: { measuredSeconds: 20, meanWatts: 135 },
        heartRate: {
          measuredSeconds: 20,
          meanBpm: (5 * 119 + 5 * 120 + 6 * 130 + 4 * 131) / 20,
          zone: { belowSeconds: 5, insideSeconds: 11, aboveSeconds: 4 },
        },
      },
      expect.objectContaining({
        phase: 'cooldown',
        // Zero watts were measured, they are not missing.
        power: { measuredSeconds: 5, meanWatts: 0 },
        heartRate: { measuredSeconds: 5, meanBpm: 125 },
      }),
      {
        phase: 'free',
        begunBy: 'plan',
        goal: free,
        from: 35,
        to: 37.5,
        seconds: 2.5,
        mixedSeconds: 0,
        power: { measuredSeconds: 2.5, meanWatts: 60 },
      },
    ])
  })

  it('starts in the middle of a ride and leaves out what came before', () => {
    const b = bike(12.5)
    b.start({ main: { goal: watts(150) } })
    b.ride(4, { powerW: 110 })
    expect(b.summary).toMatchObject([
      {
        from: 12.5,
        seconds: 4,
        mixedSeconds: 0.5,
        power: { measuredSeconds: 3.5, meanWatts: 110 },
      },
    ])
  })

  it('keeps every changed goal apart, whatever its watts and bounds were', () => {
    const b = bike()
    b.start({ main: { goal: zone } })
    b.ride(8, { powerW: 100, heartRateBpm: 125 })
    b.send({ type: 'change', now: { goal: { ...zone, min: 126, max: 136 } } })
    b.ride(6, { powerW: 100, heartRateBpm: 125 })
    b.send({ type: 'change', now: { goal: watts(160), seconds: 60 } })
    b.ride(3, { powerW: 101, heartRateBpm: 125 })
    const [before, bounds, power] = b.summary
    expect(before.heartRate!.zone).toEqual({ belowSeconds: 0, insideSeconds: 8, aboveSeconds: 0 })
    expect(bounds.heartRate!.zone).toEqual({ belowSeconds: 6, insideSeconds: 0, aboveSeconds: 0 })
    expect(bounds).toMatchObject({ phase: 'main', begunBy: 'change', from: 8, to: 14 })
    // Ended by the ride long before its plan.
    expect(power).toMatchObject({ plannedSeconds: 60, seconds: 3, goal: watts(160) })
    expect(power.power!.meanWatts).toBe(101)
    expect(power.heartRate).not.toHaveProperty('zone')
  })

  it('never reports a requested figure as measured', () => {
    const b = bike()
    b.start({ main: { goal: watts(150) } })
    b.engage({ powerW: 97 })
    b.ride(5, { powerW: 97 })
    expect(b.stored.requests[0].watts).toBe(150)
    expect(b.summary[0].power).toEqual({ measuredSeconds: 5, meanWatts: 97 })
    // Nothing recorded at all, although both goal and request exist.
    const [silent] = summarizeWorkout(b.stored, [], 5)!
    expect(silent).toMatchObject({ seconds: 5, mixedSeconds: 0, goal: watts(150) })
    expect(silent).not.toHaveProperty('power')
    expect(silent).not.toHaveProperty('heartRate')
  })

  it('has no pulse and no zone without a pulse, even for a pulse goal', () => {
    const b = bike()
    b.start({ main: { goal: zone } })
    b.ride(30, { powerW: 120 })
    expect(b.summary[0].power!.measuredSeconds).toBe(30)
    expect(b.summary[0]).not.toHaveProperty('heartRate')
  })

  it('weights the pulse by its own time when the strap drops out', () => {
    const b = bike()
    b.start({ main: { goal: zone } })
    b.ride(4, { powerW: 100, heartRateBpm: 110 })
    // The second in which the pulse returns has no mean either.
    b.ride(10.5, { powerW: 100 })
    b.ride(1.75, { powerW: 100, heartRateBpm: 128 })
    expect(b.summary[0].power!.measuredSeconds).toBe(16.25)
    expect(b.summary[0].heartRate).toEqual({
      measuredSeconds: 5.25,
      meanBpm: (4 * 110 + 1.25 * 128) / 5.25,
      zone: { belowSeconds: 4, insideSeconds: 1.25, aboveSeconds: 0 },
    })
  })

  it('weights the last partial second by its length', () => {
    const b = bike()
    b.start({ main: { goal: watts(150) } })
    b.ride(2, { powerW: 100 })
    b.ride(0.5, { powerW: 200, heartRateBpm: 140 })
    expect(b.summary[0].power).toEqual({ measuredSeconds: 2.5, meanWatts: 120 })
    expect(b.summary[0].heartRate).toEqual({ measuredSeconds: 0.5, meanBpm: 140 })
  })

  it('does not count a pause, and separates a command given during it', () => {
    const b = bike()
    b.start({ main: { goal: watts(150) } })
    b.ride(5, { powerW: 100 })
    b.pause(600)
    b.ride(5, { powerW: 120 })
    b.pause(60)
    b.send({ type: 'change', now: { goal: watts(90) } })
    b.pause(60)
    b.ride(5, { powerW: 80 })
    expect(b.summary).toMatchObject([
      { from: 0, to: 10, power: { measuredSeconds: 10, meanWatts: 110 } },
      { from: 10, to: 15, power: { measuredSeconds: 5, meanWatts: 80 } },
    ])
  })

  it('continues a restored ride in the same section without counting anything twice', () => {
    const run = (reload: boolean) => {
      const b = bike(3.25)
      b.start({ warmup: { goal: watts(80), seconds: 10 }, main: { goal: zone } })
      b.ride(7.5, { powerW: 75, heartRateBpm: 100 })
      if (reload) b.reload()
      b.ride(9, { powerW: 125, heartRateBpm: 122 })
      return b.summary
    }
    expect(run(true)).toEqual(run(false))
    expect(run(true).map(({ phase, seconds }) => [phase, seconds])).toEqual([
      ['warmup', 10],
      ['main', 6.5],
    ])
  })

  it('omits a section that was entered but never ridden', () => {
    const b = bike()
    b.start({ main: { goal: watts(100), seconds: 10 } })
    expect(b.summary).toEqual([])
    b.ride(10, { powerW: 100 })
    expect(b.stored.sections).toHaveLength(2)
    expect(b.summary.map(({ phase }) => phase)).toEqual(['main'])
  })
})

describe('boundaries inside a recorded second', () => {
  it('gives the shared mean to neither side', () => {
    const b = bike()
    b.start({ main: { goal: watts(150) } })
    b.ride(5.25, { powerW: 100, heartRateBpm: 120 })
    b.send({ type: 'change', now: { goal: watts(200) } })
    b.ride(4.75, { powerW: 300, heartRateBpm: 160 })
    expect(b.series()[5].powerW).toBeCloseTo(250)
    expect(b.summary).toMatchObject([
      { seconds: 5.25, mixedSeconds: 0.25, power: { measuredSeconds: 5, meanWatts: 100 } },
      { seconds: 4.75, mixedSeconds: 0.75, power: { measuredSeconds: 4, meanWatts: 300 } },
    ])
  })

  it('lists several sections within one second without inventing values for them', () => {
    const b = bike()
    b.start({ main: { goal: watts(150) } })
    b.ride(2.25, { powerW: 100, heartRateBpm: 120 })
    b.send({ type: 'change', now: { goal: zone } })
    b.ride(0.25, { powerW: 110, heartRateBpm: 125 })
    b.send({ type: 'change', now: { goal: watts(170) } })
    b.ride(0.25, { powerW: 120, heartRateBpm: 126 })
    b.send({ type: 'change', now: { goal: watts(180) } })
    b.ride(1.5, { powerW: 130, heartRateBpm: 127 })
    const summary = b.summary
    expect(summary.map(({ seconds }) => seconds)).toEqual([2.25, 0.25, 0.25, 1.5])
    expect(summary.map(({ mixedSeconds }) => mixedSeconds)).toEqual([0.25, 0.25, 0.25, 0.25])
    expect(summary.map(({ power }) => power?.meanWatts)).toEqual([100, undefined, undefined, 130])
    expect(summary[1]).not.toHaveProperty('heartRate')
  })

  it('takes rounding of the clock for the same instant', () => {
    const summary = summarizeWorkout(
      stored([section(0, 3 + 4e-13), section(3 + 4e-13, 6 - 4e-13), section(6 - 4e-13)], 9),
      whole(9),
      9,
    )!
    expect(summary.map(({ mixedSeconds }) => mixedSeconds)).toEqual([0, 0, 0])
    expect(summary.map(({ power }) => power!.measuredSeconds)).toEqual([3, 3, 3])
  })

  it('never lets one section leak into another, on 150 random rides', () => {
    let seed = 7
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    for (let n = 0; n < 150; n++) {
      const b = bike(random() * 5)
      b.start({ main: { goal: watts(500) } })
      const count = 1 + Math.floor(random() * 8)
      const lengths: number[] = []
      for (let i = 0; i < count; i++) {
        if (i) b.send({ type: 'change', now: { goal: watts(500 + i) } })
        lengths.push(0.05 + random() * (random() < 0.4 ? 1 : 12))
        // Each section has its own steady reading, so any foreign share would show.
        b.ride(lengths[i], { powerW: 100 + 10 * i, heartRateBpm: 100 + i }, 0.05 + random())
      }
      const summary = b.summary
      expect(summary).toHaveLength(count)
      summary.forEach(({ seconds, mixedSeconds, power, heartRate }, i) => {
        expect(seconds).toBeCloseTo(lengths[i], 6)
        expect(mixedSeconds + (power?.measuredSeconds ?? 0)).toBeCloseTo(seconds, 5)
        expect(mixedSeconds).toBeLessThan(2)
        if (seconds >= 2) expect(power).toBeDefined()
        if (power) expect(power.meanWatts).toBeCloseTo(100 + 10 * i, 6)
        if (heartRate) expect(heartRate.meanBpm).toBeCloseTo(100 + i, 6)
      })
    }
  })
})

describe('incomplete or unsuitable data', () => {
  it('does not stretch a reading over missing seconds', () => {
    const frames = [...whole(3, 100, 120), frame(10, 200, 150), frame(10.5, 200, 150)]
    const [only] = summarizeWorkout(stored([section(0, undefined, { goal: zone })], 12), frames, 12)!
    expect(only).toMatchObject({ seconds: 12, mixedSeconds: 0 })
    expect(only.power).toEqual({ measuredSeconds: 4.5, meanWatts: (3 * 100 + 1.5 * 200) / 4.5 })
    expect(only.heartRate!.zone).toEqual({ belowSeconds: 0, insideSeconds: 3, aboveSeconds: 1.5 })
  })

  it('leaves unusable and repeated frames out', () => {
    const frames = [
      frame(1, 100, 120),
      frame(1, 900, 200),
      frame(2, NaN, 0),
      frame(NaN, 900, 200),
      frame(3, 100, NaN),
    ]
    const [only] = summarizeWorkout(stored([section(0)], 3), frames, 3)!
    expect(only.power).toEqual({ measuredSeconds: 2, meanWatts: 100 })
    expect(only.heartRate).toEqual({ measuredSeconds: 1, meanBpm: 120 })
  })

  it('refuses a riding time before the workout, as restoring does', () => {
    const workout = stored([section(0)], 10)
    for (const seconds of [9.5, -1, NaN, Infinity])
      expect(summarizeWorkout(workout, whole(10), seconds)).toBeUndefined()
    expect(summarizeWorkout(workout, whole(10), 10)).toHaveLength(1)
  })

  it('runs an open section on, but none beyond its plan', () => {
    const open = summarizeWorkout(stored([section(0)], 5), whole(20), 20)!
    expect(open[0]).toMatchObject({ to: 20, power: { measuredSeconds: 20 } })
    const planned = summarizeWorkout(stored([section(0, undefined, { seconds: 8 })], 5), whole(20), 20)!
    expect(planned).toHaveLength(1)
    expect(planned[0]).toMatchObject({ to: 8, power: { measuredSeconds: 8 } })
  })

  it('visits every recorded second once, however many sections there are', () => {
    const hours = 6 * 3600
    let reads = 0
    const frames = whole(hours).map((f) => ({
      ...f,
      get seconds() {
        reads++
        return f.seconds
      },
    }))
    const sections = Array.from({ length: 100 }, (_, i) =>
      section(i * 216, i < 99 ? (i + 1) * 216 : undefined),
    )
    const summary = summarizeWorkout(stored(sections, hours), frames, hours)!
    expect(summary.every(({ power }) => power!.measuredSeconds === 216)).toBe(true)
    expect(reads).toBe(hours)
  })
})
