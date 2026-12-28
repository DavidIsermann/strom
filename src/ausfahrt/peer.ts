import type { Link, LinkEvents } from './link'

/**
 * A direct connection between two browsers in the same local network, without any server. One side
 * creates an invitation, the other one an answer. Both are plain texts that the riders pass on by hand:
 *
 *   host:  const invitation = await createInvitation()   show invitation.text
 *   guest: const reply = await answerInvitation(text)    show reply.text
 *   host:  await invitation.accept(replyText)
 *   both:  hand `open` to the joint ride as soon as it is there. It reports `open()` once the riders are
 *          connected, which a finished `accept()` does not mean yet.
 *
 * A later rendezvous service can carry the same two texts. Nothing behind `open` changes then.
 *
 * Nothing starts before one of the two functions is called. No STUN or TURN server is ever asked. The
 * texts hold only what is needed to connect, and only local addresses are taken from or put into them.
 */

/** Fits `OpenLink` of the joint ride. */
export interface PeerLink extends Link {
  readonly pair: true
  /** Drops the text if it is too long, if the riders are not connected or if the network is stuck. */
  send(text: string): void
  /** Still delivers what was sent before. `lost` is not called afterwards. */
  close(): void
}
export type OpenPeerLink = (on: LinkEvents) => PeerLink

export interface PeerReply {
  /** One line to copy. It contains local network addresses, so it is only meant for the other rider. */
  readonly text: string
  /**
   * Can be used once, at any time. The callbacks never run before it has returned. `lost(true)` comes at
   * most once and is final: a new invitation is needed. Short interruptions are not reported.
   */
  readonly open: OpenPeerLink
  /** Gives up the connection in any state. An opened link that was not closed itself reports `lost(true)`. */
  close(): void
}

export interface PeerInvitation extends PeerReply {
  /** Rejects with a `PeerError` for a wrong text. The right one can still be passed after that. */
  accept(answer: string): Promise<void>
}

export interface PeerOptions {
  /** Cancels the preparation. Use `close()` once the invitation or the answer is there. */
  signal?: AbortSignal
}

/**
 * - `unsupported`: this browser has no WebRTC
 * - `unreadable`: not a complete text of this version
 * - `wrong-kind`: an invitation instead of an answer, or the other way round
 * - `other-invitation`: the answer belongs to another invitation
 * - `already-used`: an answer was accepted before
 * - `no-address`: no usable local address, probably no network
 * - `closed`: the connection was given up in the meantime
 */
export type PeerProblem =
  | 'unsupported'
  | 'unreadable'
  | 'wrong-kind'
  | 'other-invitation'
  | 'already-used'
  | 'no-address'
  | 'closed'

export class PeerError extends Error {
  constructor(readonly problem: PeerProblem) {
    super(`Peer connection: ${problem}`)
    this.name = 'PeerError'
  }
}

/** Characters of one message, in both directions. */
export const MAX_MESSAGE = 2048
/** Characters of an invitation or an answer. */
export const MAX_TEXT = 4096
/** Bytes that may wait for the network. Positions are outdated by the time a longer queue is sent. */
const MAX_WAITING_BYTES = 16_384
/** Messages kept until the link is opened. */
const MAX_EARLY = 32
const MAX_ADDRESSES = 16

/** Longest search for local addresses. Those found by then are used. */
export const GATHER_MS = 5_000
/** From accepting the answer to the connection. */
export const CONNECT_MS = 30_000
/** From the answer to the connection. Its text has to be sent and pasted by hand in this time. */
export const ANSWER_MS = 600_000
/** Time for the last message when closing. */
export const CLOSE_MS = 1_000

export function createInvitation({ signal }: PeerOptions = {}): Promise<PeerInvitation> {
  return prepare(signal, async (peer) => {
    const id = crypto.randomUUID()
    const text = await peer.describe('offer', id)
    let accepted = false
    return {
      text,
      open: peer.open,
      close: () => peer.end(),
      async accept(answer) {
        const description = read(answer, 'answer')
        if (description.id !== id) throw new PeerError('other-invitation')
        if (accepted) throw new PeerError('already-used')
        accepted = true
        peer.wait(CONNECT_MS, () => peer.end())
        try {
          await peer.unlessEnded(peer.pc.setRemoteDescription(toSdp(description)))
        } catch (error) {
          accepted = false
          peer.wait()
          throw error
        }
      },
    }
  })
}

