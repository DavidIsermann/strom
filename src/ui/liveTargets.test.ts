import 'fake-indexeddb/auto'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { exportArchive, previewArchive } from '../storage/archive'
import { Journal } from '../storage/journal'
import { defaults, type Profile } from '../training/profile'
import { rideTargets } from '../training/sectionTargets'
import { Workout } from '../training/session'
import {
  createWorkout,
  dispatch,
  storeWorkout,
  view,
  type Goal,
  type Phase,
  type Plan,
  type Section,
} from '../workout'
import { free, watts, zone } from '../workout/testing'
import { Finish } from './Finish'
import { LiveRide } from './LiveRide'
import { liveBands, targetReader } from './liveTargets'

vi.stubGlobal('innerWidth', 1600)
vi.stubGlobal('innerHeight', 900)

// Entirely synthetic numbers, no training advice. The zone of the whole ride must never show.
const whole = { min: 90, max: 200 }
const pulse = (min: number, max: number): Goal => ({ ...zone, min, max })
const easy: Plan['warmup'] = { goal: watts(100), seconds: 20 }

/** A real ride with a real workout that is stored in the same step as the riding time. */
function start(
  plan: Plan | undefined,
  patch: Partial<Profile> = {},
  journal: unknown = { append: async () => ({ revision: 1 }) },
) {
  let ms = 0
  const ride = new Workout(journal as never, { ...defaults, pulseTarget: whole, ...patch }, () => ms)
  ride.devices.trainer = { name: 'Test', protocol: 'FTMS', disconnect: async () => {} }
  ride.receive('trainer', { powerW: 150 })
  ride.start('trainer')
  let state = plan && createWorkout(plan)
  const store = () => {
    if (state) ride.session!.session.workout = storeWorkout(state)
  }
  const follow = () => {
    if (!state) return
    const activeSeconds = ride.frame.seconds
    state = dispatch(state, {
      type: 'tick',
      atMs: ms,
      activeSeconds,
      riding: ride.running,
      connected: true,
    }).state
    store()
  }
  follow()
  return {
    ride,
    go(seconds: number, bpm?: number, stepMs = 500, each?: () => void) {
      for (let t = 0; t < seconds * 1000; t += stepMs) {
        ride.receive('trainer', { powerW: 150 })
        if (bpm) ride.receive('heart', { heartRateBpm: bpm })
        ms += stepMs
        ride.tick()
        follow()
        each?.()
      }
    },
    change(now: Phase) {
      const { state: next, refused } = dispatch(state!, {
        type: 'change',
        at: view(state!).section,
        now,
      })
      expect(refused).toBeUndefined()
      state = next
      store()
    },
  }
}
const plain = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
const liveHtml = (ride: Workout) =>
  renderToStaticMarkup(createElement(LiveRide, { ride, close: () => {} }))
const live = (ride: Workout) => plain(liveHtml(ride))
const finish = (ride: Workout) =>
  plain(renderToStaticMarkup(createElement(Finish, { ride, close: () => {}, saved: () => {} })))
const bandsOf = (ride: Workout) =>
  [...liveHtml(ride).matchAll(/class="lane-band" style="[^"]*width:([\d.]+)px/g)].map(([, w]) => +w)
/** The live count next to the report of the very same moment. */
function comparing(ride: Workout, read = targetReader()) {
  return () => {
    const report = rideTargets(ride.currentActivity()!)
    const now = read(ride.session!)
    if (report.kind !== 'sections' || now?.kind !== 'sections') throw new Error('no sections')
    expect(now.spans).toEqual(report.spans)
    expect(now.time === undefined).toBe(report.time === undefined)
    expect(now.time?.measuredSeconds ?? 0).toBeCloseTo(report.time?.measuredSeconds ?? 0, 9)
    expect(now.time?.insideSeconds ?? 0).toBeCloseTo(report.time?.insideSeconds ?? 0, 9)
    return now
  }
}

