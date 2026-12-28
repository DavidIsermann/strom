import { circuits, type RouteId } from '../world/course'
import { wrap } from '../world/path'
import { callSign } from '../rider/club'
import { suggestAlias } from './alias'
import { Follow, gap } from './follow'
import type { Link, OpenLink } from './link'
import {
  companionStyle,
  courseLength,
  encode,
  parse,
  type CompanionStyle,
  type Elsewhere,
  type Message,
  type OwnPosition,
  type Position,
} from './protocol'

export type { Link, LinkEvents, OpenLink } from './link'
export type { CompanionStyle, OwnPosition } from './protocol'
export { suggestAlias } from './alias'
export { newTabCode, readTabCode, tabLink } from './tabLink'
export { workoutPosition, type RideView } from './workout'

export const SEND_MS = 250
export const IDLE_SEND_MS = 1000

export type JointStatus =
  | 'off'
  /** The link is not up yet. */
  | 'opening'
  /** Up, but nobody has joined or answered yet. */
  | 'waiting'
  /** A guest without an answer for a while. Still trying. */
  | 'unanswered'
  | 'together'
  | 'interrupted'
  /** The place is taken. The link is closed. */
  | 'full'
  /** The host has left, or the guest of a link for just two. The link is closed. */
  | 'ended'
  /** The link failed for good, perhaps before it was ever up. It is closed. */
  | 'disconnected'

export interface JointState {
  readonly status: JointStatus
  readonly role?: 'host' | 'guest'
  /** Present while someone holds the place, even during an interruption. */
  readonly companion?: {
    readonly alias: string
    readonly rider: CompanionStyle
    /** Also missing while the companion rides a course that this version does not know. */
    readonly route?: RouteId
    /** Known with the first position, like `course`. */
    readonly phase?: OwnPosition['phase']
    /** Only on the `same` course there is a figure and a marker. */
    readonly course?: 'same' | 'other-route' | 'other-version'
  }
}

/** Added to Motion in the live view only. */
export interface CompanionMotion {
  distanceM: number
  speedMps: number
  moving: boolean
  opacity: number
  style: CompanionStyle
}

export interface CompanionMarker {
  /** Unwrapped. `Path.at()` closes the round. */
  distanceM: number
  /** Along the shorter way round, positive when the companion is ahead. */
  gapM: number
  /** Interrupted, so this is the last known place. */
  stale: boolean
}

/** What the user confirmed for this one joint ride. */
export interface Introduction {
  alias: string
  rider: CompanionStyle
}

interface Partner extends Introduction {
  id: string
  follow: Follow
  last?: Position | Elsewhere
}

interface Active extends Introduction {
  id: string
  role: 'host' | 'guest'
  link?: Link
  up: boolean
  /** When the current wait for an answer began. */
  waitingSince?: number
  greetedAt: number
  sentAt: number
  sentState: string
  seq: number
  partner?: Partner
  timer?: ReturnType<typeof setInterval>
}

const UNANSWERED_MS = 5000
/** Timers may fire a little early. */
const JITTER_MS = 50
const off: JointState = { status: 'off' }

/** A ride for two that exists only between host() or join() and leave().
 * It reads the own position and can never change the workout. */
export class JointRide {
  private active?: Active
  private state = off
  private readonly listeners = new Set<() => void>()

  constructor(
    private readonly own: () => OwnPosition,
    private readonly now = () => performance.now(),
  ) {}

  /** Only from a click. Takes the first guest and turns others away. */
  host(open: OpenLink, me: Introduction) {
    this.begin('host', open, me)
  }

  /** Only from a click. */
  join(open: OpenLink, me: Introduction) {
    this.begin('guest', open, me)
  }

  /** Also for unmounting and `pagehide`. May be called at any time. */
  leave() {
    this.end(off, true)
  }

  subscribe = (notify: () => void) => {
    this.listeners.add(notify)
    return () => {
      this.listeners.delete(notify)
    }
  }
  /** The same object until something changes. Positions are not part of it. */
  getState = () => this.state

  /** For each picture of the live view. Null when there is nothing to draw. */
  motion(): CompanionMotion | null {
    const partner = this.active?.partner
    if (partner?.last?.type !== 'position' || this.relation(partner.last) !== 'same') return null
    const figure = partner.follow.figure(this.now())
    return figure.opacity > 0 ? { ...figure, style: partner.rider } : null
  }

  /** A suggested starting point, never an instruction to move the local rider.
   * Only a compatible, fresh fix can be used, even across a course change. */
  meetingPoint() {
    const partner = this.active?.partner
    if (partner?.last?.type !== 'position' || partner.follow.silent(this.now())) return
    const { route, courseM, distanceM } = partner.last
    if (courseM !== courseLength(route)) return
    return { route, at: wrap(distanceM, circuits[route].length) }
  }

  /** For the map, which shows the reported place as soon as the companion stands. */
  marker(): CompanionMarker | null {
    const partner = this.active?.partner
    if (partner?.last?.type !== 'position' || this.relation(partner.last) !== 'same') return null
    const { last, follow } = partner
    const t = this.now()
    const stale = follow.silent(t)
    const distanceM = last.phase === 'riding' && !stale ? follow.distance(t) : last.distanceM
    return { distanceM, gapM: gap(distanceM, this.own().distanceM, courseLength(last.route)), stale }
  }

