import { t } from '../i18n'
import type { Playback } from '../training/replay'
import type { Circuit } from '../world/course'
import { wrap } from '../world/path'
import { routeStops } from './routeModel'

export type Place = { name: string; seconds: number; along: number }

export function replayLaps(course: Circuit, playback: Playback) {
  return Math.max(1, Math.ceil(playback.travelledM / course.length))
}

/** A playback lap begins at the rider's chosen origin. A geographic split
 * is not a lap boundary unless it was the start point. No fabricated visits. */
export function replayPlaces(course: Circuit, playback: Playback, lap: number): Place[] {
  if (!Number.isInteger(lap) || lap < 0 || lap >= replayLaps(course, playback)) return []
  const start = course.length * lap
  const stops = routeStops(course)
  const places: Place[] = []
  for (const { at, name } of stops) {
    const delta = wrap(at - playback.origin, course.length)
    const along = start + (Math.abs(delta - course.length) < 1e-6 || delta < 1e-6 ? 0 : delta)
    const seconds = playback.timeAt(along)
    if (seconds !== undefined) places.push({ name, seconds, along })
  }
  if (!places.some((p) => p.along === start)) {
    const seconds = playback.timeAt(start)
    if (seconds !== undefined)
      places.push({
        name: t('Start · ', 'Start · ') + course.progress(playback.origin).segment,
        seconds,
        along: start,
      })
  }
  return places.sort((a, b) => a.along - b.along)
}
