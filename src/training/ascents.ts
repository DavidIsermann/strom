import type { Activity } from '../storage/journal'
import { climbs, type Climb } from '../world/climbs'
import { circuits } from '../world/course'
import { activitySeries } from './analysis'
import { crossing } from './splits'

export interface Ascent {
  climb: Climb
  /** Start relative to this workout, not to the start line of the course. */
  metres: number
  seconds: number
  duration: number
  watts: number
}

/** Only efforts observed from foot to summit. The journal clock excludes pauses.
 * The two boundary samples are split proportionally to the metres covered.
 * No segment records or mutable leaderboards are needed in the database. */
export function completedAscents(activity: Activity, samples = activitySeries(activity)): Ascent[] {
  const { startM, route } = activity.entry
  const course = circuits[route]
  const total = samples.at(-1)?.distanceM ?? 0
  if (total <= 0) return []
  const result: Ascent[] = []
  const sections = climbs(course)
  for (let offset = -startM; offset < total; offset += course.length) {
    for (const climb of sections) {
      const metres = offset + climb.from
      const summit = offset + climb.to
      if (metres < -1e-6 || summit > total + 1e-6) continue
      const start = crossing(samples, Math.max(0, metres))
      const end = crossing(samples, Math.min(total, summit))
      if (!start || !end || end.seconds <= start.seconds) continue
      const duration = end.seconds - start.seconds
      result.push({
        climb,
        metres: Math.max(0, metres),
        seconds: start.seconds,
        duration,
        watts: Math.max(0, ((end.workKj - start.workKj) * 1000) / duration),
      })
    }
  }
  return result
}
