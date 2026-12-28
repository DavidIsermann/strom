import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { RideEngine, type RideFrame } from '../ride'
import { exportArchive, previewArchive } from '../storage/archive'
import { Journal, type Activity, type Session } from '../storage/journal'
import { activitySensors, buildTrends } from '../trends'
import { workoutReport } from '../ui/workoutSections'
import {
  decodeWorkout,
  restoreWorkout,
  storeWorkout,
  type Plan,
  type Section,
  type StoredWorkout,
} from '../workout'
import { free, freeze, rig, watts, zone } from '../workout/testing'
import { activitySeries } from './analysis'
import type { PulseSession, PulseTarget } from './pulse'
import { rideTargets, targetSecond, type RideTargets } from './sectionTargets'

// Entirely synthetic numbers, no training advice.
const config = { weightKg: 70, bikeKg: 8, ftp: 200 }
const global = { target: { min: 90, max: 200 }, measuredSeconds: 10, inZoneSeconds: 9 }
const pulse = (min: number, max: number) => ({ ...zone, min, max })
const session: Session = {
  id: 'ride',
  source: 'trainer',
  route: 'city',
  startM: 0,
  startedAt: Date.UTC(2026, 0, 2),
  pauses: [],
  calibrated: false,
  targetMinutes: 0,
}

/** Consecutive parts of the main phase, each `[goal, seconds]`. The last one is running. */
function workoutOf(...parts: [Section['goal'], number][]): StoredWorkout {
  let clock = 0
  const sections = parts.map(([goal, seconds], i): Section => {
    const from = clock
    clock += seconds
    return {
      phase: 'main',
      goal,
      begunBy: i ? 'change' : 'plan',
      from,
      ...(i < parts.length - 1 && { to: clock }),
    }
  })
  const workout: StoredWorkout = {
    version: 2,
    sections,
    requests: [],
    clock,
    ceilingWatts: null,
    heldWatts: null,
  }
  expect(decodeWorkout(workout).ok).toBe(true)
  return workout
}
function ridden(...parts: [bpm: number | undefined, seconds: number][]) {
  const engine = new RideEngine(config, () => 0)
  for (const [heartRateBpm, seconds] of parts) engine.advance(seconds, { powerW: 100, heartRateBpm })
  return engine
}
function activityOf(engine: RideEngine, more: Partial<PulseSession> = {}): Activity {
  const { samples, ...rest } = engine.snapshot()
  const state = { ...rest, samples: [] }
  const entry = { ...session, ...more, updatedAt: 0, status: 'saved' as const, revision: 1, state }
  return freeze({ entry, samples: [...samples] })
}
function known<K extends RideTargets['kind']>(targets: RideTargets, kind: K) {
  expect(targets.kind).toBe(kind)
  return targets as Extract<RideTargets, { kind: K }>
}
const secondsOf = (activity: Activity, spans: Parameters<typeof targetSecond>[0]) =>
  activitySeries(activity).map((frame) => targetSecond(spans, frame))

/** 4 s at 120–130, 3 s of fixed watts, then 140–150 with a boundary inside the eleventh second. */
const changing = () =>
  activityOf(ridden([125, 4], [125, 3], [125, 3.5], [145, 3], [undefined, 1], [155, 1.25]), {
    workout: workoutOf([zone, 4], [watts(150), 3], [pulse(110, 120), 3.5], [pulse(140, 150), 5.25]),
    pulseZone: global,
  })

