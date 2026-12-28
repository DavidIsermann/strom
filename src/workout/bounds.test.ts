import { describe, expect, it } from 'vitest'
import {
  createWorkout,
  decodeWorkout,
  dispatch,
  planProblems,
  restoreWorkout,
  signalBounds,
  storeWorkout,
  timing,
  view,
  type Event,
  type Goal,
} from '.'
import { free, limits, rig, watts, zone } from './testing'

type Rig = ReturnType<typeof rig>
const { maxPowerW, minControlBpm, maxTargetWatts, maxRideSeconds, maxSeq } = signalBounds
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value))

/** Small deterministic generator, so that a failure can be repeated by its seed. */
function random(seed: number) {
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  return { next, pick: <T>(list: readonly T[]) => list[Math.floor(next() * list.length)] }
}

describe('an implausibly low pulse', () => {
  it.each([1, 5, 20, 30, minControlBpm - 1])('of %i bpm does not switch on', (heartRateBpm) => {
    const r = rig({ main: { goal: zone } }, { heartRateBpm })
    expect(r.engage()).toBe('no-pulse')
    r.ride(1200)
    expect(r.state.requests).toHaveLength(0)
  })

  it('regulates from the named threshold on', () => {
    const r = rig({ main: { goal: zone } }, { heartRateBpm: minControlBpm })
    expect(r.engage()).toBeUndefined()
    r.ride(61)
    expect(r.watts).toBe(125)
  })

  it.each([20, 300, NaN, -5])('ends the waiting time for a step on a jump to %d', (heartRateBpm) => {
    const r = rig({ main: { goal: zone } }, { heartRateBpm: 110 })
    r.engage()
    r.ride(59.5)
    r.set({ heartRateBpm })
    r.ride(1)
    expect(r.view).toMatchObject({ hold: 'pulse-missing', requested: { watts: 120 } })
    r.set({ heartRateBpm: 110 })
    r.ride(60)
    expect(r.watts).toBe(120)
    r.ride(1)
    expect(r.watts).toBe(125)
  })

  it('releases like a lost pulse, but stays visible as a reading', () => {
    const r = rig({ main: { goal: zone } })
    r.engage()
    r.ride(5)
    r.set({ heartRateBpm: 20 })
    r.ride(timing.pulseLossSeconds - 0.5)
    expect(r.view).toMatchObject({ control: { on: true }, measured: { heartRateBpm: 20 } })
    r.ride(0.5)
    expect(r.view.control).toEqual({ on: false, reason: 'pulse-lost' })
    expect(r.state.requests.at(-1)!.measured.heartRateBpm).toBe(20)
    expect(decodeWorkout(json(storeWorkout(r.state))).ok).toBe(true)
  })

  it('neither starts a higher pulse phase nor matters to fixed watts', () => {
    const plan = { warmup: { goal: watts(80), seconds: 20 }, main: { goal: zone } }
    const r = rig(plan, { heartRateBpm: 20 })
    expect(r.engage()).toBeUndefined()
    r.ride(30)
    expect(r.view).toMatchObject({ phase: 'main', hold: 'pulse-missing', requested: { watts: 80 } })
  })

  it('decides on 300 noisy rides exactly as without a pulse', () => {
    let faults = 0
    let raises = 0
    let lost = 0
    for (let seed = 1; seed <= 300; seed++) {
      const { next, pick } = random(seed * 7919)
      const noisy = rig({ main: { goal: zone } })
      const missing = rig({ main: { goal: zone } })
      let bpm = 80 + next() * 60
      let burst = 0
      let good = 0
      for (let second = 0; second < 900; second++) {
        bpm = Math.min(150, Math.max(60, bpm + (next() - 0.55) * 4))
        if (burst > 0) burst--
        else if (next() < 0.01) burst = pick([1, 2, 5, 14, 20])
        const value = burst ? pick([1, 5, 20, 34, 256, 1e9, NaN]) : Math.round(bpm)
        const usable = !burst
        faults += +!usable
        good = usable ? good + 1 : 0
        noisy.set({ heartRateBpm: value })
        missing.set({ heartRateBpm: usable ? value : undefined })
        const before = noisy.watts
        for (const r of [noisy, missing]) r.ride(1, 1)
        if (before !== null && (noisy.watts ?? 0) > before) {
          raises++
          // The first qualifying tick only starts the time.
          if (good <= zone.pacing.upSeconds) throw new Error(`Seed ${seed}: raised after ${good} s`)
        }
        if (noisy.view.control.on !== missing.view.control.on) throw new Error(`Seed ${seed}: control`)
        if (noisy.watts !== missing.watts) throw new Error(`Seed ${seed}: watts at ${second} s`)
        if (!noisy.view.control.on) {
          lost += +(noisy.view.control.reason === 'pulse-lost')
          const refused = noisy.engage()
          if (refused !== missing.engage()) throw new Error(`Seed ${seed}: switching on`)
          if (!usable && !refused) throw new Error(`Seed ${seed}: switched on without a pulse`)
        }
      }
    }
    expect(faults).toBeGreaterThan(1000)
    expect(raises).toBeGreaterThan(200)
    expect(lost).toBeGreaterThan(50)
  }, 120_000)
})

