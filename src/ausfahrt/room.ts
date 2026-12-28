import {
  JointRide,
  newTabCode,
  readTabCode,
  tabLink,
  type Introduction,
  type JointState,
  type OwnPosition,
} from './index'
import {
  answerInvitation,
  createInvitation,
  PeerError,
  type PeerInvitation,
  type PeerProblem,
  type PeerReply,
} from './peer'

export type RoomStep =
  | 'idle'
  | 'preparing'
  | 'invitation'
  | 'answer'
  | 'accepting'
  | 'connecting'
  | 'local'
  | 'connected'
  | 'ended'

export interface RoomState {
  readonly joint: JointState
  readonly step: RoomStep
  readonly mode?: 'local' | 'devices'
  /** A short code for windows of one browser, or one local connection text.
   * Never written to storage, the URL, the console or the activity. */
  readonly text?: string
  readonly problem?: PeerProblem | 'tab-code' | 'tab-unsupported' | 'failed'
}

function problem(error: unknown) {
  return error instanceof PeerError ? error.problem : 'failed'
}

/** A single voluntary pairing, even when the dialog is temporarily hidden.
 * No RTC, tab channel, timer or device access on construction. */
export class RideRoom {
  readonly joint: JointRide
  private state: RoomState
  private readonly listeners = new Set<() => void>()
  private attempt?: AbortController
  private invitation?: PeerInvitation

  constructor(own: () => OwnPosition) {
    this.joint = new JointRide(own)
    this.state = { step: 'idle', joint: this.joint.getState() }
    this.joint.subscribe(() => {
      const joint = this.joint.getState()
      if (joint.status === 'off') return
      if (joint.status === 'ended' || joint.status === 'full' || joint.status === 'disconnected') {
        this.reset()
        this.set({ step: 'ended', joint })
        return
      }
      if (joint.companion) {
        this.invitation = undefined
        this.set({
          step: 'connected',
          mode: this.state.mode,
          joint,
          // A tab host can welcome another window after its guest leaves.
          text: this.state.mode === 'local' && joint.role === 'host' ? this.state.text : undefined,
        })
        return
      }
      this.set({ ...this.state, step: this.state.mode === 'local' ? 'local' : this.state.step, joint })
    })
  }

  getState = () => this.state
  subscribe = (notify: () => void) => {
    this.listeners.add(notify)
    return () => {
      this.listeners.delete(notify)
    }
  }
  private set(next: RoomState) {
    this.state = next
    for (const fn of this.listeners) fn()
  }
  private reset() {
    this.attempt?.abort()
    this.attempt = undefined
    this.invitation = undefined
  }
  leave = () => {
    this.reset()
    this.joint.leave()
    if (this.state.step !== 'idle' || this.state.problem)
      this.set({ step: 'idle', joint: this.joint.getState() })
  }

  local(me: Introduction, input?: string) {
    if (this.state.step !== 'idle') return
    const host = input === undefined
    try {
      const code = host ? newTabCode() : readTabCode(input)
      if (!code) return this.set({ ...this.state, problem: 'tab-code' })
      this.set({ step: 'local', mode: 'local', joint: this.joint.getState(), text: code })
      this.joint[host ? 'host' : 'join'](tabLink(code), me)
    } catch {
      this.leave()
      this.set({ ...this.state, problem: 'tab-unsupported' })
    }
  }

  invite(me: Introduction) {
    return this.start(me)
  }
  join(me: Introduction, text: string) {
    return this.start(me, text)
  }
  private async start(me: Introduction, input?: string) {
    if (this.state.step !== 'idle') return
    const attempt = (this.attempt = new AbortController())
    this.set({ step: 'preparing', mode: 'devices', joint: this.joint.getState() })
    let peer: PeerReply | undefined
    try {
      const { signal } = attempt
      peer =
        input === undefined
          ? await createInvitation({ signal })
          : await answerInvitation(input, { signal })
      if (attempt !== this.attempt) return peer.close()
      const host = 'accept' in peer
      if (host) this.invitation = peer as PeerInvitation
      this.joint[host ? 'host' : 'join'](peer.open, me)
      if (attempt === this.attempt)
        this.set({ ...this.state, step: host ? 'invitation' : 'answer', text: peer.text })
    } catch (error) {
      peer?.close()
      if (attempt !== this.attempt) return
      this.leave()
      this.set({ ...this.state, problem: problem(error) })
    }
  }
  async accept(text: string) {
    const invitation = this.invitation
    if (!invitation || this.state.step !== 'invitation') return
    this.set({ ...this.state, step: 'accepting', problem: undefined })
    try {
      await invitation.accept(text)
      if (this.invitation !== invitation) return
      this.invitation = undefined
      // The exchange succeeded. Only the peer handshake means we have a rider.
      this.set({ step: 'connecting', mode: 'devices', joint: this.joint.getState() })
    } catch (error) {
      if (this.invitation === invitation)
        this.set({ ...this.state, step: 'invitation', problem: problem(error) })
    }
  }
}