export async function answerInvitation(
  invitation: string,
  { signal }: PeerOptions = {},
): Promise<PeerReply> {
  const description = read(invitation, 'offer')
  return prepare(signal, async (peer) => {
    await peer.pc.setRemoteDescription(toSdp(description))
    const text = await peer.describe('answer', description.id)
    peer.wait(ANSWER_MS, () => peer.end())
    return { text, open: peer.open, close: () => peer.end() }
  })
}

/** Closes the connection again if the work fails or is cancelled. */
async function prepare<T>(
  signal: AbortSignal | undefined,
  work: (peer: Peer) => Promise<T>,
): Promise<T> {
  signal?.throwIfAborted()
  if (typeof RTCPeerConnection === 'undefined') throw new PeerError('unsupported')
  const peer = createPeer()
  const cancel = () => peer.end(signal!.reason)
  signal?.addEventListener('abort', cancel)
  try {
    return await peer.unlessEnded(work(peer))
  } catch (error) {
    peer.end()
    throw error
  } finally {
    signal?.removeEventListener('abort', cancel)
  }
}

type Peer = ReturnType<typeof createPeer>

function createPeer() {
  const pc = new RTCPeerConnection({ iceServers: [] })
  // Agreed on by both sides in advance, so a channel opened by the other browser is never used.
  const channel = pc.createDataChannel('ausfahrt', { negotiated: true, id: 0 })

  let listener: Parameters<OpenPeerLink>[0] | undefined
  let taken = false
  let connected = false
  let announced = false
  let ended = false
  const early: string[] = []

  let timer: ReturnType<typeof setTimeout> | undefined
  let stop!: (reason: unknown) => void
  const stopped = new Promise<never>((_, reject) => (stop = reject))
  stopped.catch(() => {})

  /** Replaces the only running timer, or just stops it. */
  function wait(ms?: number, then?: () => void) {
    if (ended) return
    clearTimeout(timer)
    if (then) timer = setTimeout(then, ms)
  }

  /** Browsers never settle a call that was pending when its connection was closed. */
  const unlessEnded = <T>(call: Promise<T>) => Promise.race([stopped, call])

  /** Passes on everything that happened so far. The listener may close the link in every callback. */
  function report() {
    if (connected && !announced && listener) {
      announced = true
      listener.open()
    }
    while (listener && early.length) listener.message(early.shift()!)
    if (ended && listener) {
      const on = listener
      listener = undefined
      on.lost(true)
    }
  }

  function end(reason: unknown = new PeerError('closed')) {
    if (ended) return
    wait()
    ended = true
    stop(reason)
    if (channel.readyState === 'open') {
      // Closing the connection right away would discard a goodbye that was just sent.
      timer = setTimeout(() => pc.close(), CLOSE_MS)
      channel.close()
    } else pc.close()
    report()
  }

  channel.addEventListener('open', () => {
    if (ended) return
    wait()
    connected = true
    report()
  })
  channel.addEventListener('message', ({ data }: MessageEvent<unknown>) => {
    if (ended || typeof data !== 'string' || data.length > MAX_MESSAGE) return
    if (!listener && early.length >= MAX_EARLY) return
    early.push(data)
    report()
  })
  channel.addEventListener('close', () => {
    if (!ended) return end()
    clearTimeout(timer)
    pc.close()
  })
  pc.addEventListener('connectionstatechange', () => {
    // `disconnected` can recover. Before the first contact, `failed` may only mean that the answer has
    // not been pasted yet. The timers cover that phase.
    if (pc.connectionState === 'failed' && connected) end()
  })

  const open: OpenPeerLink = (on) => {
    if (taken) throw new Error('This peer link was already opened')
    taken = true
    listener = on
    queueMicrotask(report) // The caller has to know the link before the first callback.
    return {
      pair: true,
      send(text) {
        if (ended || channel.readyState !== 'open' || text.length > MAX_MESSAGE) return
        // UTF-8 takes at most three bytes for each of these characters.
        if (channel.bufferedAmount + text.length * 3 > MAX_WAITING_BYTES) return
        channel.send(text)
      },
      close() {
        listener = undefined
        end()
      },
    }
  }

  async function describe(kind: Kind, id: string) {
    const gathered = new Promise<void>((resolve) => {
      wait(GATHER_MS, resolve)
      pc.addEventListener('icegatheringstatechange', () => {
        if (pc.iceGatheringState === 'complete') resolve()
      })
    })
    await pc.setLocalDescription()
    await gathered
    wait()
    return write(kind, id, pc.localDescription!.sdp)
  }

  return { pc, open, end, wait, unlessEnded, describe }
}

