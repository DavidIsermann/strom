import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { standardBike } from '../training/profile'
import { SILENT_MS } from './follow'
import { JointRide, type OpenLink, type OwnPosition } from './index'
import { ANSWER_MS, answerInvitation, CONNECT_MS, createInvitation } from './peer'
import { connect, FakeConnection, stubRtc } from './testingRtc'

// The real joint ride over the real peer link. Only the browser's connection is played.

beforeEach(stubRtc)
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)

function rider(alias: string, distanceM: number) {
  const own: OwnPosition = { route: 'city', distanceM, speedMps: 0, phase: 'paused', leg: 1 }
  const joint = new JointRide(() => ({ ...own }))
  const me = { alias, rider: { ...standardBike, callsign: 'GEHEIM', raceNumber: '7319' } }
  const seen: string[] = []
  joint.subscribe(() => seen.push(joint.getState().status))
  return {
    own,
    joint,
    /** Every status so far, without repetition. */
    seen: () => seen.filter((status, i) => status !== seen[i - 1]),
    host: (open: OpenLink) => joint.host(open, me),
    join: (open: OpenLink) => joint.join(open, me),
  }
}

/** Both open the ride as soon as their text is there. The answer has not been passed on yet. */
async function invited() {
  const [anna, ben] = [rider('EISVOGEL 27', 100), rider('MILAN 11', 150)]
  const invitation = await createInvitation()
  anna.host(invitation.open)
  const reply = await answerInvitation(invitation.text)
  ben.join(reply.open)
  await pass(0)
  const [host, guest] = FakeConnection.all as [FakeConnection, FakeConnection]
  return { anna, ben, invitation, reply, host, guest }
}

async function together() {
  const all = await invited()
  await all.invitation.accept(all.reply.text)
  connect(all.host, all.guest)
  await pass(1000)
  expect(all.anna.seen()).toEqual(['opening', 'waiting', 'together'])
  expect(all.ben.seen()).toEqual(['opening', 'waiting', 'together'])
  return all
}

/** Whatever still arrives from the browser changes nothing any more. */
async function staysOver({ anna, ben, host, guest }: Awaited<ReturnType<typeof invited>>) {
  const states = [anna.joint.getState(), ben.joint.getState()]
  const sent = [host.channel.sent.length, guest.channel.sent.length]
  const texts = [...host.channel.sent, ...guest.channel.sent]
  for (const pc of [host, guest]) {
    pc.channel.become('open')
    for (const text of texts) pc.channel.receive(text)
    pc.become('failed')
    pc.channel.become('closed')
  }
  await pass(60_000)
  expect([anna.joint.getState(), ben.joint.getState()]).toEqual(states)
  expect([host.channel.sent.length, guest.channel.sent.length]).toEqual(sent)
  expect([host.closed, guest.closed, vi.getTimerCount()]).toEqual([true, true, 0])
  for (const { joint } of [anna, ben]) expect([joint.motion(), joint.marker()]).toEqual([null, null])
}

it('is only together once the riders are connected, not when the answer is accepted', async () => {
  const { anna, ben, invitation, reply, host, guest } = await invited()
  await invitation.accept(reply.text)
  await pass(1000)
  expect([anna.joint.getState().status, ben.joint.getState().status]).toEqual(['opening', 'opening'])
  connect(host, guest)
  await pass(1000)
  expect(anna.joint.getState()).toMatchObject({
    status: 'together',
    role: 'host',
    companion: { alias: 'MILAN 11', route: 'city', course: 'same' },
  })
  expect(ben.joint.getState()).toMatchObject({ status: 'together', role: 'guest' })
  expect(anna.joint.marker()).toMatchObject({ distanceM: 150, stale: false })
  expect(anna.joint.marker()!.gapM).toBeCloseTo(50)
  expect(anna.joint.motion()).toMatchObject({ distanceM: 150, opacity: 1 })
  expect([...host.channel.sent, ...guest.channel.sent].join()).not.toMatch(/GEHEIM|7319/)
})

it('ends for both at once when the guest says goodbye', async () => {
  const all = await together()
  all.ben.joint.leave()
  await pass(0)
  expect(all.anna.joint.getState()).toEqual({ status: 'ended', role: 'host' })
  expect(all.ben.joint.getState()).toEqual({ status: 'off' })
  // Nobody else can come over this link, so the host never waits again.
  expect(all.anna.seen()).toEqual(['opening', 'waiting', 'together', 'ended'])
  await staysOver(all)
})

