import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  ANSWER_MS,
  answerInvitation,
  CLOSE_MS,
  CONNECT_MS,
  createInvitation,
  GATHER_MS,
  MAX_MESSAGE,
  MAX_TEXT,
  type PeerReply,
} from './peer'
import { FakeConnection, NAME, stubRtc } from './testingRtc'

const last = () => FakeConnection.all.at(-1)!
const listen = () => ({ open: vi.fn(), message: vi.fn(), lost: vi.fn() })
const flush = () => vi.advanceTimersByTimeAsync(0)
const problem = (name: string) => expect.objectContaining({ name: 'PeerError', problem: name })
const change = (text: string, part: object) =>
  btoa(JSON.stringify({ ...JSON.parse(atob(text)), ...part }))

async function pair() {
  const invitation = await createInvitation()
  const host = last()
  const reply = await answerInvitation(invitation.text)
  return { invitation, host, reply, guest: last() }
}

/** An invitation whose link is open and connected. */
async function connected() {
  const { invitation, host, reply } = await pair()
  reply.close()
  const on = listen()
  const link = invitation.open(on)
  await invitation.accept(reply.text)
  host.channel.become('open')
  return { invitation, host, on, link }
}

beforeEach(stubRtc)
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('two texts connect both sides without any ICE server', async () => {
  const { invitation, host, reply, guest } = await pair()
  await invitation.accept(reply.text)
  for (const pc of [host, guest]) {
    expect(pc.config).toEqual({ iceServers: [] })
    expect(pc.channelOptions).toEqual({ negotiated: true, id: 0 })
  }
  expect(guest.remote[0]!.type).toBe('offer')
  expect(guest.remote[0]!.sdp).toContain('a=ice-ufrag:offer\r\n')
  expect(guest.remote[0]!.sdp).toContain('a=setup:actpass\r\n')
  expect(guest.remote[0]!.sdp).toContain(`a=candidate:1 1 udp 2122260223 ${NAME} 54321 typ host\r\n`)
  expect(host.remote[0]!.type).toBe('answer')
  expect(host.remote[0]!.sdp).toContain('a=ice-ufrag:answer\r\n')
  expect(host.remote[0]!.sdp).toContain('a=setup:active\r\n')

  const links = [invitation, reply].map(({ open }) => {
    const on = listen()
    return { on, link: open(on) }
  })
  host.channel.become('open')
  guest.channel.become('open')
  links[0]!.link.send('hello')
  guest.channel.receive(host.channel.sent[0])
  expect(links[1]!.on.message).toHaveBeenCalledExactlyOnceWith('hello')
  for (const { on } of links) expect(on.open).toHaveBeenCalledOnce()
  await vi.advanceTimersByTimeAsync(2 * ANSWER_MS)
  for (const { on } of links) expect(on.lost).not.toHaveBeenCalled()
})

test('a text survives line breaks and stays free of public addresses', async () => {
  FakeConnection.addresses = [
    '192.168.1.20 5000 typ host',
    'fd12:3456::1 5001 typ host',
    '203.0.113.9 5002 typ host',
    '2001:db8::1 5003 typ host',
    '192.168.1.20 5004 typ srflx raddr 0.0.0.0 rport 0',
  ]
  const { text } = await createInvitation()
  expect(JSON.parse(atob(text)).addresses).toEqual([
    '2122260223 192.168.1.20 5000',
    '2122260223 fd12:3456::1 5001',
  ])
  expect(atob(text)).not.toContain('203.0.113.9')
  await expect(answerInvitation(`\n ${text.replace(/.{60}/g, '$&\r\n')} \n`)).resolves.toBeDefined()
})

test('no local address means no invitation', async () => {
  FakeConnection.addresses = ['203.0.113.9 5002 typ host']
  await expect(createInvitation()).rejects.toEqual(problem('no-address'))
  expect(last().close).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})