describe('a ride with a workout', () => {
  it('judges every second by the target of its own section', () => {
    const activity = changing()
    const { spans, sections, time } = known(rideTargets(activity), 'sections')
    expect(sections).toHaveLength(4)
    expect(spans).toEqual([
      { from: 0, to: 4, target: { min: 120, max: 130 } },
      { from: 7, to: 10.5, target: { min: 110, max: 120 } },
      { from: 10.5, to: 15.75, target: { min: 140, max: 150 } },
    ])
    const position = secondsOf(activity, spans).map((second) => {
      if (!second) return '-'
      const { target, zone } = second
      if (!zone) return target.min + ' ?'
      const { belowSeconds, insideSeconds, aboveSeconds } = zone
      expect([belowSeconds, insideSeconds, aboveSeconds].filter(Boolean)).toHaveLength(1)
      return target.min + (belowSeconds ? ' <' : aboveSeconds ? ' >' : ' =')
    })
    // The same 125 bpm is inside, without a target and above. Second 11 belongs to two sections.
    expect(position).toEqual([
      ...Array(4).fill('120 ='),
      ...Array(3).fill('-'),
      ...Array(3).fill('110 >'),
      '-',
      ...Array(2).fill('140 ='),
      // Mean of a second with 0.5 s of pulse on one side only is not recorded.
      '140 ?',
      '140 ?',
      '140 >',
    ])
    expect(time).toEqual({ measuredSeconds: 4 + 3 + 2 + 0.75, insideSeconds: 4 + 2 })
  })

  it('has no target without a pulse goal and does not borrow the global zone', () => {
    const activity = activityOf(ridden([125, 10]), {
      workout: workoutOf([watts(150), 5], [free, 5]),
      pulseZone: global,
    })
    const targets = known(rideTargets(activity), 'sections')
    expect(targets.spans).toEqual([])
    expect(targets).not.toHaveProperty('time')
    expect(secondsOf(activity, targets.spans).some(Boolean)).toBe(false)
  })

  it('adds the target of the ride only up to the start of a later workout', () => {
    const { sections, ...rest } = workoutOf([zone, 6], [watts(150), 4])
    const workout: StoredWorkout = { ...rest, sections: [{ ...sections[0], from: 4 }, sections[1]] }
    const pulseZone = { target: { min: 90, max: 100 }, measuredSeconds: 4, inZoneSeconds: 3 }
    const engine = ridden([95, 4], [125, 6])
    const targets = known(rideTargets(activityOf(engine, { workout, pulseZone })), 'sections')
    expect(targets.sections.map(({ from }) => from)).toEqual([4, 6])
    expect(targets.spans).toEqual([
      { from: 0, to: 4, target: { min: 90, max: 100 } },
      { from: 4, to: 6, target: { min: 120, max: 130 } },
    ])
    expect(targets.time).toEqual({ measuredSeconds: 4 + 2, insideSeconds: 3 + 2 })
    // It cannot have been measured for longer than it applied.
    const damaged = { ...pulseZone, measuredSeconds: 5 }
    expect(rideTargets(activityOf(engine, { workout, pulseZone: damaged }))).toEqual({
      kind: 'invalid',
      problem: 'pulse-zone',
    })
  })

  it('names a target without any measured pulse, but no time', () => {
    const activity = activityOf(ridden([undefined, 10]), { workout: workoutOf([zone, 10]) })
    const targets = known(rideTargets(activity), 'sections')
    expect(targets.spans).toHaveLength(1)
    expect(targets).not.toHaveProperty('time')
    expect(secondsOf(activity, targets.spans)[0]).toEqual({ target: { min: 120, max: 130 } })
  })

  it('takes a rounded boundary for the same instant, as the summary does', () => {
    for (const shift of [-4e-13, 4e-13]) {
      const activity = activityOf(ridden([125, 6]), {
        workout: workoutOf([zone, 3 + shift], [pulse(140, 150), 3 - shift]),
      })
      const { spans, time } = known(rideTargets(activity), 'sections')
      const mins = secondsOf(activity, spans).map((second) => second?.target.min)
      expect(mins).toEqual([120, 120, 120, 140, 140, 140])
      expect(time).toEqual({ measuredSeconds: 6, insideSeconds: 3 })
    }
  })

  it('adds up to the summary second by second, on 100 random rides', () => {
    let seed = 11
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    for (let n = 0; n < 100; n++) {
      const goals: [Section['goal'], number][] = []
      const pulses: [number | undefined, number][] = []
      for (let i = 0; i < 1 + random() * 8; i++) {
        const seconds = 0.05 + random() * (random() < 0.4 ? 1 : 12)
        const min = 100 + Math.floor(random() * 40)
        goals.push([random() < 0.3 ? watts(100) : pulse(min, min + 10), seconds])
        pulses.push([random() < 0.2 ? undefined : 100 + random() * 50, seconds])
      }
      const engine = ridden(...pulses)
      const workout = { ...workoutOf(...goals), clock: engine.frame.seconds }
      const activity = activityOf(engine, { workout })
      const { spans, time } = known(rideTargets(activity), 'sections')
      let inside = 0
      let measured = 0
      for (const second of secondsOf(activity, spans)) {
        if (!second?.zone) continue
        const { belowSeconds, insideSeconds, aboveSeconds } = second.zone
        inside += insideSeconds
        measured += belowSeconds + insideSeconds + aboveSeconds
      }
      expect(inside).toBeCloseTo(time?.insideSeconds ?? 0, 6)
      expect(measured).toBeCloseTo(time?.measuredSeconds ?? 0, 6)
    }
  })
})

