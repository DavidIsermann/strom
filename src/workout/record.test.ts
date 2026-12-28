import { describe, expect, it } from 'vitest'
import {
  createWorkout,
  decodeWorkout,
  dispatch,
  recordBounds,
  restoreWorkout,
  startsPlan,
  storeWorkout,
  view,
  type Event,
  type Plan,
  type StoredWorkout,
  type WorkoutState,
} from '.'
import { free, limits, rig, watts, zone } from './testing'

const json = <T>(value: T): T => JSON.parse(JSON.stringify(value))

/** A minute of warm-up, then into a regulated main part, 100 seconds altogether. */
function ridden() {
  const r = rig({
    warmup: { goal: watts(80), seconds: 60 },
    main: { goal: zone, seconds: 600 },
    cooldown: { goal: watts(110), seconds: 60 },
  })
  r.engage()
  r.set({ heartRateBpm: 140 })
  r.ride(95)
  r.set({ heartRateBpm: 125 })
  r.ride(5)
  return r
}

it('stores plain JSON without control, limits or trainer', () => {
  const r = ridden()
  const stored = storeWorkout(r.state)
  expect(json(stored)).toEqual(stored)
  expect(decodeWorkout(json(stored))).toEqual({ ok: true, workout: stored })
  expect(Object.keys(stored).sort()).toEqual(
    ['ceilingWatts', 'clock', 'cooldown', 'heldWatts', 'requests', 'sections', 'version'].sort(),
  )
  // Storing is no event. The ride goes on under control and records no release.
  expect(r.view.control.on).toBe(true)
  expect(stored.requests.at(-1)!.watts).toBe(r.watts)
})

it('drops fields that nobody documented', () => {
  const plan = { main: { goal: { ...watts(100), note: 'x'.repeat(1e6) }, extra: 1 } }
  const stored = storeWorkout(createWorkout(plan))
  expect(JSON.stringify(stored).length).toBeLessThan(500)
  expect(decodeWorkout({ ...stored, extra: 1 })).toEqual({ ok: true, workout: stored })
})

it('bounds the requests and goes on counting', () => {
  const r = rig({ main: { goal: watts(100) } })
  r.engage()
  let seen = 0
  while (seen < recordBounds.requests + 50) {
    r.send({ type: 'disengage' })
    r.ride(0.5)
    r.engage()
    r.ride(0.5)
    seen = r.view.requested.seq
  }
  const { requests } = r.state
  expect(requests).toHaveLength(recordBounds.requests)
  requests.slice(1).forEach(({ seq }, i) => expect(seq).toBe(requests[i].seq + 1))
  expect(r.view.requested.answer).toBe('confirmed')
  expect(r.view.control.on).toBe(true)
  const stored = storeWorkout(r.state)
  expect(decodeWorkout(json(stored)).ok).toBe(true)
})

it('stays below 80 kB even with every bound exhausted', () => {
  const third = 1 / 3
  const { sections, requests, ...rest } = storeWorkout(ridden().state)
  const main = sections.at(-1)!
  const worst: StoredWorkout = {
    ...rest,
    sections: Array.from({ length: recordBounds.sections + 3 }, () => ({
      ...main,
      from: 12345 + third,
      to: 12346 + third,
    })),
    requests: Array.from({ length: recordBounds.requests }, () => ({
      ...requests[0],
      seq: 10_000,
      watts: 100 + third,
      previousWatts: 101 + third,
      activeSeconds: 12345 + third,
      measured: { powerW: 100 + third, heartRateBpm: 125 },
    })),
  }
  expect(JSON.stringify(worst).length).toBeLessThan(80_000)
})

describe('restoring', () => {
  it('goes on at the same second, always switched off', () => {
    const r = ridden()
    const restored = restoreWorkout(json(storeWorkout(r.state)), r.state.clock)
    if (!restored.ok) throw new Error(restored.problem)
    expect(view(restored.state)).toMatchObject({
      phase: 'main',
      elapsedSeconds: 40,
      control: { on: false, reason: 'restored' },
      requested: { watts: null, answer: 'lost' },
    })
    expect(restored.state.sections).toEqual(r.state.sections)
  })

  it('catches up with a ride that was stored later', () => {
    const r = ridden()
    const restored = restoreWorkout(storeWorkout(r.state), 665)
    if (!restored.ok) throw new Error(restored.problem)
    expect(view(restored.state)).toMatchObject({ phase: 'cooldown', elapsedSeconds: 5 })
    expect(restored.state.sections.map(({ from }) => from)).toEqual([0, 60, 660])
    expect(decodeWorkout(storeWorkout(restored.state)).ok).toBe(true)
  })

  it.each([99.5, 0, -1, NaN, Infinity])('refuses a riding time of %d', (seconds) => {
    const stored = storeWorkout(ridden().state)
    expect(restoreWorkout(stored, seconds)).toEqual({ ok: false, problem: 'riding-time' })
  })

  it('keeps a finished workout finished', () => {
    const r = rig({ main: { goal: watts(100), seconds: 10 } })
    r.engage()
    r.ride(20)
    r.reload()
    expect(r.view).toMatchObject({ phase: 'free', control: { on: false } })
    expect(r.engage()).toBe('finished')
  })
})

