import { describe, expect, it } from 'vitest'
import type { Goal, Limits } from '.'
import { free, limits, rig, watts, zone } from './testing'

type Rig = ReturnType<typeof rig>
const change = (r: Rig, goal: Goal, seconds?: number) =>
  expect(r.send({ type: 'change', now: { goal, seconds } })).toBeUndefined()
const targets = (r: Rig) => r.state.requests.map((q) => q.watts)
const pause = (r: Rig) => {
  r.set({ riding: false })
  r.ride(2)
  r.set({ riding: true })
  r.ride(1)
  expect(r.watts).toBeNull()
}
/** Regulated from 120 W up to 170 W, then inside the zone. */
function raised(own: Partial<Limits> = {}) {
  const r = rig({ main: { goal: zone, seconds: 7200 } }, { heartRateBpm: 110 })
  r.engage(own)
  while (r.watts! < 170) r.ride(1)
  r.set({ heartRateBpm: 125 })
  r.ride(1)
  return r
}
/** Regulated from 120 W down to 90 W, then inside the zone. */
function lowered() {
  const r = rig({ main: { goal: zone } })
  r.engage()
  r.set({ heartRateBpm: 140 })
  while (r.watts! > 90) r.ride(1)
  r.set({ heartRateBpm: 125 })
  r.ride(1)
  return r
}
/** A cooldown of 150 W held at 100 W by the phase before it. */
function cooldown(own: Partial<Limits> = {}) {
  const r = rig({ main: { goal: watts(100) }, cooldown: { goal: watts(150), seconds: 600 } })
  r.engage(own)
  r.ride(5)
  r.send({ type: 'cooldown' })
  r.ride(5)
  return r
}

describe('new bounds or a new duration alone', () => {
  it.each([
    ['the upper bound', { ...zone, max: 135 }],
    ['the lower bound', { ...zone, min: 115 }],
    ['the pacing', { ...zone, pacing: { ...zone.pacing, upSeconds: 90 } }],
    ['the duration', zone],
  ])('keep the regulated watts: %s', (_, goal) => {
    for (const [r, held] of [
      [raised(), 170],
      [lowered(), 90],
    ] as const) {
      const { length } = r.state.requests
      change(r, goal, 900)
      expect(r.view).toMatchObject({ requested: { watts: held }, remainingSeconds: 900 })
      expect(r.view.pulse).not.toBeNull()
      r.ride(120)
      expect(r.watts).toBe(held)
      expect(r.state.requests).toHaveLength(length)
    }
  })

  it('go on with single steps from the regulated watts', () => {
    const r = raised()
    change(r, { ...zone, min: 100, max: 110 })
    r.ride(31)
    expect(targets(r).slice(-2)).toEqual([170, 165])
    const up = raised()
    change(up, { ...zone, min: 135, max: 145 })
    up.ride(59)
    expect(up.watts).toBe(170)
    up.ride(2)
    expect(up.watts).toBe(175)
  })

  it('keep the regulated watts without a pulse', () => {
    const r = raised()
    r.set({ heartRateBpm: undefined })
    r.ride(1)
    change(r, { ...zone, max: 135 })
    r.ride(10)
    expect(r.view).toMatchObject({ requested: { watts: 170 }, hold: 'pulse-missing' })
  })

  it.each([100, 125, 140])('a new duration changes no step at all at %i bpm', (heartRateBpm) => {
    const run = (often: boolean) => {
      const r = rig({ main: { goal: zone, seconds: 7200 } }, { heartRateBpm })
      r.engage()
      for (let i = 0; i < 30; i++) {
        r.ride(17)
        if (often) change(r, { ...zone }, 7200 - i)
      }
      return r.state.requests
    }
    expect(run(true)).toEqual(run(false))
  })

  it('keep the bound of a cooldown, switched off and reloaded as well', () => {
    for (const off of [undefined, pause, (r: Rig) => (r.reload(), r.ride(1))]) {
      const r = cooldown()
      expect(r.watts).toBe(100)
      off?.(r)
      change(r, watts(150), 900)
      if (off) expect(r.engage()).toBeUndefined()
      r.ride(60)
      expect(r.watts).toBe(100)
      expect(r.view).toMatchObject({ limitedBy: 'earlier-request', goal: { watts: 150 } })
    }
  })

  it('do not cancel an increase chosen before', () => {
    const r = rig({ main: { goal: watts(100) } })
    r.engage()
    r.ride(5)
    r.set({ powerW: 0 })
    r.ride(1)
    change(r, watts(150))
    r.ride(1)
    expect(r.view).toMatchObject({ hold: 'not-pedalling', requested: { watts: 100 } })
    change(r, watts(150), 900)
    r.follow()
    r.ride(1)
    expect(r.watts).toBe(150)
  })
})