it('ends for the guest when the host says goodbye', async () => {
  const all = await together()
  all.anna.joint.leave()
  await pass(0)
  expect(all.ben.joint.getState()).toEqual({ status: 'ended', role: 'guest' })
  await staysOver(all)
})

it('is over for both when the browsers give up the connection', async () => {
  const all = await together()
  for (const { channel } of [all.host, all.guest]) channel.cut = true
  await pass(SILENT_MS)
  expect(all.anna.joint.getState()).toMatchObject({ status: 'interrupted', companion: {} })
  for (const pc of [all.host, all.guest]) pc.become('failed')
  expect(all.anna.joint.getState()).toEqual({ status: 'disconnected', role: 'host' })
  expect(all.ben.joint.getState()).toEqual({ status: 'disconnected', role: 'guest' })
  await staysOver(all)
  all.anna.joint.leave()
  expect(all.anna.joint.getState()).toEqual({ status: 'off' })
})

it('is over when the other browser vanishes without a goodbye', async () => {
  const all = await together()
  all.guest.channel.close()
  await pass(0)
  expect(all.anna.joint.getState()).toEqual({ status: 'disconnected', role: 'host' })
  await staysOver(all)
})

it('survives a disturbance that the browsers get over', async () => {
  const { anna, ben, host, guest } = await together()
  host.channel.cut = true
  for (const pc of [host, guest]) pc.become('disconnected')
  await pass(SILENT_MS + 3000)
  for (const { joint } of [anna, ben]) {
    expect(joint.getState()).toMatchObject({ status: 'interrupted', companion: { route: 'city' } })
    expect(joint.marker()?.stale).toBe(true)
  }
  host.channel.cut = false
  for (const pc of [host, guest]) pc.become('connected')
  await pass(1500)
  expect([anna.joint.getState().status, ben.joint.getState().status]).toEqual(['together', 'together'])
  expect(anna.joint.marker()?.stale).toBe(false)
})

it('is over when no connection comes about', async () => {
  const all = await invited()
  await all.invitation.accept(all.reply.text)
  await pass(CONNECT_MS)
  expect(all.anna.seen()).toEqual(['opening', 'disconnected'])
  expect(all.ben.seen()).toEqual(['opening'])
  await pass(ANSWER_MS)
  expect(all.ben.seen()).toEqual(['opening', 'disconnected'])
  await staysOver(all)
})

it('never takes another protocol version for a companion or a sign of life', async () => {
  const next = (text: string) => JSON.stringify({ ...JSON.parse(text), v: 2 })
  const all = await invited()
  await all.invitation.accept(all.reply.text)
  for (const { channel } of [all.host, all.guest]) channel.rewrite = next
  connect(all.host, all.guest)
  await pass(SILENT_MS + 1000)
  expect(all.anna.joint.getState()).toEqual({ status: 'waiting', role: 'host' })
  expect(all.ben.joint.getState()).toEqual({ status: 'unanswered', role: 'guest' })
  all.ben.joint.leave()
  await pass(0)
  expect(all.anna.joint.getState()).toEqual({ status: 'disconnected', role: 'host' })

  FakeConnection.all = []
  const { anna, guest } = await together()
  guest.channel.rewrite = next
  await pass(SILENT_MS + 1000)
  expect(anna.joint.getState()).toMatchObject({
    status: 'interrupted',
    companion: { alias: 'MILAN 11' },
  })
})

it('stays together while the guest rides a course that only their app knows', async () => {
  const { anna, ben, guest } = await together()
  guest.channel.rewrite = (text) => {
    const message = JSON.parse(text)
    return message.type === 'position' ? JSON.stringify({ ...message, route: 'alps' }) : text
  }
  await pass(4 * SILENT_MS)
  expect([anna.joint.getState().status, ben.joint.getState().status]).toEqual(['together', 'together'])
  expect(anna.joint.getState().companion).toMatchObject({ phase: 'paused', course: 'other-route' })
  expect([anna.joint.motion(), anna.joint.marker()]).toEqual([null, null])
  expect(anna.seen().at(-1)).toBe('together')
  guest.channel.rewrite = (text) => text
  await pass(2000)
  expect(anna.joint.getState().companion).toMatchObject({ route: 'city', course: 'same' })
  expect(anna.joint.motion()).toMatchObject({ distanceM: 150, opacity: 1 })
})