test('unreadable or hostile invitations never create a connection', async () => {
  const { text } = await createInvitation()
  const address = (value: string) => change(text, { addresses: [`1 ${value} 5000`] })
  const bad = [
    '',
    'hello!',
    btoa('null'),
    btoa('[]'),
    text.slice(0, -20),
    text + ' '.repeat(MAX_TEXT),
    change(text, { v: 2 }),
    change(text, { kind: 'pranswer' }),
    change(text, { id: 7 }),
    change(text, { ufrag: 'abcd\r\na=x:y' }),
    change(text, { pwd: 'short' }),
    change(text, { fingerprint: 'AB' }),
    change(text, { addresses: [] }),
    change(text, { addresses: Array(17).fill(`1 ${NAME} 5000`) }),
    change(text, { addresses: [`1 ${NAME} 5000\r\nm=audio 9 RTP 0`] }),
    ...['203.0.113.9', '127.0.0.1', '10.1.2.300', '172.32.0.1', '2001:db8::1', '::1'].map(address),
    ...['example.com', 'printer.local', `${NAME}.example.com`].map(address),
  ]
  for (const value of bad) await expect(answerInvitation(value)).rejects.toEqual(problem('unreadable'))
  expect(FakeConnection.all).toHaveLength(1)
})

test('a wrong answer leaves the invitation usable', async () => {
  const { invitation, host, reply } = await pair()
  const other = await pair()
  await expect(invitation.accept('nonsense')).rejects.toEqual(problem('unreadable'))
  await expect(invitation.accept(invitation.text)).rejects.toEqual(problem('wrong-kind'))
  await expect(invitation.accept(other.reply.text)).rejects.toEqual(problem('other-invitation'))
  await expect(answerInvitation(reply.text)).rejects.toEqual(problem('wrong-kind'))
  host.refuse = true
  await expect(invitation.accept(reply.text)).rejects.toThrow('refused')
  await vi.advanceTimersByTimeAsync(2 * CONNECT_MS)
  host.refuse = false
  await invitation.accept(reply.text)
  await expect(invitation.accept(reply.text)).rejects.toEqual(problem('already-used'))
  expect(host.remote).toHaveLength(1)
})

test('cancelling settles at once while the browser is still busy', async () => {
  const { text } = await createInvitation()
  for (const phase of ['browser', 'addresses']) {
    FakeConnection.hangs = phase === 'browser'
    FakeConnection.gathers = false
    for (const start of [createInvitation, (options: object) => answerInvitation(text, options)]) {
      const abort = new AbortController()
      const result = expect(start({ signal: abort.signal })).rejects.toThrow('enough')
      await flush()
      abort.abort(new Error('enough'))
      await result
      expect(last().close).toHaveBeenCalledOnce()
      expect(vi.getTimerCount()).toBe(0)
    }
  }
  const count = FakeConnection.all.length
  await expect(createInvitation({ signal: AbortSignal.abort() })).rejects.toThrow()
  expect(FakeConnection.all).toHaveLength(count)
})

test('the signal has no effect once the invitation is there', async () => {
  const abort = new AbortController()
  await createInvitation({ signal: abort.signal })
  abort.abort()
  expect(last().close).not.toHaveBeenCalled()
})

test('a slow search for addresses ends with those found so far', async () => {
  FakeConnection.gathers = false
  const invitation = createInvitation()
  await vi.advanceTimersByTimeAsync(GATHER_MS)
  expect((await invitation).text).not.toBe('')
  expect(vi.getTimerCount()).toBe(0)
})

test('closing while the answer is being accepted rejects and stops everything', async () => {
  const { invitation, host, reply } = await pair()
  reply.close()
  const on = listen()
  invitation.open(on)
  FakeConnection.hangs = true
  const result = expect(invitation.accept(reply.text)).rejects.toEqual(problem('closed'))
  await flush()
  invitation.close()
  await result
  expect(host.close).toHaveBeenCalledOnce()
  expect(on.lost).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
  await expect(invitation.accept(reply.text)).rejects.toEqual(problem('closed'))
})

test('a connection that never comes about is reported once', async () => {
  const { invitation, host, reply, guest } = await pair()
  const [atHost, atGuest] = [listen(), listen()]
  invitation.open(atHost)
  reply.open(atGuest)
  // The guest's browser may give up long before the host has pasted the answer.
  guest.become('failed')
  await vi.advanceTimersByTimeAsync(ANSWER_MS - 1)
  expect(atGuest.lost).not.toHaveBeenCalled()
  expect(atHost.lost).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(atGuest.lost).toHaveBeenCalledOnce()
  expect(guest.close).toHaveBeenCalled()

  await invitation.accept(reply.text)
  await vi.advanceTimersByTimeAsync(CONNECT_MS)
  expect(atHost.lost).toHaveBeenCalledOnce()
  expect(host.close).toHaveBeenCalled()
  expect(atHost.open).not.toHaveBeenCalled()
})

