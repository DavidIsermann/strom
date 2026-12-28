import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { standardBike } from '../training/profile'
import { circuits } from '../world/course'
import { ANSWER_MS, CONNECT_MS, GATHER_MS } from './peer'
import { connect, FakeConnection, stubRtc } from './testingRtc'
import { RideRoom } from './room'
import type { OwnPosition } from './protocol'

beforeEach(stubRtc)
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)
function room(alias: string, update: Partial<OwnPosition> = {}) {
  const here: OwnPosition = {
    route: 'city',
    distanceM: 77,
    speedMps: 0,
    phase: 'ready',
    leg: 0,
    ...update,
  }
  const self = { alias, rider: { ...standardBike, callsign: 'PRIVATE', raceNumber: '4554' } }
  const room = new RideRoom(() => here)
  return { here, self, room, state: room.getState }
}

async function setup() {
  const a = room('LINA')
  const b = room('JONAS', { route: 'havel', distanceM: circuits.havel.length + 258.26 })
  await a.room.invite(a.self)
  const invitation = a.state().text!
  expect(invitation).toBeTruthy()
  await b.room.join(b.self, invitation)
  const answer = b.state().text!
  expect(answer).toBeTruthy()
  return { a, b, answer, invitation }
}

it('shares only after approval and aligns a separate start by request', async () => {
  const { a, b, answer, invitation } = await setup()
  expect(a.state().step).toBe('invitation')
  expect(b.state().step).toBe('answer')
  expect(a.room.joint.meetingPoint()).toBeUndefined()
  expect(JSON.stringify([invitation, answer])).not.toMatch(/PRIVATE|LINA|JONAS/)
  await a.room.accept(invitation)
  expect(a.state().problem).toBe('wrong-kind')
  expect(a.state().text).toBe(invitation)
  await Promise.all([a.room.accept(answer), a.room.accept(answer)])
  expect(a.state().step).toBe('connecting')
  expect(a.state().text).toBeUndefined()
  expect(a.state().joint.status).not.toBe('together')
  expect(FakeConnection.all).toHaveLength(2)
  connect(FakeConnection.all[0], FakeConnection.all[1])
  await pass(1000)
  expect(a.state().joint.companion).toMatchObject({ alias: 'JONAS', course: 'other-route' })
  expect(b.state().text).toBeUndefined()
  expect(a.state().step).toBe('connected')
  expect(a.room.joint.marker()).toBeNull()
  expect(a.room.joint.motion()).toBeNull()
  const point = a.room.joint.meetingPoint()!
  expect(point.route).toBe('havel')
  expect(point.at).toBeCloseTo(258.26, 1)
  expect(a.here.route).toBe('city')
  a.here.route = point.route
  a.here.distanceM = point.at
  await pass(1000)
  expect(a.state().joint.companion?.course).toBe('same')
  expect(a.room.joint.marker()?.gapM).toBeCloseTo(0, 1)
  expect(a.room.joint.motion()?.style).not.toHaveProperty('callsign')
  expect(a.room.joint.motion()?.style).not.toHaveProperty('raceNumber')
  b.room.leave()
  await pass(1500)
  expect(a.state().joint.status).toBe('ended')
  expect(a.state().step).toBe('ended')
  expect(a.state().text).toBeUndefined()
  expect(a.room.joint.meetingPoint()).toBeUndefined()
  a.room.leave()
  expect(a.state().step).toBe('idle')
  expect(vi.getTimerCount()).toBe(0)
})

it('withdraws an invitation on leave even during ICE gathering and ignores its late success', async () => {
  const a = room('MIA')
  const seen: string[] = []
  const stop = a.room.subscribe(() => seen.push(a.state().step))
  FakeConnection.gathers = false
  const hold = a.room.invite(a.self)
  await pass(1)
  expect(a.state().step).toBe('preparing')
  await a.room.invite(a.self)
  expect(FakeConnection.all).toHaveLength(1)
  a.room.leave()
  FakeConnection.gathers = true
  await a.room.invite(a.self)
  await pass(GATHER_MS + 100)
  await hold
  expect(a.state().step).toBe('invitation')
  expect(a.state().problem).toBeUndefined()
  expect(seen).not.toContain('ended')
  stop()
  a.room.leave()
  await pass(2000)
  expect(vi.getTimerCount()).toBe(0)
})

it('rejects unknown text without creating a session and allows retry', async () => {
  const a = room('JONAS')
  await a.room.join(a.self, '')
  expect(a.state().problem).toBe('unreadable')
  expect(a.state().step).toBe('idle')
  expect(a.state().joint.status).toBe('off')
  a.room.local(a.self, '01+')
  expect(a.state().problem).toBe('tab-code')
  expect(a.state().joint.status).toBe('off')
  await a.room.invite(a.self)
  expect(a.state().problem).toBeUndefined()
  const text = a.state().text
  expect(text).toBeTruthy()
  a.room.leave()
  await pass(2000)
  expect(vi.getTimerCount()).toBe(0)
})

it('ends an unanswered direct link and drops all exchange text', async () => {
  const { a, b, answer } = await setup()
  await a.room.accept(answer)
  await pass(CONNECT_MS + 2000)
  expect(a.state()).toMatchObject({ step: 'ended', joint: { status: 'disconnected' } })
  expect(a.state().text).toBeUndefined()
  await pass(ANSWER_MS + 2000)
  expect(b.state()).toMatchObject({ step: 'ended', joint: { status: 'disconnected' } })
  expect(b.state().text).toBeUndefined()
  expect(vi.getTimerCount()).toBe(0)
})
