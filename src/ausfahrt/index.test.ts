import { afterEach, expect, it, vi } from 'vitest'
import { standardBike } from '../training/profile'
import { circuits } from '../world/course'
import { IDLE_SEND_MS, JointRide, SEND_MS, suggestAlias, type OwnPosition } from './index'
import { FADE_MS, SILENT_MS } from './follow'
import { bench } from './testing'

afterEach(() => {
  vi.useRealTimers()
})

function pair(host: Partial<OwnPosition> = {}, guest: Partial<OwnPosition> = {}) {
  const b = bench()
  const anna = b.rider('EISVOGEL 27', host)
  const ben = b.rider('MILAN 11', guest)
  anna.host()
  ben.join()
  return { ...b, anna, ben }
}
const riding = (distanceM: number, speedMps = 8): Partial<OwnPosition> => ({
  distanceM,
  speedMps,
  phase: 'riding',
  leg: 1,
})

it('does nothing at all before a click and after leaving', () => {
  const { rider, sent, pass } = bench()
  const anna = rider('EISVOGEL 27')
  pass(3000)
  expect([anna.end.opened, vi.getTimerCount(), sent.length]).toEqual([0, 0, 0])
  expect(anna.joint.getState()).toEqual({ status: 'off' })
  expect([anna.joint.motion(), anna.joint.marker()]).toEqual([null, null])
  anna.joint.leave()
  anna.host()
  expect(vi.getTimerCount()).toBe(1)
  pass(3000)
  // Waiting alone reveals neither name nor position.
  expect([anna.status, sent.length]).toEqual(['waiting', 0])
  anna.joint.leave()
  anna.joint.leave()
  const { length } = sent
  pass(3000)
  expect([anna.status, vi.getTimerCount(), anna.end.closed, sent.length]).toEqual(['off', 0, 1, length])
})

it('introduces host and guest and shows each the other', () => {
  const { anna, ben, pass } = pair(riding(1000), riding(1340))
  expect([anna.status, ben.status]).toEqual(['together', 'together'])
  pass(1000, anna, ben)
  expect(anna.joint.getState()).toMatchObject({
    role: 'host',
    companion: { alias: 'MILAN 11', route: 'city', phase: 'riding', course: 'same' },
  })
  expect(ben.joint.getState()).toMatchObject({ role: 'guest', companion: { alias: 'EISVOGEL 27' } })
  expect(anna.joint.marker()!.gapM).toBeCloseTo(340)
  expect(ben.joint.marker()!.gapM).toBeCloseTo(-340)
  expect(anna.joint.motion()).toMatchObject({ speedMps: 8, moving: true, opacity: 1 })
  expect(anna.joint.motion()!.distanceM).toBeCloseTo(1348)
  expect(anna.joint.motion()!.style).toMatchObject({ jersey: standardBike.jersey })
})

it('sends four times a second while riding, otherwise once, and tells changes at once', () => {
  const { anna, ben, pass } = pair(riding(0), {})
  const count = ({ end }: typeof anna) =>
    end.texts.filter((t) => JSON.parse(t).type === 'position').length
  const before = [count(anna), count(ben)]
  pass(10_000, anna, ben)
  expect(count(anna) - before[0]).toBe(10_000 / SEND_MS)
  expect(count(ben) - before[1]).toBe(10_000 / IDLE_SEND_MS)
  Object.assign(anna.own, { phase: 'paused', speedMps: 0 })
  pass(SEND_MS)
  expect(ben.joint.getState().companion?.phase).toBe('paused')
})

it('turns a third window away without disturbing the pair', () => {
  const { anna, ben, rider, pass } = pair(riding(100), riding(200))
  const before = [anna.joint.getState(), ben.joint.getState()]
  const carl = rider('REIHER 50', riding(9000))
  carl.join()
  expect(carl.joint.getState()).toEqual({ status: 'full', role: 'guest' })
  expect([carl.end.closed, carl.joint.motion()]).toEqual([1, null])
  pass(2000, anna, ben, carl)
  expect([anna.joint.getState(), ben.joint.getState()]).toEqual(before)
  expect(anna.joint.marker()!.gapM).toBeCloseTo(100)
  expect(carl.joint.getState().status).toBe('full')
  ben.joint.leave()
  expect(anna.joint.getState()).toEqual({ status: 'waiting', role: 'host' })
  carl.join()
  expect(anna.joint.getState().companion?.alias).toBe('REIHER 50')
})