test('an interruption is only final when the browser gives up', async () => {
  const { host, on } = await connected()
  host.become('disconnected')
  host.become('connected')
  expect(on.lost).not.toHaveBeenCalled()
  host.become('failed')
  host.channel.become('closed')
  host.become('failed')
  expect(on.lost).toHaveBeenCalledExactlyOnceWith(true)
  expect(host.close).toHaveBeenCalled()
  expect(vi.getTimerCount()).toBe(0)
})

test('the other side leaving is reported after its last message', async () => {
  const { host, on, link } = await connected()
  const order: string[] = []
  on.message.mockImplementation((text) => order.push(text))
  on.lost.mockImplementation(() => order.push('lost'))
  host.channel.receive('bye')
  host.channel.become('closed')
  host.channel.receive('late')
  expect(order).toEqual(['bye', 'lost'])
  link.send('nobody there')
  link.close()
  expect(host.channel.sent).toEqual([])
  expect(host.close).toHaveBeenCalled()
})

test('closing the link lets the goodbye through and stays silent', async () => {
  for (const answered of [true, false]) {
    const { host, on, link } = await connected()
    link.send('bye')
    link.close()
    link.close()
    link.send('late')
    expect(host.channel.sent).toEqual(['bye'])
    expect(host.channel.close).toHaveBeenCalledOnce()
    expect(host.close).not.toHaveBeenCalled()
    host.channel.receive('still coming')
    if (answered) host.channel.become('closed')
    else await vi.advanceTimersByTimeAsync(CLOSE_MS)
    expect(host.close).toHaveBeenCalledOnce()
    expect(on.message).not.toHaveBeenCalled()
    expect(on.lost).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  }
})

test('messages are limited in both directions', async () => {
  const { host, on, link } = await connected()
  const longest = 'x'.repeat(MAX_MESSAGE)
  for (const data of [longest + 'x', new ArrayBuffer(8), 7, longest]) host.channel.receive(data)
  expect(on.message).toHaveBeenCalledExactlyOnceWith(longest)
  link.send(longest + 'x')
  link.send(longest)
  host.channel.bufferedAmount = 16_384
  link.send('stuck')
  host.channel.bufferedAmount = 0
  link.send('free')
  expect(host.channel.sent).toEqual([longest, 'free'])
})

test('a link opened late catches up in order, but only after it was returned', async () => {
  const { reply, guest } = await pair()
  guest.channel.become('open')
  for (let i = 0; i < 100; i++) guest.channel.receive(`${i}`)
  const events: string[] = []
  const attach = (source: PeerReply) =>
    source.open({
      open: () => events.push('open'),
      message: (text) => events.push(text),
      lost: () => events.push('lost'),
    })
  attach(reply)
  expect(events).toEqual([])
  guest.channel.become('closed')
  await flush()
  expect(events).toEqual(['open', ...Array.from({ length: 32 }, (_, i) => `${i}`), 'lost'])
  expect(() => attach(reply)).toThrow('already opened')
})

test('a link opened after the end is lost, and one closed at once hears nothing', async () => {
  const { invitation, reply, guest } = await pair()
  invitation.close()
  const [late, brief] = [listen(), listen()]
  invitation.open(late)
  expect(late.lost).not.toHaveBeenCalled()
  reply.open(brief).close()
  await flush()
  expect(late.lost).toHaveBeenCalledOnce()
  expect(late.open).not.toHaveBeenCalled()
  expect(brief.lost).not.toHaveBeenCalled()
  expect(guest.close).toHaveBeenCalledOnce()
})

test('a browser without WebRTC is named as the problem', async () => {
  vi.stubGlobal('RTCPeerConnection', undefined)
  await expect(createInvitation()).rejects.toEqual(problem('unsupported'))
})