describe('a reduction while switched off', () => {
  const change = (r: Rig, goal: Goal) =>
    expect(r.send({ type: 'change', now: { goal } })).toBeUndefined()
  /** A cooldown of 150 W held at 100 W by the phase before it. */
  function cooldown() {
    const r = rig({ main: { goal: watts(100) }, cooldown: { goal: watts(150) } })
    r.engage()
    r.ride(5)
    r.send({ type: 'cooldown' })
    r.ride(5)
    return r
  }
  function lowered() {
    const r = rig({ main: { goal: zone } })
    r.engage()
    r.set({ heartRateBpm: 140 })
    while (r.watts! > 90) r.ride(1)
    r.set({ heartRateBpm: 125 })
    r.ride(1)
    return r
  }

  it.each([false, true])('does not let the higher figure before it through, reloaded: %s', (reload) => {
    const r = cooldown()
    r.send({ type: 'disengage' })
    change(r, watts(160))
    if (reload) r.reload()
    r.ride(1)
    change(r, watts(140))
    expect(r.engage()).toBeUndefined()
    r.ride(5)
    expect(r.watts).toBe(100)
    expect(r.view.limitedBy).toBe('earlier-request')

    const pulse = lowered()
    pulse.send({ type: 'disengage' })
    change(pulse, { ...zone, startWatts: 125 })
    if (reload) pulse.reload()
    pulse.ride(1)
    change(pulse, { ...zone, startWatts: 115 })
    expect(pulse.engage()).toBeUndefined()
    expect(pulse.watts).toBe(90)
  })

  it('still allows a higher choice, and any figure before the first request', () => {
    const r = cooldown()
    r.send({ type: 'disengage' })
    r.ride(1)
    for (const figure of [160, 140, 141]) change(r, watts(figure))
    expect(r.engage()).toBeUndefined()
    expect(r.watts).toBe(141)
    const unused = rig({ main: { goal: watts(150) } })
    change(unused, watts(140))
    expect(unused.engage()).toBeUndefined()
    expect(unused.watts).toBe(140)
  })

  it('counts from the last request, also after a free phase or a lower accepted limit', () => {
    const r = cooldown()
    for (const goal of [free, watts(140), watts(130)]) change(r, goal)
    r.ride(1)
    expect(r.engage()).toBeUndefined()
    expect(r.watts).toBe(100)
    const capped = rig({ main: { goal: watts(150) } })
    capped.engage({ acceptedMaxWatts: 100 })
    capped.ride(1)
    capped.send({ type: 'disengage' })
    capped.ride(1)
    change(capped, watts(140))
    expect(capped.engage()).toBeUndefined()
    expect(capped.watts).toBe(100)
  })

  it('ends at the same watts as while switched on, for 500 arbitrary sequences', () => {
    let kept = 0
    for (let seed = 1; seed <= 500; seed++) {
      const { next, pick } = random(seed * 104729)
      const make = pick([cooldown, lowered])
      const [on, off] = [make(), make()]
      const held = on.watts!
      off.send({ type: 'disengage' })
      off.ride(0.5)
      const start = on.view.goal.kind === 'pulse' ? zone.startWatts : 150
      let figure = start
      let expected = held
      for (let i = 1 + Math.floor(next() * 5); i > 0; i--) {
        const before = figure
        figure = Math.max(30, Math.min(175, figure + pick([-40, -10, -1, 0, 1, 10, 40])))
        if (figure !== before) expected = figure > before ? figure : Math.min(figure, held)
        for (const r of [on, off])
          change(r, make === lowered ? { ...zone, startWatts: figure } : watts(figure))
        if (next() < 0.2) off.reload()
      }
      off.ride(0.5)
      off.engage()
      for (const r of [on, off]) r.ride(2)
      if (off.watts !== expected || on.watts !== expected)
        throw new Error(`Seed ${seed}: ${off.watts} W off, ${on.watts} W on, expected ${expected} W`)
      kept += +(expected === held && figure > held)
    }
    expect(kept).toBeGreaterThan(50)
  }, 60_000)
})