it('counts exactly like the report at every step, through changes, gaps and split seconds', () => {
  const { ride, go, change } = start({ warmup: easy, main: { goal: pulse(120, 130) } })
  const read = targetReader()
  let steps = 0
  const same = comparing(ride, read)
  const compare = () => {
    same()
    steps++
  }
  go(30, 125, 300, compare)
  change({ goal: pulse(140, 150) })
  go(10, 125, 300, compare)
  go(15, undefined, 700, compare)
  change({ goal: watts(150) })
  go(9, 145, 300, compare)
  change({ goal: pulse(140, 150) })
  go(12, 145, 300, compare)
  expect(steps).toBeGreaterThan(150)
  expect(read(ride.session!)).toMatchObject({ current: { min: 140, max: 150 } })
})

it('does not settle seconds that the workout has not passed yet', () => {
  const { ride, go } = start(undefined)
  go(20, 125)
  const section = { phase: 'main', begunBy: 'plan', goal: pulse(120, 130), from: 0 } as const
  const set = (sections: Section[], clock: number) => {
    const rest = { version: 2, ceilingWatts: null, heldWatts: null } as const
    ride.session!.session.workout = { ...rest, requests: [], sections, clock }
  }
  const read = targetReader()
  set([section], 10)
  expect(read(ride.session!)).toMatchObject({ time: { insideSeconds: 20 } })
  const next = { ...section, begunBy: 'change', goal: pulse(140, 150), from: 10 } as const
  set([{ ...section, to: 10 }, next], 20)
  expect(read(ride.session!)).toMatchObject({ time: { measuredSeconds: 20, insideSeconds: 10 } })
})

it('reads a long ride once and then only what is new', () => {
  const { ride, go } = start({ main: { goal: pulse(120, 130) } })
  go(600, 125)
  const { session, engine } = ride.session!
  let reads = 0
  const samples = new Proxy(engine.samples, {
    get(list, key) {
      if (typeof key === 'string' && /^\d+$/.test(key)) reads++
      return Reflect.get(list, key)
    },
  })
  const snapshot = engine.snapshot.bind(engine)
  const read = targetReader()
  read({ session, engine: { samples, snapshot } })
  expect(reads).toBeGreaterThanOrEqual(600)
  reads = 0
  for (let i = 0; i < 100; i++) read({ session, engine: { samples, snapshot } })
  expect(reads).toBe(0)
})

it('shows the time of all targets, and the target of the running section', () => {
  const { ride, go, change } = start({ main: { goal: pulse(120, 130) } })
  go(30, 125)
  expect(live(ride)).toContain('Im Pulsziel 00:30 Im Bereich')
  expect(live(ride)).toContain('Pulsziel 120–130')
  change({ goal: pulse(140, 150) })
  // Changed, but not ridden yet. The old target no longer applies.
  expect(live(ride)).toContain('Im Pulsziel 00:30 15 bpm darunter')
  go(30, 125)
  expect(live(ride)).toContain('Im Pulsziel 00:30 15 bpm darunter')
  expect(live(ride)).toContain('Pulsziel 140–150')
  expect(live(ride)).not.toMatch(/Zone 2|90–200/)
  expect(finish(ride)).toContain('Im Pulsziel 00:30')
  expect(finish(ride)).not.toContain('Zone 2')
})

it('keeps the time but no target in a section without one', () => {
  const { ride, go, change } = start({ main: { goal: pulse(120, 130) } })
  go(30, 125)
  change({ goal: watts(150) })
  go(60, 125)
  expect(live(ride)).toContain('Im Pulsziel 00:30 Gerade ohne Pulsziel')
  // Time without a target is no gap in the pulse.
  expect(live(ride)).not.toMatch(/mit Puls und Ziel|Pulsziel \d+–/)
  expect(finish(ride)).toContain('Im Pulsziel 00:30')
  // One band, that ends with its section: 30 of the 120 seconds that the page has room for.
  const [width, ...others] = bandsOf(ride)
  expect(others).toEqual([])
  expect(width).toBeCloseTo((1600 - 430 - 130) / 4, 0)
})