describe('telling a new plan from the next phase', () => {
  const easy = (n: number) => ({ goal: watts(n), seconds: 60 })
  const full: Plan = { warmup: easy(80), main: easy(120), cooldown: easy(70) }
  const short: Plan = { main: easy(120), cooldown: easy(70) }
  const starts = (r: ReturnType<typeof rig>) => {
    const { sections } = storeWorkout(r.state)
    return sections.map((section, i) => i > 0 && startsPlan(sections[i - 1], section))
  }

  // Paused exactly on the planned end, so neither a free nor an unridden section remains between them.
  it.each([
    ['a warm-up', full, full, 'plan'],
    ['a main part', { main: easy(120) }, full, 'rider'],
    ['a main part, with a plan without a warm-up', { main: easy(120) }, short, 'rider'],
  ] as const)(
    'sees a plan of which only the cooldown is ridden right after %s',
    (_, first, second, begunBy) => {
      const r = rig(first)
      r.ride(60)
      r.send({ type: 'free' })
      expect(r.send({ type: 'change', plan: second })).toBeUndefined()
      expect(r.send({ type: 'cooldown' })).toBeUndefined()
      r.reload()
      r.ride(10)
      expect(r.state.sections).toMatchObject([
        { from: 0, to: 60 },
        { phase: 'cooldown', begunBy, from: 60 },
      ])
      expect(starts(r)).toEqual([false, true])
      // The order of phases is that of a single plan, so older versions of the app can still read it.
      expect(storeWorkout(r.state).version).toBe(2)
    },
  )

  it('takes no phase of the same plan for a new one on the planned end', () => {
    const skipped = rig(full)
    skipped.ride(60)
    expect(skipped.send({ type: 'cooldown' })).toBeUndefined()
    skipped.ride(10)
    expect(skipped.state.sections).toMatchObject([{}, { phase: 'cooldown', begunBy: 'rider', from: 60 }])
    expect(starts(skipped)).toEqual([false, false])
    const whole = rig(full)
    whole.ride(200)
    expect(starts(whole)).toEqual([false, false, false, false])
  })

  it('agrees with the plans really begun, whatever the order of commands', () => {
    const plans: Plan[] = [
      {
        warmup: { goal: free, seconds: 2 },
        main: { goal: free, seconds: 2 },
        cooldown: { goal: free, seconds: 2 },
      },
      { warmup: { goal: free }, main: { goal: free } },
      { main: { goal: free, seconds: 2 }, cooldown: { goal: free } },
      { main: { goal: free, seconds: 2 } },
    ]
    type Step = (state: WorkoutState) => Event
    const ride =
      (seconds: number): Step =>
      ({ clock }) => ({
        type: 'tick',
        atMs: (clock + seconds) * 1000,
        activeSeconds: clock + seconds,
        riding: true,
        connected: true,
      })
    const steps: Step[] = [
      ride(1),
      ride(2),
      ride(5),
      () => ({ type: 'free' }),
      (s) => ({ type: 'next', at: view(s).section }),
      (s) => ({ type: 'cooldown', at: view(s).section }),
      (s) => ({ type: 'change', at: view(s).section, now: { goal: free, seconds: 2 } }),
      ...plans.map((plan): Step => (s) => ({ type: 'change', at: view(s).section, plan })),
    ]
    const wrong: unknown[] = []
    let seen = 0
    /** `owners` holds the number of the plan each section belongs to. */
    const walk = (state: WorkoutState, owners: number[], plan: number, left: number) => {
      const { sections } = state
      const last = sections.length - 1
      // Earlier pairs were compared on the way here.
      if (last && sections[last].phase !== 'free') {
        seen++
        if (startsPlan(sections[last - 1], sections[last]) !== (owners[last] !== owners[last - 1]))
          wrong.push(sections)
      }
      if (!left) return
      for (const step of steps) {
        const event = step(state)
        const { state: next, refused } = dispatch(state, event)
        if (refused) continue
        const number = event.type === 'change' && event.plan ? plan + 1 : plan
        // Closed sections keep their plan. The running one may have replaced an empty one.
        const running = next.sections.length - 1
        const owned = next.sections.map((_, i) => (i < running ? (owners[i] ?? number) : number))
        walk(next, owned, number, left - 1)
      }
    }
    for (const plan of plans) walk(createWorkout(plan), [1], 1, 5)
    expect(seen).toBeGreaterThan(10_000)
    expect(wrong.slice(0, 3)).toEqual([])
  })
})