type Kind = 'offer' | 'answer'

/** All that differs between two session descriptions of a single data channel. */
interface Description {
  v: 1
  kind: Kind
  /** Of the invitation. The answer repeats it. */
  id: string
  ufrag: string
  pwd: string
  fingerprint: string
  /** Priority, address and port, separated by spaces. */
  addresses: string[]
}

const BYTE = String.raw`(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)`
/**
 * The random name that browsers show instead of an address, or a private address. With anything else, a
 * pasted text could make the browser contact a computer outside the local network.
 */
const LOCAL = [
  String.raw`[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\.local`,
  String.raw`(?:10\.${BYTE}|192\.168|169\.254|172\.(?:1[6-9]|2\d|3[01]))\.${BYTE}\.${BYTE}`,
  String.raw`(?:fe[89ab][\da-f]|f[cd][\da-f]{2}):[\da-f:]{1,34}`,
].join('|')
const PORT = String.raw`[1-9]\d{0,4}`

const patterns = {
  id: /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/,
  ufrag: /^[A-Za-z\d+/]{4,256}$/,
  pwd: /^[A-Za-z\d+/]{22,256}$/,
  fingerprint: /^[\dA-F]{2}(:[\dA-F]{2}){31}$/i,
  address: new RegExp(`^\\d{1,10} (?:${LOCAL}) ${PORT}$`, 'i'),
}
/** The browser's own line, UDP only. */
const candidate = new RegExp(
  `^a=candidate:\\S+ 1 udp (\\d{1,10}) (${LOCAL}) (${PORT}) typ host(?: .*)?$`,
  'gim',
)

/** Base64, as messengers may change quotes, dashes and names that look like a web address. */
function write(kind: Kind, id: string, sdp: string): string {
  const value = (name: string) => sdp.match(new RegExp(`^a=${name}(\\S+)`, 'm'))?.[1]
  const addresses = [...sdp.replaceAll('\r', '').matchAll(candidate)]
    .map(([, priority, address, port]) => `${priority} ${address} ${port}`)
    .slice(0, MAX_ADDRESSES)
  if (!addresses.length) throw new PeerError('no-address')
  const text = btoa(
    JSON.stringify({
      v: 1,
      kind,
      id,
      ufrag: value('ice-ufrag:'),
      pwd: value('ice-pwd:'),
      fingerprint: value('fingerprint:sha-256 '),
      addresses,
    }),
  )
  read(text, kind) // Better no invitation than one that the other side cannot read.
  return text
}

function read(text: string, kind: Kind): Description {
  if (text.length > MAX_TEXT) throw new PeerError('unreadable')
  let found: Partial<Record<keyof Description, unknown>> | null
  try {
    found = JSON.parse(atob(text)) // atob() ignores line breaks added on the way.
  } catch {
    throw new PeerError('unreadable')
  }
  const matches = (value: unknown, pattern: RegExp) => typeof value === 'string' && pattern.test(value)
  if (
    found?.v !== 1 ||
    (found.kind !== 'offer' && found.kind !== 'answer') ||
    !matches(found.id, patterns.id) ||
    !matches(found.ufrag, patterns.ufrag) ||
    !matches(found.pwd, patterns.pwd) ||
    !matches(found.fingerprint, patterns.fingerprint) ||
    !Array.isArray(found.addresses) ||
    found.addresses.length < 1 ||
    found.addresses.length > MAX_ADDRESSES ||
    !found.addresses.every((address) => matches(address, patterns.address))
  )
    throw new PeerError('unreadable')
  if (found.kind !== kind) throw new PeerError('wrong-kind')
  return found as Description
}

/** Built here, so a pasted text can never add audio, video or anything else to the connection. */
function toSdp({ kind, ufrag, pwd, fingerprint, addresses }: Description): RTCSessionDescriptionInit {
  const lines = [
    'v=0',
    'o=- 1 1 IN IP4 127.0.0.1',
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    ...addresses.map((entry, i) => `a=candidate:${i + 1} 1 udp ${entry} typ host`),
    `a=ice-ufrag:${ufrag}`,
    `a=ice-pwd:${pwd}`,
    `a=fingerprint:sha-256 ${fingerprint}`,
    // Browsers answer `actpass` with `active`.
    `a=setup:${kind === 'offer' ? 'actpass' : 'active'}`,
    'a=mid:0',
    'a=sctp-port:5000',
    `a=max-message-size:${MAX_MESSAGE * 4}`,
  ]
  return { type: kind, sdp: lines.join('\r\n') + '\r\n' }
}