it('counts a lost signal neither inside nor outside and says how much was measured', () => {
  const { ride, go } = start({ main: { goal: pulse(120, 130) } })
  go(20, 125)
  go(40)
  const time = rideTargets(ride.currentActivity()!) as { time: { insideSeconds: number } }
  expect(time.time.insideSeconds).toBeLessThan(30)
  expect(live(ride)).toMatch(/Im Pulsziel 00:2\d Gerade kein Pulswert, mit Puls und Ziel 00:2\d/)
  expect(live(ride)).not.toContain('gemessen')
  // The strap is off, what was reached stays.
  expect(ride.pulse).toBeUndefined()
  expect(finish(ride)).toMatch(/Im Pulsziel 00:2\d/)
})

it('names no pulse target for a workout without one, and none before the first', () => {
  const { ride, go } = start({ warmup: easy, main: { goal: pulse(120, 130) } })
  go(10, 125)
  expect(live(ride)).not.toMatch(/Pulsziel|Zone 2/)
  expect(bandsOf(ride)).toEqual([])
  expect(finish(ride)).toContain('Höhenmeter')
  const open = start({ main: { goal: free } })
  open.go(10, 125)
  expect(live(open.ride)).not.toMatch(/Pulsziel|Zone 2/)
  expect(finish(open.ride)).toContain('Höhenmeter')
})

it('never replaces an unreadable plan by the zone of the whole ride', () => {
  const { ride, go } = start(undefined)
  go(20, 125)
  expect(live(ride)).toContain('In deiner Zone 2')
  ride.session!.session.workout = { version: 1 } as never
  expect(live(ride)).toContain('Im Pulsziel – Pulsziel nicht lesbar')
  expect(live(ride)).not.toMatch(/Zone 2|90–200/)
  expect(bandsOf(ride)).toEqual([])
  expect(finish(ride)).not.toMatch(/Zone 2|Im Pulsziel/)
})

const before = { min: 115, max: 128 }
const planned = { min: 130, max: 140 }
const later: Plan = { main: { goal: pulse(planned.min, planned.max) } }

it('keeps the time in the own zone from before a plan that begins during the ride', () => {
  const { ride, go } = start(undefined, { pulseTarget: before })
  go(600, 120)
  expect(live(ride)).toContain('In deiner Zone 2 10:00 Im Bereich')
  expect(ride.guideNow(later)).toBe(true)
  const compare = comparing(ride)
  expect(compare()).toMatchObject({ time: { insideSeconds: 600 }, current: planned })
  expect(live(ride)).toContain('Im Pulsziel 10:00 10 bpm darunter')
  go(60, 135, 500, compare)
  const time = { measuredSeconds: 660, insideSeconds: 660 }
  expect(compare()).toMatchObject({
    spans: [
      { from: 0, to: 600, target: before },
      { from: 600, to: 660, target: planned },
    ],
    time,
    current: planned,
  })
  expect(live(ride)).toContain('Im Pulsziel 11:00 Im Bereich')
  expect(live(ride)).toContain('Pulsziel 130–140')
  expect(live(ride)).not.toMatch(/Zone 2|115–128|mit Puls und Ziel/)
  expect(finish(ride)).toContain('Im Pulsziel 11:00')
  expect(bandsOf(ride)).toHaveLength(2)
})