describe('a workout stored before the end of the ride', () => {
  /** The same ride in the report, the week and the section dialog. */
  function counted(activity: Activity) {
    const report = known(rideTargets(activity), 'sections')
    const entry = { ...activity.entry, sensorSummary: activitySensors(activity) }
    const now = session.startedAt + 86_400_000
    const { totals } = buildTrends([entry], { source: 'trainer', days: 7, now }).current
    const dialog = workoutReport(activity)
    if (typeof dialog === 'string') throw new Error(dialog)
    const rows = dialog.groups.flatMap((group) => group.rows)
    expect(report.sections.map(({ phase, from, to }) => [phase, from, to])).toEqual(
      rows.map(({ phase, from, to }) => [phase, from, to]),
    )
    return {
      report: report.time,
      // Without a measurement the week has no value and the dialog counts nothing.
      week: totals.zoneMeasuredSeconds
        ? { measuredSeconds: totals.zoneMeasuredSeconds, insideSeconds: totals.zone2Seconds }
        : undefined,
      dialog: dialog.pulse?.measuredSeconds ? dialog.pulse : undefined,
    }
  }
  /** Rides the plan up to `clock` and stores it there. */
  function storedAt(plan: Plan, clock: number, step = 0.5) {
    const ride = rig(plan)
    ride.ride(clock, step)
    const workout = storeWorkout(ride.state)
    expect(workout.clock).toBeCloseTo(clock, 6)
    return workout
  }
  const plan: Plan = {
    warmup: { goal: watts(100), seconds: 600 },
    main: { goal: pulse(135, 145), seconds: 1200 },
  }

  it.each([
    [598, 660, 60],
    [599.5, 604, 4],
    // Stored in time, at the boundary and after it, the same ride gives the same result.
    [600, 660, 60],
    [660, 660, 60],
    // The warm-up was still running at the end.
    [598, 600, 0],
  ])('stored at %d s of a ride of %d s counts %d s everywhere', (clock, seconds, inside) => {
    const engine = ridden([110, 600], [140, seconds - 600])
    const activity = activityOf(engine, { workout: storedAt(plan, clock), pulseZone: global })
    const time = inside ? { measuredSeconds: inside, insideSeconds: inside } : undefined
    expect(counted(activity)).toEqual({ report: time, week: time, dialog: time })
  })

  it('passes several phases and ends the target with its own phase', () => {
    const short: Plan = {
      warmup: { goal: watts(80), seconds: 10 },
      main: { goal: pulse(135, 145), seconds: 20 },
      cooldown: { goal: watts(60), seconds: 10 },
    }
    const engine = ridden([140, 22], [110, 8], [140, 15])
    const activity = activityOf(engine, { workout: storedAt(short, 4) })
    const time = { measuredSeconds: 20, insideSeconds: 12 }
    expect(counted(activity)).toEqual({ report: time, week: time, dialog: time })
    const { spans } = known(rideTargets(activity), 'sections')
    expect(spans).toEqual([{ from: 10, to: 30, target: { min: 135, max: 145 } }])
  })

  it('agrees on 60 random rides, wherever the workout was stored', () => {
    let seed = 23
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    let compared = 0
    for (let n = 0; n < 60; n++) {
      const lengths = [0, 0, 0].map(() => 5 + Math.floor(random() * 30))
      const min = 100 + Math.floor(random() * 40)
      const planned: Plan = {
        warmup: { goal: watts(100), seconds: lengths[0] },
        main: { goal: pulse(min, min + 10), seconds: lengths[1] },
        ...(random() < 0.5 && { cooldown: { goal: watts(60), seconds: lengths[2] } }),
      }
      const parts = Array.from({ length: 6 }, (): [number | undefined, number] => [
        random() < 0.2 ? undefined : 100 + random() * 50,
        1 + random() * 20,
      ])
      const engine = ridden(...parts)
      const steps = Math.floor(random() * engine.frame.seconds * 4)
      const activity = activityOf(engine, { workout: storedAt(planned, steps / 4, 0.25) })
      const { report, week, dialog } = counted(activity)
      expect(week).toEqual(report)
      expect(dialog).toEqual(report)
      if (report) compared++
    }
    expect(compared).toBeGreaterThan(40)
  })
})

describe('a ride without a workout', () => {
  it('keeps its single target and the time counted from live packets', () => {
    const activity = activityOf(ridden([85, 2], [95, 8]), { pulseZone: global })
    const { spans, time } = known(rideTargets(activity), 'ride')
    expect(spans).toEqual([{ from: 0, to: 10, target: global.target }])
    expect(time).toEqual({ measuredSeconds: 10, insideSeconds: 9 })
    const inside = secondsOf(activity, spans).map((second) => second!.zone!.insideSeconds)
    expect(inside).toEqual([0, 0, 1, 1, 1, 1, 1, 1, 1, 1])
  })

  it('names bounds without any measurement, but no time', () => {
    const pulseZone = { ...global, measuredSeconds: 0, inZoneSeconds: 0 }
    const targets = known(rideTargets(activityOf(ridden([undefined, 5]), { pulseZone })), 'ride')
    expect(targets.spans).toHaveLength(1)
    expect(targets).not.toHaveProperty('time')
  })

  it('has none for a ride without a zone and for a demo', () => {
    const none = { kind: 'none' }
    expect(rideTargets(activityOf(ridden([125, 5])))).toEqual(none)
    expect(rideTargets(activityOf(ridden([125, 5]), { pulseZone: undefined }))).toEqual(none)
    const demo = { source: 'demo', workout: workoutOf([zone, 5]), pulseZone: global } as const
    expect(rideTargets(activityOf(ridden([125, 5]), demo))).toEqual(none)
  })
})