it('lets the guest come first and says when nobody answers', () => {
  const { rider, pass } = bench()
  const ben = rider('MILAN 11')
  ben.join()
  expect(ben.status).toBe('waiting')
  pass(6000)
  expect(ben.status).toBe('unanswered')
  const anna = rider('EISVOGEL 27')
  anna.host()
  pass(IDLE_SEND_MS)
  expect([anna.status, ben.status]).toEqual(['together', 'together'])
})

it('ends for the guest when the host leaves', () => {
  const { anna, ben } = pair()
  anna.joint.leave()
  expect(anna.status).toBe('off')
  expect(ben.joint.getState()).toEqual({ status: 'ended', role: 'guest' })
  expect([ben.end.closed, vi.getTimerCount()]).toEqual([1, 0])
  ben.joint.leave()
  expect(ben.status).toBe('off')
})

it('fades after five silent seconds, keeps the last place and returns', () => {
  const { anna, ben, pass } = pair(riding(100), riding(200))
  pass(1000, anna, ben)
  ben.end.cut = true
  pass(SILENT_MS - 500, anna, ben)
  expect([anna.status, anna.joint.marker()?.stale]).toEqual(['together', false])
  pass(500 + FADE_MS, anna, ben)
  expect([anna.status, ben.status]).toEqual(['interrupted', 'interrupted'])
  expect(anna.joint.motion()).toBeNull()
  expect(anna.joint.marker()).toMatchObject({ distanceM: 208, stale: true })
  expect(anna.joint.getState().companion?.alias).toBe('MILAN 11')
  pass(5000, anna, ben)
  ben.end.cut = false
  pass(IDLE_SEND_MS, anna, ben)
  expect([anna.status, ben.status]).toEqual(['together', 'together'])
  expect(anna.joint.motion()!.distanceM).toBeCloseTo(ben.own.distanceM)
  expect(anna.joint.marker()!.gapM).toBeCloseTo(100)
})

it('gives the place away after silence and tells the late guest', () => {
  const { anna, ben, rider, pass } = pair()
  ben.end.cut = true
  pass(3000)
  const early = rider('REIHER 50')
  early.join()
  expect(early.status).toBe('full')
  pass(SILENT_MS)
  const carl = rider('KRANICH 33')
  carl.join()
  expect(anna.joint.getState().companion?.alias).toBe('KRANICH 33')
  ben.end.cut = false
  pass(IDLE_SEND_MS)
  expect([anna.status, ben.status, carl.status]).toEqual(['together', 'full', 'together'])
  expect(anna.joint.getState().companion?.alias).toBe('KRANICH 33')
})

it('finds a host again who reopened the same code after a crash', () => {
  const { anna, ben, rider, pass } = pair()
  anna.end.cut = true
  pass(SILENT_MS)
  expect(ben.status).toBe('interrupted')
  const again = rider('EISVOGEL 28')
  again.host()
  pass(IDLE_SEND_MS)
  expect([again.status, ben.status]).toEqual(['together', 'together'])
  expect(ben.joint.getState().companion?.alias).toBe('EISVOGEL 28')
})

it('ignores old, repeated and foreign messages', () => {
  const { anna, ben, sent, pass } = pair(riding(100), riding(200))
  pass(500, anna, ben)
  const old = sent
    .map((text) => JSON.parse(text))
    .find((m) => m.type === 'position' && m.distanceM === 200)
  pass(5000, anna, ben)
  const seen = () => [anna.joint.getState(), anna.joint.motion(), anna.joint.marker()]
  const before = seen()
  const stranger = 'an-older-window'
  for (const patch of [
    {},
    { from: stranger, seq: 999 },
    { from: stranger, type: 'bye' },
    { from: stranger, type: 'full', to: old.from },
    { from: stranger, type: 'hello', alias: 'X', to: 'somebody-else' },
    { seq: 9999, distanceM: null },
    { type: 'pause' },
  ])
    anna.end.on.message(JSON.stringify({ ...old, ...patch }))
  anna.end.on.message('{')
  expect(seen()).toEqual(before)
  ben.end.on.message(JSON.stringify({ v: 1, from: stranger, type: 'full', to: old.from }))
  ben.end.on.message(JSON.stringify({ v: 1, from: stranger, type: 'bye' }))
  expect(ben.status).toBe('together')
})