it('counts split seconds, free riding, gaps and a second plan exactly like the archive', async () => {
  const journal = new Journal('live-' + crypto.randomUUID())
  const { ride, go } = start(undefined, { pulseTarget: before }, journal)
  // One reader from the free ride on, as on the open page, and one that only opens later.
  const read = targetReader()
  go(40.2, 120, 300, () => expect(read(ride.session!)).toBeUndefined())
  go(9.9, undefined, 300)
  go(10.5, 150, 300)
  expect(ride.frame.seconds % 1).toBeCloseTo(0.6)
  const begin = ride.frame.seconds
  expect(ride.guideNow(later)).toBe(true)
  const compare = comparing(ride, read)
  const first = compare()
  expect(first.spans).toEqual([{ from: 0, to: begin, target: before }])
  expect(first.time!.measuredSeconds).toBeLessThan(begin)
  expect(first.time!.insideSeconds).toBeLessThan(first.time!.measuredSeconds)

  go(20.1, 135, 300, compare)
  expect(ride.changeGoal({ type: 'free' })).toBeUndefined()
  const left = compare()
  expect(left.current).toBeUndefined()
  // Neither the old zone nor the plan returns while rolling freely, though the pulse fits the zone.
  go(0.6, 120, 300, compare)
  const rolling = compare()
  expect(rolling.spans).toEqual(left.spans)
  // The second of the change now belongs to both sides, so the report counts it for neither.
  expect(left.time!.insideSeconds - rolling.time!.insideSeconds).toBeCloseTo(0.7)
  go(19.5, 120, 300, compare)
  expect(compare()).toEqual(rolling)
  expect(live(ride)).toContain('Gerade ohne Pulsziel')
  expect(live(ride)).not.toMatch(/Zone 2|Pulsziel \d+–/)

  const again: Plan = { main: { goal: pulse(140, 150), seconds: 15 } }
  expect(ride.guideNow(again, ride.drive.view!.section)).toBe(true)
  expect(compare().current).toEqual({ min: 140, max: 150 })
  go(6, 145, 300, compare)
  go(9.9, undefined, 300, compare)
  // This plan has ended by itself.
  go(12, 145, 300, compare)
  expect(ride.drive.view!.phase).toBe('free')
  const last = compare()
  expect(last.current).toBeUndefined()
  expect(last.spans.map(({ target }) => target)).toEqual([before, planned, { min: 140, max: 150 }])
  expect(comparing(ride)()).toEqual(last)

  const saved = (await ride.finish())!
  const copy = new Journal('live-' + crypto.randomUUID())
  await (await previewArchive(copy, (await exportArchive(journal)).blob)).apply()
  for (const activity of [saved, await copy.load(saved.entry.id)]) {
    const report = rideTargets(activity)
    if (report.kind !== 'sections') throw new Error('no sections')
    expect(report.spans).toEqual(last.spans)
    expect(report.time!.measuredSeconds).toBeCloseTo(last.time!.measuredSeconds, 9)
    expect(report.time!.insideSeconds).toBeCloseTo(last.time!.insideSeconds, 9)
  }
})

it('reads the seconds before and after a plan once, also in a long free stretch', () => {
  const { ride, go } = start(undefined, { pulseTarget: before })
  go(300, 120)
  ride.guideNow(later)
  go(60, 135)
  ride.changeGoal({ type: 'free' })
  go(300, 120)
  const { session, zoneBefore, engine } = ride.session!
  let reads = 0
  const samples = new Proxy(engine.samples, {
    get(list, key) {
      if (typeof key === 'string' && /^\d+$/.test(key)) reads++
      return Reflect.get(list, key)
    },
  })
  const riding = { session, zoneBefore, engine: { samples, snapshot: engine.snapshot.bind(engine) } }
  const read = targetReader()
  const time = { measuredSeconds: 360, insideSeconds: 360 }
  expect(read(riding)).toMatchObject({ time })
  expect(reads).toBeGreaterThanOrEqual(660)
  reads = 0
  for (let i = 0; i < 100; i++) expect(read(riding)).toMatchObject({ time })
  // At most the seconds since the last display, never the ride again.
  expect(reads).toBeLessThanOrEqual(200)
})