describe('a lower figure', () => {
  it('never raises a cooldown held below it', () => {
    const r = cooldown()
    for (const figure of [140, 120, 101]) {
      change(r, watts(figure))
      r.ride(30)
      expect(r.watts).toBe(100)
      expect(r.view.limitedBy).toBe('earlier-request')
    }
    change(r, watts(80))
    r.ride(1)
    expect(r.watts).toBe(80)
    // The way back up is a figure above the present one.
    change(r, watts(85))
    r.ride(1)
    expect(r.watts).toBe(85)
  })

  it('never raises a regulated pulse phase', () => {
    const r = lowered()
    change(r, { ...zone, startWatts: 115 })
    r.ride(30)
    expect(r.watts).toBe(90)
    expect(r.view.pulse).not.toBeNull()
    // Above the start, the lower figure is still a choice and reduces.
    const high = raised()
    change(high, { ...zone, startWatts: 115 })
    high.ride(1)
    expect(high.watts).toBe(115)
  })

  it('is no way around the bound over several changes, switching off and a reload', () => {
    for (const make of [cooldown, lowered]) {
      const r = make()
      const held = r.watts!
      const lower = (n: number) => {
        const { goal } = r.view
        change(r, goal.kind === 'pulse' ? { ...goal, startWatts: n } : watts(n))
      }
      lower(115)
      pause(r)
      lower(112)
      expect(r.engage()).toBeUndefined()
      r.ride(5)
      expect(r.watts).toBe(held)
      lower(110)
      r.reload()
      r.ride(1)
      lower(108)
      expect(r.engage()).toBeUndefined()
      r.ride(5)
      expect(r.watts).toBe(held)
    }
  })

  it('does not let a waiting increase through', () => {
    const r = rig({ main: { goal: watts(100) } })
    r.engage()
    r.ride(5)
    r.mute()
    change(r, watts(90))
    r.ride(1)
    const { seq } = r.view.requested
    change(r, watts(150))
    r.ride(1)
    expect(r.view).toMatchObject({ hold: 'unanswered', requested: { watts: 90 } })
    change(r, watts(140))
    r.send({ type: 'answer', seq, ok: true })
    r.ride(5)
    expect(r.watts).toBe(90)
    expect(r.view.limitedBy).toBe('earlier-request')
    change(r, watts(141))
    r.ride(1)
    expect(r.watts).toBe(141)
  })

  it('does not start a waiting pulse phase above the present watts', () => {
    const plan = { warmup: { goal: watts(80), seconds: 20 }, main: { goal: zone } }
    const r = rig(plan, { heartRateBpm: undefined })
    r.engage()
    r.ride(25)
    expect(r.view.hold).toBe('pulse-missing')
    change(r, { ...zone, startWatts: 110 })
    r.set({ heartRateBpm: 125 })
    r.ride(30)
    expect(r.watts).toBe(80)
    expect(r.view.pulse).toBe('holding')
  })

  it('leaves room for a higher limit the rider confirms later', () => {
    const r = rig({ main: { goal: watts(150) } })
    r.engage({ acceptedMaxWatts: 100 })
    r.ride(5)
    change(r, watts(140))
    r.ride(5)
    expect(r.watts).toBe(100)
    expect(r.engage({ acceptedMaxWatts: 160 })).toBeUndefined()
    r.ride(1)
    expect(r.watts).toBe(140)
  })
})

describe('on the grid of the trainer', () => {
  it.each([1, 3, 4, 5, 7, 10])('neither change moves the watts with steps of %i W', (stepWatts) => {
    const own = { device: { minWatts: 25, maxWatts: 600, stepWatts } }
    const pacing = { ...zone.pacing, stepUpWatts: 10, stepDownWatts: 10 }
    const goal = { ...zone, pacing }
    const pulse = rig({ main: { goal } })
    pulse.engage(own)
    pulse.set({ heartRateBpm: 140 })
    pulse.ride(100)
    pulse.set({ heartRateBpm: 125 })
    pulse.ride(1)
    const calm = cooldown(own)
    for (const [r, same, lower] of [
      [pulse, { ...goal, max: 133 }, { ...goal, max: 133, startWatts: 117 }],
      [calm, watts(150), watts(143)],
    ] as const) {
      const held = r.watts!
      expect(held).toBeLessThanOrEqual(100)
      for (const next of [same, lower]) {
        change(r, next, 900)
        r.ride(20)
        expect(r.watts).toBe(held)
      }
      pause(r)
      expect(r.engage(own)).toBeUndefined()
      r.ride(20)
      expect(r.watts).toBe(held)
    }
  })

  it('rounds the bound down if another trainer follows', () => {
    const r = cooldown()
    pause(r)
    change(r, watts(140))
    expect(r.engage({ device: { minWatts: 25, maxWatts: 600, stepWatts: 10 } })).toBeUndefined()
    r.ride(5)
    expect(r.watts).toBe(95)
  })
})

describe('a new choice', () => {
  it('is any higher figure, and fixed watts after a pulse phase', () => {
    const r = cooldown()
    change(r, watts(151))
    r.ride(1)
    expect(r.watts).toBe(151)
    const pulse = lowered()
    change(pulse, { ...zone, startWatts: 121 })
    pulse.ride(1)
    expect(pulse.watts).toBe(121)
    const fixed = lowered()
    change(fixed, watts(110))
    fixed.ride(1)
    expect(fixed.watts).toBe(110)
  })

  it('needs a new click after a free phase', () => {
    const r = cooldown()
    change(r, free)
    change(r, watts(140))
    r.ride(5)
    expect(r.watts).toBeNull()
    expect(r.engage(limits)).toBeUndefined()
    expect(r.watts).toBe(140)
  })
})