describe('unusable stored targets', () => {
  it('reports a damaged workout instead of falling back to the global zone', () => {
    const good = workoutOf([zone, 10])
    const [only] = good.sections
    const cases: [unknown, string][] = [
      [null, 'version'],
      [{ ...good, version: 4 }, 'version'],
      [{ ...good, sections: [] }, 'sections'],
      [{ ...good, sections: [{ ...only, goal: pulse(130, 120) }] }, 'sections'],
      [{ ...good, clock: 11 }, 'riding-time'],
    ]
    for (const [workout, problem] of cases) {
      const more = { workout: workout as StoredWorkout, pulseZone: global }
      expect(rideTargets(activityOf(ridden([125, 10]), more))).toEqual({ kind: 'invalid', problem })
    }
  })

  it('reports a damaged global zone instead of a ride without a target', () => {
    for (const damage of [
      { target: { min: 150, max: 120 } as PulseTarget },
      { measuredSeconds: 99 },
      { inZoneSeconds: 11 },
    ])
      expect(
        rideTargets(activityOf(ridden([125, 10]), { pulseZone: { ...global, ...damage } })),
      ).toEqual({ kind: 'invalid', problem: 'pulse-zone' })
  })
})

it('gives the same result after a checkpoint, restoring and an archive', async () => {
  const live = changing()
  const old = activityOf(ridden([85, 2], [95, 8]), { id: 'old', pulseZone: global })
  const expected = rideTargets(live)

  const restored = restoreWorkout(live.entry.workout, live.entry.state.frame.seconds)
  if (!restored.ok) throw new Error(restored.problem)
  const entry = { ...live.entry, workout: storeWorkout(restored.state) }
  expect(rideTargets({ ...live, entry })).toEqual(expected)

  const source = new Journal('targets-' + crypto.randomUUID())
  for (const { entry, samples } of [live, old]) {
    const { state, status, updatedAt: _, revision: __, ...rest } = entry
    // First an interrupted ride, then the finished one.
    const open = await source.append(rest, { ...state, samples: [...samples] }, 'open', 0)
    expect(rideTargets(await source.load(entry.id))).toEqual(rideTargets({ entry, samples }))
    await source.append(rest, { ...state, samples: [] }, status, open.revision, samples)
  }
  const { blob } = await exportArchive(source)
  const copy = new Journal('targets-' + crypto.randomUUID())
  await (await previewArchive(copy, blob)).apply()
  expect(rideTargets(await copy.load('ride'))).toEqual(expected)
  expect(rideTargets(await copy.load('old'))).toEqual(rideTargets(old))
})

it('reads every second once and looks only at neighbouring sections', () => {
  const hours = 6 * 3600
  const count = 100
  const length = hours / count
  let reads = 0
  const samples = Array.from({ length: hours }, (_, i) => ({
    get seconds() {
      reads++
      return i + 1
    },
    powerW: 100,
    heartRateBpm: 125,
  })) as unknown as RideFrame[]
  const goals = Array.from({ length: count }, (_, i) => [pulse(100 + i, 126 + i), length] as const)
  const workout = workoutOf(
    ...goals.map(([goal, seconds]): [Section['goal'], number] => [goal, seconds]),
  )
  const entry = { source: 'trainer', workout, state: { frame: { seconds: hours }, partial: null } }
  const { spans, time } = known(rideTargets({ entry, samples } as unknown as Activity), 'sections')
  expect(reads).toBe(hours)
  expect(time).toEqual({ measuredSeconds: hours, insideSeconds: 26 * length })

  reads = 0
  let visited = 0
  const watched = new Proxy(spans, {
    get(list, key, self) {
      if (typeof key === 'string' && /^\d+$/.test(key)) visited++
      return Reflect.get(list, key, self)
    },
  })
  expect(targetSecond(watched, samples[hours - 1])!.target.min).toBe(199)
  expect(visited).toBeLessThan(12)
  expect(reads).toBeLessThan(12)
})
