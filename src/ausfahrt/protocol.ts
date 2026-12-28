import type { RiderStyle } from '../rider'
import { callSign } from '../rider/club'
import { normalize } from '../training/profile'
import { circuits, type RouteId } from '../world/course'

export const MAX_MESSAGE_CHARS = 2048
const MAX_DISTANCE_M = 1e7
const MAX_SPEED_MPS = 100

const phases = ['ready', 'riding', 'paused'] as const

/** The only view of the local ride. Reading it must not call ride.tick(). */
export interface OwnPosition {
  route: RouteId
  /** Start plus ridden metres, not wrapped at the seam. */
  distanceM: number
  /** Virtual speed, 0 unless riding. */
  speedMps: number
  phase: (typeof phases)[number]
  /** Increases when a ride starts, ends or is recovered. */
  leg: number
}

export type CompanionStyle = Omit<RiderStyle, 'callsign' | 'raceNumber'>

type Envelope = { v: 1; from: string }
export type Hello = Envelope & { type: 'hello'; to?: string; alias: string; rider: CompanionStyle }
export type Position = Envelope & { type: 'position'; seq: number; courseM: number } & OwnPosition
export type Message =
  Hello | Position | (Envelope & { type: 'full'; to: string }) | (Envelope & { type: 'bye' })
/** A valid position on a course that only a newer app knows. Never sent, and its name stays outside. */
export type Elsewhere = Envelope & { type: 'elsewhere' } & Pick<Position, 'seq' | 'phase'>

const cents = (n: number) => Math.round(n * 100) / 100

/** Both sides must know the same version of a course to share it. */
export const courseLength = (route: RouteId) => cents(circuits[route].length)

/** Named one by one, so that a new profile field stays at home until someone adds it here. */
export function companionStyle(input: unknown): CompanionStyle {
  const { rider } = normalize({ rider: (input ?? undefined) as RiderStyle | undefined })
  return {
    athlete: rider.athlete,
    build: rider.build,
    skin: rider.skin,
    helmet: rider.helmet,
    kit: rider.kit,
    jersey: rider.jersey,
    clubColor: rider.clubColor,
    trimColor: rider.trimColor,
    bib: rider.bib,
    socks: rider.socks,
    shoes: rider.shoes,
    gloves: rider.gloves,
    bike: rider.bike,
    wheels: rider.wheels,
    tape: rider.tape,
    bottle: rider.bottle,
  }
}

/** The only way out. Never spread an object from the app into a message. */
export function encode(message: Message): string {
  const { from, type } = message
  switch (type) {
    case 'hello':
      return JSON.stringify({
        v: 1,
        from,
        type,
        to: message.to,
        alias: callSign(message.alias),
        rider: companionStyle(message.rider),
      })
    case 'position':
      return JSON.stringify({
        v: 1,
        from,
        type,
        seq: message.seq,
        courseM: message.courseM,
        route: message.route,
        distanceM: cents(message.distanceM),
        speedMps: message.phase === 'riding' ? cents(message.speedMps) : 0,
        phase: message.phase,
        leg: message.leg,
      })
    case 'full':
      return JSON.stringify({ v: 1, from, type, to: message.to })
    case 'bye':
      return JSON.stringify({ v: 1, from, type })
  }
}

/** The form of every course name, also of future ones. */
const COURSE_NAME = /^[a-z][a-z\d-]{0,31}$/

const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[\w-]{8,64}$/.test(value)
const isCount = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0
const within = (value: unknown, max: number): value is number =>
  typeof value === 'number' && value >= 0 && value <= max

/** Rebuilds a message from its known fields. Anything else counts as not received. */
export function parse(text: unknown): Message | Elsewhere | undefined {
  if (typeof text !== 'string' || text.length > MAX_MESSAGE_CHARS) return
  let data: Record<string, unknown> | null
  try {
    data = JSON.parse(text)
  } catch {
    return
  }
  if (typeof data !== 'object' || data === null || data.v !== 1 || !isId(data.from)) return
  const envelope = { v: 1, from: data.from } as const
  switch (data.type) {
    case 'hello': {
      const alias = callSign(data.alias)
      if (!alias || (data.to !== undefined && !isId(data.to))) return
      return { ...envelope, type: 'hello', to: data.to, alias, rider: companionStyle(data.rider) }
    }
    case 'position': {
      const { seq, courseM, route, distanceM, speedMps, leg } = data
      const phase = phases.find((p) => p === data.phase)
      if (!phase || typeof route !== 'string' || !COURSE_NAME.test(route)) return
      if (!isCount(seq) || !isCount(leg) || !within(courseM, MAX_DISTANCE_M)) return
      if (!within(distanceM, MAX_DISTANCE_M) || !within(speedMps, MAX_SPEED_MPS)) return
      if (!Object.hasOwn(circuits, route)) return { ...envelope, type: 'elsewhere', seq, phase }
      return {
        ...envelope,
        type: 'position',
        seq,
        courseM,
        route: route as RouteId,
        distanceM,
        speedMps: phase === 'riding' ? speedMps : 0,
        phase,
        leg,
      }
    }
    case 'full':
      return isId(data.to) ? { ...envelope, type: 'full', to: data.to } : undefined
    case 'bye':
      return { ...envelope, type: 'bye' }
  }
}