describe('bounds of stored numbers', () => {
  const ridden = () => {
    const r = rig({ main: { goal: watts(100) } })
    r.engage()
    r.ride(10)
    r.send({ type: 'change', now: { goal: watts(90) } })
    r.ride(10)
    return json(storeWorkout(r.state)) as any
  }
  it.each<[string, string, (s: any, over: number) => void, number]>([
    ['measured watts', 'requests', (s, n) => (s.requests[0].measured.powerW = n), maxPowerW],
    [
      'requested watts',
      'requests',
      (s, n) => (s.requests[0].watts = s.requests[1].previousWatts = n),
      maxTargetWatts,
    ],
    ['the ceiling', 'limits', (s, n) => (s.ceilingWatts = n), maxTargetWatts],
    ['the held watts', 'limits', (s, n) => (s.heldWatts = n), maxTargetWatts],
    ['the riding time', 'sections', (s, n) => (s.clock = n), maxRideSeconds],
    [
      'the request numbers',
      'requests',
      (s, n) => s.requests.forEach((q: any, i: number) => (q.seq = n - 1 + i)),
      maxSeq,
    ],
  ])('%s', (_, problem, put, most) => {
    const stored = ridden()
    expect(stored.requests).toHaveLength(2)
    put(stored, most)
    expect(decodeWorkout(stored).ok).toBe(true)
    for (const over of [most + 1, 1e12, 1e300]) {
      put(stored, over)
      expect(decodeWorkout(stored)).toEqual({ ok: false, problem })
      expect(restoreWorkout(stored, maxRideSeconds)).toEqual({ ok: false, problem })
    }
  })

  it('keep plans valid that were valid before, and bound what they request', () => {
    const plan = {
      warmup: { goal: watts(1e300), seconds: 1e300 },
      main: { goal: zone, seconds: Number.MAX_VALUE },
      cooldown: { goal: watts(1e9), seconds: 1e9 },
    }
    expect(planProblems(plan)).toEqual([])
    const r = rig(plan)
    expect(r.engage({ acceptedMaxWatts: maxTargetWatts })).toBeUndefined()
    r.ride(5)
    expect(r.watts).toBe(limits.device.maxWatts)
    expect(Number.isFinite(r.view.remainingSeconds)).toBe(true)
    expect(decodeWorkout(json(storeWorkout(r.state)))).toMatchObject({ ok: true })
    r.reload()
    expect(r.view.goal).toEqual(watts(1e300))
  })
})