describe('unusable data', () => {
  const stored = json(storeWorkout(ridden().state))
  type Any = any
  const damaged: [string, string, (s: Any) => void][] = [
    ['an older version', 'version', (s) => (s.version = 1)],
    ['a newer version', 'version', (s) => (s.version = 4)],
    ['no sections', 'sections', (s) => (s.sections = [])],
    ['too many sections', 'sections', (s) => (s.sections = Array(200).fill(s.sections[0]))],
    ['a null section', 'sections', (s) => (s.sections[0] = null)],
    ['a gap between sections', 'sections', (s) => (s.sections[0].to = 59)],
    ['an open section in the past', 'sections', (s) => delete s.sections[0].to],
    ['a closed running section', 'sections', (s) => (s.sections[1].to = 100)],
    ['a section beyond its plan', 'sections', (s) => (s.sections[0].seconds = 30)],
    ['phases in the wrong order', 'sections', (s) => (s.sections[0].phase = 'cooldown')],
    ['a pulse goal in the warm-up', 'sections', (s) => (s.sections[0].goal = zone)],
    ['a step of 400 W', 'sections', (s) => (s.sections[1].goal.pacing.stepUpWatts = 400)],
    ['missing pacing', 'sections', (s) => (s.sections[1].goal.pacing = null)],
    ['a missing goal', 'sections', (s) => (s.sections[1].goal = null)],
    ['a clock before the section', 'sections', (s) => (s.clock = 10)],
    ['a clock as text', 'sections', (s) => (s.clock = '100')],
    ['a main part twice', 'plan', (s) => (s.main = { goal: free })],
    ['a broken cooldown', 'plan', (s) => (s.cooldown = { goal: watts(-5) })],
    ['a null cooldown', 'plan', (s) => (s.cooldown = null)],
    ['no requests', 'requests', (s) => delete s.requests],
    ['too many requests', 'requests', (s) => (s.requests = Array(500).fill(s.requests[0]))],
    ['a gap in the numbers', 'requests', (s) => (s.requests[1].seq = 7)],
    ['a number that is none', 'requests', (s) => (s.requests[0].seq = 0.5)],
    ['zero watts', 'requests', (s) => (s.requests[0].watts = 0)],
    ['a broken chain of watts', 'requests', (s) => (s.requests[1].previousWatts = 300)],
    ['an unknown reason', 'requests', (s) => (s.requests[0].reason = 'magic')],
    ['a target with a reason to release', 'requests', (s) => (s.requests[0].reason = 'paused')],
    ['a request from the future', 'requests', (s) => (s.requests[1].activeSeconds = 5000)],
    ['an impossible pulse', 'requests', (s) => (s.requests[0].measured.heartRateBpm = 400)],
    ['no measurements', 'requests', (s) => delete s.requests[0].measured],
    ['a negative ceiling', 'limits', (s) => (s.ceilingWatts = -1)],
    ['a missing ceiling', 'limits', (s) => delete s.heldWatts],
  ]
  it.each(damaged)('refuses %s', (_, problem, damage) => {
    const copy = structuredClone(stored)
    expect(decodeWorkout(copy).ok).toBe(true)
    damage(copy)
    expect(decodeWorkout(copy)).toEqual({ ok: false, problem })
    expect(restoreWorkout(copy, 1e4)).toEqual({ ok: false, problem })
  })

  it.each([undefined, null, 5, 'x', [], {}])('refuses %j', (value) => {
    expect(decodeWorkout(value)).toEqual({ ok: false, problem: 'version' })
  })

  it('never throws, whatever single value is replaced', () => {
    const junk = [undefined, null, NaN, -1, 1e300, '', 'x', [], {}, true]
    const walk = (node: Any, visit: (parent: Any, key: string) => void) => {
      for (const key of Object.keys(node)) {
        visit(node, key)
        if (node[key] && typeof node[key] === 'object') walk(node[key], visit)
      }
    }
    const copy = structuredClone(stored)
    let tried = 0
    walk(copy, (parent, key) => {
      const original = parent[key]
      for (const value of junk) {
        parent[key] = value
        tried++
        const restored = restoreWorkout(copy, 1e4)
        if (restored.ok) expect(view(restored.state).control.on).toBe(false)
      }
      parent[key] = original
    })
    expect(tried).toBeGreaterThan(300)
  })
})

it('does not trust confirmed limits from the journal', () => {
  const r = ridden()
  const restored = restoreWorkout({ ...storeWorkout(r.state), control: { on: true, limits } }, 100)
  if (!restored.ok) throw new Error(restored.problem)
  expect(restored.state.control.on).toBe(false)
})