  private begin(role: Active['role'], open: OpenLink, { alias, rider }: Introduction) {
    this.leave()
    const active: Active = {
      id: crypto.randomUUID(),
      role,
      alias: callSign(alias) || suggestAlias(),
      rider: companionStyle(rider),
      up: false,
      greetedAt: -Infinity,
      sentAt: -Infinity,
      sentState: '',
      seq: 0,
    }
    this.active = active
    // A closed link may still deliver something. It belongs to a ride that is over.
    const current = (react: () => void) => {
      if (this.active !== active) return
      react()
      if (this.active === active) this.publish()
    }
    try {
      const link = open({
        open: () => current(() => this.opened(active)),
        message: (text) => current(() => this.receive(active, parse(text))),
        lost: (final) =>
          current(() => {
            if (final) return this.end({ status: 'disconnected', role }, false)
            active.up = false
            active.waitingSince ??= this.now()
            active.partner?.follow.lose(this.now())
          }),
      })
      // Left again by a listener while the link was opening.
      if (this.active !== active) return link.close()
      active.link = link
    } catch (error) {
      if (this.active === active) this.end(off, false)
      throw error
    }
    // Not an animation loop: messages go out at 4 Hz at most and only while a link exists.
    active.timer = setInterval(() => current(() => this.beat(active)), SEND_MS)
    if (active.up) this.opened(active)
    this.publish()
  }

  private end(state: JointState, farewell: boolean) {
    const { active } = this
    this.active = undefined
    if (active) {
      clearInterval(active.timer)
      if (farewell && active.up) this.send(active, { v: 1, from: active.id, type: 'bye' })
      active.link?.close()
    }
    this.show(state)
  }

  private opened(active: Active) {
    active.up = true
    active.waitingSince = this.now()
    if (active.role === 'guest') this.greet(active)
  }

  private beat(active: Active) {
    if (!active.up) return
    const t = this.now()
    const { partner } = active
    const searching = active.role === 'guest' && (!partner || partner.follow.silent(t))
    if (searching && t - active.greetedAt >= IDLE_SEND_MS - JITTER_MS) this.greet(active)
    if (partner) this.report(active)
  }

  private receive(active: Active, message?: Message | Elsewhere) {
    if (!message || message.from === active.id) return
    const t = this.now()
    const { partner } = active
    const known = message.from === partner?.id
    switch (message.type) {
      case 'hello': {
        // A guest asks everyone, the host answers one.
        if (message.to !== (active.role === 'host' ? undefined : active.id)) return
        const taken = partner && !known && !partner.follow.silent(t)
        if (taken) {
          if (active.role === 'host') this.refuse(active, message.from)
          return
        }
        const { from: id, alias, rider } = message
        if (known) Object.assign(partner, { alias, rider })
        else active.partner = { id, alias, rider, follow: new Follow() }
        active.partner!.follow.hear(t)
        if (active.role === 'host') this.greet(active, id)
        this.report(active, true)
        return
      }
      case 'position':
      case 'elsewhere':
        if (!known) {
          // Their place went to someone else while they were silent.
          if (active.role === 'host') this.refuse(active, message.from)
        } else if (!partner.last || message.seq > partner.last.seq) {
          partner.last = message
          if (message.type === 'position') partner.follow.place(message, t)
          else partner.follow.away(t)
        }
        return
      case 'full':
        if (active.role === 'guest' && message.to === active.id && (!partner || known))
          this.end({ status: 'full', role: 'guest' }, false)
        return
      case 'bye':
        if (!known) return
        if (active.role === 'guest' || active.link?.pair)
          this.end({ status: 'ended', role: active.role }, false)
        else active.partner = undefined
    }
  }

  private greet(active: Active, to?: string) {
    active.greetedAt = this.now()
    const { id: from, alias, rider } = active
    this.send(active, { v: 1, from, type: 'hello', to, alias, rider })
  }

  private refuse(active: Active, to: string) {
    this.send(active, { v: 1, from: active.id, type: 'full', to })
  }

  private report(active: Active, now = false) {
    const t = this.now()
    const { route, distanceM, speedMps, phase, leg } = this.own()
    const state = `${route} ${phase} ${leg}`
    const due =
      phase === 'riding' || state !== active.sentState || t - active.sentAt >= IDLE_SEND_MS - JITTER_MS
    if (!now && !due) return
    active.sentAt = t
    active.sentState = state
    this.send(active, {
      v: 1,
      from: active.id,
      type: 'position',
      seq: active.seq++,
      courseM: courseLength(route),
      route,
      distanceM,
      speedMps,
      phase,
      leg,
    })
  }

  private send(active: Active, message: Message) {
    const text = encode(message)
    try {
      active.link?.send(text)
    } catch {
      // A link can close before it reports the loss. The silence that follows shows it.
    }
  }

  private relation(place: Position | Elsewhere) {
    if (place.type === 'elsewhere' || place.route !== this.own().route) return 'other-route'
    const { route, courseM } = place
    return courseM === courseLength(route) ? 'same' : 'other-version'
  }

  private status({ role, up, waitingSince, partner }: Active): JointStatus {
    const t = this.now()
    if (partner) return partner.follow.silent(t) ? 'interrupted' : 'together'
    if (waitingSince === undefined) return 'opening'
    if (!up) return 'interrupted'
    return role === 'guest' && t - waitingSince >= UNANSWERED_MS ? 'unanswered' : 'waiting'
  }

  private publish() {
    const { active } = this
    if (!active) return
    const { partner, role } = active
    this.show({
      status: this.status(active),
      role,
      ...(partner && {
        companion: {
          alias: partner.alias,
          rider: partner.rider,
          ...(partner.last && {
            ...(partner.last.type === 'position' && { route: partner.last.route }),
            phase: partner.last.phase,
            course: this.relation(partner.last),
          }),
        },
      }),
    })
  }

  private show(state: JointState) {
    if (JSON.stringify(state) === JSON.stringify(this.state)) return
    this.state = state
    for (const notify of this.listeners) notify()
  }
}
