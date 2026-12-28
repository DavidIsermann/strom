import { clamp, wrap } from '../world/path'
import type { Position } from './protocol'

/** How far a position is carried on with its last speed. */
export const PREDICT_S = 2
/** Without a message for this long the connection counts as interrupted. */
export const SILENT_MS = 5000
/** From this error on the companion jumps instead of gliding. */
export const SNAP_M = 25
export const FADE_MS = 400
/** Time constant for corrections. */
const SETTLE_S = 0.5
/** Someone shown too far ahead gives up at most this share of their speed, so never rolls backwards. */
const YIELD = 0.5

/** Metres from own to other along the shorter way round, positive when the other is ahead. */
export const gap = (otherM: number, ownM: number, lengthM: number) =>
  wrap(otherM - ownM + lengthM / 2, lengthM) - lengthM / 2

function remaining(offsetM: number, speedMps: number, seconds: number) {
  const rate = YIELD * speedMps
  if (offsetM > 0 && rate === 0) return offsetM
  const easy = rate * SETTLE_S
  if (offsetM <= easy) return offsetM * Math.exp(-seconds / SETTLE_S)
  const slowing = (offsetM - easy) / rate
  if (seconds < slowing) return offsetM - rate * seconds
  return easy * Math.exp((slowing - seconds) / SETTLE_S)
}

/** The companion between two messages. Every value depends on the given local time alone,
 * so nothing has to run per frame and skipped frames change nothing. */
export class Follow {
  private last?: Position
  private at = 0
  private offsetM = 0
  private silentFrom = Infinity
  private entry = { at: 0, opacity: 0 }
  private leaving?: { distanceM: number; opacity: number; until: number }

  silent(t: number) {
    return t >= this.silentFrom
  }

  /** Any message from the companion shows that they are still there. */
  hear(t: number) {
    if (this.silent(t)) this.entry = { at: t, opacity: this.opacity(t) }
    this.silentFrom = t + SILENT_MS
  }

  lose(t: number) {
    this.silentFrom = Math.min(this.silentFrom, t)
  }

  place(next: Position, t: number) {
    this.hear(t)
    const { last } = this
    const sameCourse = last?.route === next.route && last.courseM === next.courseM
    const offsetM = this.distance(t) - next.distanceM
    // Before the start the chosen place may move anywhere, which is not riding.
    const glides =
      sameCourse && last.leg === next.leg && next.phase !== 'ready' && Math.abs(offsetM) < SNAP_M
    if (!sameCourse) {
      this.leaving = undefined
      this.entry = { at: t, opacity: 0 }
    } else if (last.leg !== next.leg) {
      if (!this.leaving || t >= this.leaving.until)
        this.leaving = { distanceM: this.distance(t), opacity: this.opacity(t), until: t + FADE_MS }
      this.entry = { at: this.leaving.until, opacity: 0 }
    }
    this.offsetM = glides ? offsetM : 0
    this.last = next
    this.at = t
  }

  /** Still there, but on a course without a place here. The next place starts afresh. */
  away(t: number) {
    this.hear(t)
    this.last = undefined
    this.leaving = undefined
  }

  /** Unwrapped, like the position it comes from. */
  distance(t: number) {
    if (!this.last) return 0
    const { distanceM, speedMps } = this.last
    const seconds = clamp((t - this.at) / 1000, 0, PREDICT_S)
    return distanceM + speedMps * seconds + remaining(this.offsetM, speedMps, seconds)
  }

  /** What the world shows. After a new leg the figure first fades at its old place. */
  figure(t: number) {
    const { leaving } = this
    if (leaving && t < leaving.until)
      return {
        distanceM: leaving.distanceM,
        speedMps: 0,
        moving: false,
        opacity: (leaving.opacity * (leaving.until - t)) / FADE_MS,
      }
    const moving = this.last?.phase === 'riding' && t - this.at < PREDICT_S * 1000
    return {
      distanceM: this.distance(t),
      speedMps: moving ? this.last!.speedMps : 0,
      moving,
      opacity: this.opacity(t),
    }
  }

  private opacity(t: number) {
    if (!this.last) return 0
    const { at, opacity } = this.entry
    const entering = opacity + (1 - opacity) * clamp((t - at) / FADE_MS, 0, 1)
    return entering * (1 - clamp((t - this.silentFrom) / FADE_MS, 0, 1))
  }
}