it('shows nothing of a rejected plan, nor the zone from before it', async () => {
  const journal = new Journal('live-' + crypto.randomUUID())
  const { ride, go } = start(undefined, { pulseTarget: before }, journal)
  go(30, 120)
  ride.guideNow(later)
  go(30, 135)
  await ride.checkpoint()
  const broken = await journal.load(ride.session!.session.id)
  Object.assign(broken.entry.workout!, { clock: 65 })
  let ms = 0
  const after = new Workout(journal, { ...defaults, pulseTarget: before }, () => ms)
  after.devices.trainer = { name: 'Test', protocol: 'FTMS', disconnect: async () => {} }
  after.recover(broken)
  after.receive('trainer', { powerW: 150 })
  after.resume()
  const read = targetReader()
  // The ride overtakes the stored clock, which makes the plan readable but not valid.
  for (let i = 0; i < 20; i++) {
    after.receive('trainer', { powerW: 150 })
    after.receive('heart', { heartRateBpm: 120 })
    ms += 1000
    after.tick()
    expect(read(after.session!)).toEqual({ kind: 'invalid' })
    expect(rideTargets(after.currentActivity()!).kind).toBe('invalid')
  }
  expect(after.frame.seconds).toBeCloseTo(80)
  expect(live(after)).toContain('Im Pulsziel – Pulsziel nicht lesbar')
  expect(live(after)).not.toMatch(/Zone 2|115–128|130–140/)
  expect(bandsOf(after)).toEqual([])
  expect(finish(after)).not.toMatch(/Zone 2|Im Pulsziel/)
})

it.each([null, { target: before, measuredSeconds: 30, inZoneSeconds: 999 }])(
  'reads a damaged zone from before a plan like the report (%j)',
  async (damaged) => {
    const journal = new Journal('live-' + crypto.randomUUID())
    const { ride, go } = start(undefined, { pulseTarget: before }, journal)
    go(30, 120)
    await ride.checkpoint()
    const free = await journal.load(ride.session!.session.id)
    ride.guideNow(later)
    go(30, 135)
    await ride.checkpoint()
    const guided = await journal.load(ride.session!.session.id)
    for (const broken of [free, guided]) {
      Object.assign(broken.entry, { pulseZone: damaged })
      const after = new Workout(
        { append: async () => ({ revision: 9 }) } as never,
        { ...defaults, pulseTarget: before },
        () => 0,
      )
      after.recover(broken)
      if (broken === free) {
        // Without a plan there is no target either, and the old one must not come back.
        expect(targetReader()(after.session!)).toBeUndefined()
        expect(live(after)).not.toMatch(/Zone 2|115–128/)
        expect(bandsOf(after)).toEqual([])
        expect(after.guideNow(later)).toBe(true)
      }
      expect(rideTargets(after.currentActivity()!).kind).toBe('invalid')
      expect(targetReader()(after.session!)).toEqual({ kind: 'invalid' })
      expect(live(after)).toContain('Im Pulsziel – Pulsziel nicht lesbar')
      expect(bandsOf(after)).toEqual([])
    }
  },
)

it('hides every target together with the zone guide', () => {
  const { ride, go } = start({ main: { goal: pulse(120, 130) } }, { zoneGuide: false })
  go(20, 125)
  expect(live(ride)).not.toMatch(/Pulsziel|Zone 2/)
  expect(bandsOf(ride)).toEqual([])
  expect(finish(ride)).not.toMatch(/Pulsziel|Zone 2/)
})

it('keeps the single zone of a ride without a workout', () => {
  const { ride, go } = start(undefined)
  go(20, 125)
  expect(live(ride)).toContain('In deiner Zone 2 00:20 Im Bereich')
  expect(bandsOf(ride)).toHaveLength(1)
  expect(finish(ride)).toContain('Puls · Zone 2 00:20')
  expect(targetReader()(ride.session!)).toBeUndefined()
})

it('draws only the targets in the shown part of the curve and none ahead of it', () => {
  const a = { min: 120, max: 130 },
    b = { min: 140, max: 150 }
  const spans = [
    { from: 0, to: 100, target: a },
    { from: 100, to: 400.5, target: b },
    { from: 400.5, to: 450.7, target: a },
  ]
  expect(liveBands(spans, { from: 150, to: 450, length: 300 })).toEqual([
    { from: 0, to: 250.5 / 300, ...b },
    { from: 250.5 / 300, to: 1, ...a },
  ])
  // The curve has room to grow, the running section does not reach into it.
  expect(liveBands([{ from: 10, to: 30.4, target: a }], { from: 0, to: 30, length: 120 })).toEqual([
    { from: 10 / 120, to: 30 / 120, ...a },
  ])
})