describe('bounds of live numbers', () => {
  it.each([maxPowerW + 1, 1e9, 1e300])('%d W is no reading and never reaches the record', (powerW) => {
    const r = rig({ main: { goal: watts(150) } })
    r.engage()
    r.ride(5)
    r.set({ powerW })
    r.ride(0.5)
    expect(r.view.control).toEqual({ on: false, reason: 'power-stale' })
    expect(r.view.measured.powerW).toBeUndefined()
    expect(r.engage()).toBe('no-power')
    expect(decodeWorkout(json(storeWorkout(r.state))).ok).toBe(true)
  })

  it('accepts the highest reading of the app', () => {
    const r = rig({ main: { goal: watts(150) } }, { powerW: maxPowerW })
    expect(r.engage()).toBeUndefined()
    expect(r.view.measured.powerW).toBe(maxPowerW)
  })

  it.each([
    { acceptedMaxWatts: maxTargetWatts + 1 },
    { acceptedMaxWatts: 1e300 },
    { device: { minWatts: 0, maxWatts: 1e9, stepWatts: 1 } },
    { device: { minWatts: 0, maxWatts: 600, stepWatts: 1e-300 } },
  ])('refuses limits that FTMS cannot carry: %o', (own) => {
    expect(rig({ main: { goal: watts(150) } }).engage(own)).toBe('invalid-limits')
  })

  it('refuses riding times beyond the bound without losing the clock', () => {
    const plan = { main: { goal: watts(150), seconds: 600 } }
    for (const seconds of [maxRideSeconds + 1, 1e300])
      expect(() => createWorkout(plan, seconds)).toThrow(RangeError)
    let state = createWorkout(plan, maxRideSeconds - 1)
    const tick = (atMs: number, activeSeconds: number): Event => ({
      type: 'tick',
      atMs,
      activeSeconds,
      riding: true,
      connected: true,
      powerW: 150,
    })
    state = dispatch(state, tick(0, maxRideSeconds - 1)).state
    state = dispatch(state, { type: 'engage', at: view(state).section, atMs: 0, ...limits }).state
    state = dispatch(state, tick(1000, maxRideSeconds)).state
    expect(view(state)).toMatchObject({ elapsedSeconds: 1, control: { on: true } })
    for (const beyond of [maxRideSeconds + 1, 1e300]) {
      const after = dispatch(state, tick(2000, beyond)).state
      expect(after.clock).toBe(maxRideSeconds)
      expect(view(after).control).toEqual({ on: false, reason: 'clock-gap' })
      expect(decodeWorkout(json(storeWorkout(after))).ok).toBe(true)
      expect(restoreWorkout(storeWorkout(after), beyond)).toMatchObject({ problem: 'riding-time' })
    }
  })
})

it('reaches a target above the first limit of the transport with a second confirmation', () => {
  const r = rig({ main: { goal: watts(450) } })
  r.engage({ acceptedMaxWatts: 400 })
  r.ride(1)
  expect(r.watts).toBe(400)
  expect(r.engage({ acceptedMaxWatts: 450 })).toBeUndefined()
  r.ride(1)
  expect(r.watts).toBe(450)
})

it('allows the next click after `busy` once the adapter answers at once', () => {
  const r = rig({ main: { goal: watts(150) } })
  r.mute()
  // A command of an ended session is still open, so several attempts in a row meet `busy`.
  for (let attempt = 0; attempt < 5; attempt++) {
    expect(r.engage()).toBeUndefined()
    r.send({ type: 'ended' })
    expect(r.view.requested).toMatchObject({ watts: null, answer: 'pending' })
    // Without an answer it would stay blocked, however long the rider waits.
    r.ride(600, 1)
    expect(r.engage()).toBe('release-pending')
    r.send({ type: 'answer', seq: r.view.requested.seq, ok: true })
  }
  expect(r.engage()).toBeUndefined()
})