it('hears nothing more from a link it has closed', () => {
  const { anna, ben, sent, rider } = pair()
  const stale = anna.end.on
  const texts = [...sent]
  anna.joint.leave()
  const { length } = sent
  stale.open()
  for (const text of texts) stale.message(text)
  stale.lost()
  expect(anna.joint.getState()).toEqual({ status: 'off' })
  expect(sent.length).toBe(length)
  // Not even once the next joint ride has begun in the same window.
  const next = rider('REIHER 50')
  next.host()
  const old = next.end.on
  next.host()
  old.message(texts[0])
  expect(next.joint.getState()).toEqual({ status: 'waiting', role: 'host' })
  expect(ben.status).toBe('ended')
})

it('shows the shorter way across the seam', () => {
  const { length } = circuits.long
  const { anna, ben, pass } = pair(
    { ...riding(length - 7.87), route: 'long' },
    { ...riding(7), route: 'long' },
  )
  expect(anna.joint.marker()!.gapM).toBeCloseTo(14.87, 1)
  pass(2000, anna, ben)
  expect(anna.own.distanceM).toBeGreaterThan(length)
  expect(anna.joint.marker()!.gapM).toBeCloseTo(14.87, 1)
  expect(ben.joint.marker()!.gapM).toBeCloseTo(-14.87, 1)
})

it('hides figure and marker on another course or another version of it', () => {
  const { anna, ben, pass } = pair(riding(100), { ...riding(100), route: 'havel' })
  const seen = () => [
    anna.joint.getState().companion?.course,
    !!anna.joint.motion(),
    !!anna.joint.marker(),
  ]
  pass(1000, anna, ben)
  expect(anna.joint.getState().companion).toMatchObject({ route: 'havel' })
  expect(seen()).toEqual(['other-route', false, false])
  Object.assign(ben.own, { route: 'city', leg: 2 })
  pass(1000, anna, ben)
  expect(seen()).toEqual(['same', true, true])
  const last = JSON.parse(ben.end.texts.at(-1)!)
  anna.end.on.message(JSON.stringify({ ...last, seq: last.seq + 1, courseM: 12345.67 }))
  expect(seen()).toEqual(['other-version', false, false])
})

it('keeps the place of a guest on a course that only a newer app knows', () => {
  const { anna, ben, rider, pass } = pair(riding(100), riding(200))
  pass(1000, anna, ben)
  const last = JSON.parse(ben.end.texts.at(-1)!)
  ben.end.cut = true
  for (let i = 1; i <= 10; i++) {
    anna.end.on.message(JSON.stringify({ ...last, seq: last.seq + i, route: 'alps', courseM: 9000 }))
    pass(1000, anna)
  }
  expect(anna.joint.getState()).toMatchObject({
    status: 'together',
    companion: { alias: 'MILAN 11', phase: 'riding', course: 'other-route' },
  })
  expect(anna.joint.getState().companion).not.toHaveProperty('route')
  expect([anna.joint.motion(), anna.joint.marker()]).toEqual([null, null])
  const carl = rider('REIHER 50')
  carl.join()
  expect([anna.status, carl.status]).toEqual(['together', 'full'])
  // Back on a shared course the figure appears where it is now and does not glide there.
  anna.end.on.message(JSON.stringify({ ...last, seq: last.seq + 11, distanceM: 210 }))
  expect(anna.joint.getState().companion).toMatchObject({ route: 'city', course: 'same' })
  expect([anna.joint.motion(), anna.joint.marker()!.distanceM]).toEqual([null, 210])
  pass(FADE_MS)
  expect(anna.joint.motion()).toMatchObject({ distanceM: 210 + (8 * FADE_MS) / 1000, opacity: 1 })
  // An unknown course is no way into a place that is taken.
  const stranger = { ...last, from: 'an-older-window', seq: 999, route: 'alps' }
  anna.end.on.message(JSON.stringify(stranger))
  expect(JSON.parse(anna.end.texts.at(-1)!)).toMatchObject({ type: 'full', to: stranger.from })
  expect(anna.joint.getState().companion?.course).toBe('same')
  pass(SILENT_MS)
  expect(anna.status).toBe('interrupted')
})

