import { vi } from 'vitest'

export const NAME = '8c1b5b6c-0f3e-4c0e-9d7a-3f6f0a1b2c3d.local'
const FINGERPRINT = Array(32).fill('AB').join(':')

class FakeChannel extends EventTarget {
  readyState = 'connecting'
  bufferedAmount = 0
  sent: string[] = []
  /** Set by `connect`. Without it the test plays the other side by hand. */
  other?: FakeChannel
  /** Nothing gets through in either direction. */
  cut = false
  /** What another version of the app would have sent instead. */
  rewrite = (text: string) => text

  send = (text: string) => {
    this.sent.push(text)
    this.reach((other) => other.receive(this.rewrite(text)))
  }
  close = vi.fn(() => {
    this.readyState = 'closing'
    this.reach((other) => {
      for (const end of [other, this]) if (end.readyState !== 'closed') end.become('closed')
    })
  })

  /** In order, but never within the call. */
  private reach(arrive: (other: FakeChannel) => void) {
    const { other } = this
    if (!other || this.cut || other.cut) return
    queueMicrotask(() => {
      if (other.readyState !== 'closed') arrive(other)
    })
  }

  become(state: 'open' | 'closed') {
    this.readyState = state
    this.dispatchEvent(new Event(state === 'open' ? 'open' : 'close'))
  }
  receive(data: unknown) {
    this.dispatchEvent(new MessageEvent('message', { data }))
  }
}

/** Follows the standard where it matters here: calls pending at close() never settle. */
export class FakeConnection extends EventTarget {
  static all: FakeConnection[] = []
  static addresses = [`${NAME} 54321 typ host generation 0 network-id 1`]
  static gathers = true
  static hangs = false

  channel = new FakeChannel()
  channelOptions: unknown
  connectionState = 'new'
  iceGatheringState = 'new'
  localDescription: { type: string; sdp: string } | null = null
  remote: RTCSessionDescriptionInit[] = []
  refuse = false
  closed = false
  close = vi.fn(() => void (this.closed = true))

  constructor(readonly config: RTCConfiguration) {
    super()
    FakeConnection.all.push(this)
  }
  createDataChannel(_: string, options: unknown) {
    this.channelOptions = options
    return this.channel
  }
  private async settle() {
    if (this.closed) throw new DOMException('closed', 'InvalidStateError')
    await Promise.resolve()
    if (this.closed || FakeConnection.hangs) await new Promise(() => {})
  }
  async setRemoteDescription(description: RTCSessionDescriptionInit) {
    await this.settle()
    if (this.refuse) throw new DOMException('refused', 'OperationError')
    this.remote.push(description)
  }
  async setLocalDescription() {
    await this.settle()
    const type = this.remote.length ? 'answer' : 'offer'
    const sdp = [
      'v=0',
      'm=application 54321 UDP/DTLS/SCTP webrtc-datachannel',
      'c=IN IP4 203.0.113.9',
      ...FakeConnection.addresses.map((rest) => `a=candidate:1467250027 1 udp 2122260223 ${rest}`),
      `a=candidate:1 1 tcp 1518280447 ${NAME} 9 typ host tcptype active`,
      `a=ice-ufrag:${type}`,
      'a=ice-pwd:abcdefghijklmnopqrstuvwx',
      `a=fingerprint:sha-256 ${FINGERPRINT}`,
      'a=mid:0',
      '',
    ].join('\r\n')
    this.localDescription = { type, sdp }
    if (FakeConnection.gathers)
      queueMicrotask(() => {
        this.iceGatheringState = 'complete'
        this.dispatchEvent(new Event('icegatheringstatechange'))
      })
  }
  become(state: string) {
    this.connectionState = state
    this.dispatchEvent(new Event('connectionstatechange'))
  }
}

/** What the browsers do once the network lets them through. */
export function connect(a: FakeConnection, b: FakeConnection) {
  a.channel.other = b.channel
  b.channel.other = a.channel
  for (const { channel } of [a, b]) channel.become('open')
}

/** Fake timers and a fresh fake browser. The test undoes both. */
export function stubRtc() {
  vi.useFakeTimers()
  vi.stubGlobal('RTCPeerConnection', FakeConnection)
  FakeConnection.all = []
  FakeConnection.addresses = [`${NAME} 54321 typ host generation 0 network-id 1`]
  FakeConnection.gathers = true
  FakeConnection.hangs = false
}