it('is over when the link is lost for good, also while it still opens', () => {
  const { anna, ben } = pair(riding(100), riding(200))
  anna.end.on.lost(true)
  ben.end.on.lost(true)
  expect(anna.joint.getState()).toEqual({ status: 'disconnected', role: 'host' })
  expect(ben.joint.getState()).toEqual({ status: 'disconnected', role: 'guest' })
  expect([anna.end.closed, ben.end.closed, vi.getTimerCount()]).toEqual([1, 1, 0])
  const close = vi.fn()
  anna.joint.join((on) => (on.lost(true), { send() {}, close }), { alias: '', rider: standardBike })
  expect(anna.status).toBe('disconnected')
  expect([close.mock.calls.length, vi.getTimerCount()]).toEqual([1, 0])
  anna.joint.leave()
  expect(anna.status).toBe('off')
})

it('holds the figure during a pause while the map shows the reported place', () => {
  const { anna, ben, pass } = pair(riding(100), riding(200))
  pass(1100, anna, ben)
  Object.assign(ben.own, { phase: 'paused', speedMps: 0, distanceM: 208 })
  pass(1000, anna, ben)
  const { distanceM } = anna.joint.motion()!
  expect(anna.joint.marker()!.distanceM).toBe(208)
  expect(distanceM).toBeGreaterThanOrEqual(208)
  pass(20_000, anna, ben)
  expect(anna.joint.motion()).toMatchObject({ distanceM, moving: false, speedMps: 0, opacity: 1 })
  expect(anna.status).toBe('together')
})

it('follows a link that opens late, drops and recovers by itself', () => {
  const { rider, pass } = bench()
  const anna = rider('EISVOGEL 27')
  const ben = rider('MILAN 11')
  anna.host()
  ben.join()
  ben.end.on.lost()
  anna.end.on.lost()
  expect([anna.status, ben.status]).toEqual(['interrupted', 'interrupted'])
  pass(2000)
  anna.end.on.open()
  ben.end.on.open()
  expect([anna.status, ben.status]).toEqual(['together', 'together'])
})

it('cleans up when a link cannot be opened, fails to send or opens at once', () => {
  bench()
  const own = (): OwnPosition => ({ route: 'city', distanceM: 0, speedMps: 0, phase: 'ready', leg: 0 })
  const joint = new JointRide(own)
  const me = { alias: '', rider: standardBike }
  expect(() =>
    joint.host(() => {
      throw new Error('kein Kanal')
    }, me),
  ).toThrow('kein Kanal')
  expect([joint.getState().status, vi.getTimerCount()]).toEqual(['off', 0])
  const send = vi.fn()
  joint.join((on) => (on.open(), { send, close() {} }), me)
  expect(joint.getState().status).toBe('waiting')
  expect(JSON.parse(send.mock.calls[0][0]).alias).toMatch(/^[A-Z]+ \d\d$/)
  send.mockImplementation(() => {
    throw new Error('geschlossen')
  })
  expect(() => joint.leave()).not.toThrow()
  let on!: Parameters<Parameters<typeof joint.join>[0]>[0]
  joint.join((events) => ((on = events), { send() {}, close() {} }), me)
  expect(joint.getState().status).toBe('opening')
  on.lost()
  expect(joint.getState().status).toBe('interrupted')
  joint.leave()
})

it('tells listeners about changes only, never about positions', () => {
  const { anna, ben, pass } = pair(riding(100), riding(200))
  pass(1000, anna, ben)
  const notify = vi.fn()
  const off = anna.joint.subscribe(notify)
  const state = anna.joint.getState()
  pass(5000, anna, ben)
  expect(notify).not.toHaveBeenCalled()
  expect(anna.joint.getState()).toBe(state)
  ben.joint.leave()
  expect(notify).toHaveBeenCalledOnce()
  off()
  anna.joint.leave()
  expect(notify).toHaveBeenCalledOnce()
})

it('proposes an alias that fits the message', () => {
  for (let i = 0; i < 100; i++) expect(suggestAlias()).toMatch(/^[A-Z]{5,9} [1-9]\d$/)
})
