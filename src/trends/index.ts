import type { Entry, Source } from '../storage/journal'
import type { RouteId } from '../world/course'
import { totals, type SensorStats, type TrendTotals } from './metrics'

export { activitySensors, pulseTargetTime, type SensorStats, type TrendTotals } from './metrics'
export { bestEfforts, bestPowers, type PowerDuration } from './power'

export type TrendDays = 7 | 28 | 84 | 365 | 'all'
export type BucketSize = 'day' | 'week' | 'month' | 'year'
export interface TrendOptions {
  source: Source
  days: TrendDays
  route?: RouteId
  now?: number
  sensors?: ReadonlyMap<string, SensorStats>
}

/** Local midnight boundaries in Unix milliseconds. The end is exclusive. */
export interface TrendBucket {
  start: number
  end: number
  totals: TrendTotals
}
export interface TrendPeriod extends TrendBucket {
  entries: Entry[]
}
export interface Trends {
  current: TrendPeriod
  previous: TrendPeriod | null
  bucketSize: BucketSize
  buckets: TrendBucket[]
  routes: { route: RouteId; totals: TrendTotals }[]
}

/** Signed change in the original unit and as a percentage of the prior value. */
export function compareMetric(current: number | null, previous: number | null) {
  if (current === null || previous === null || !Number.isFinite(current) || !Number.isFinite(previous))
    return { delta: null, percent: null }
  const delta = current - previous
  return { delta, percent: previous === 0 ? null : (delta / previous) * 100 }
}

function midnight(time: number, days = 0) {
  const date = new Date(time)
  date.setDate(date.getDate() + days)
  return date.setHours(0, 0, 0, 0)
}

function granularity(start: number, end: number): BucketSize {
  if (start >= midnight(end, -28)) return 'day'
  if (start >= midnight(end, -84)) return 'week'
  if (start >= midnight(end, -730)) return 'month'
  return 'year'
}

function nextBoundary(start: number, size: BucketSize) {
  const date = new Date(start)
  if (size === 'year') date.setFullYear(date.getFullYear() + 1, 0, 1)
  else if (size === 'month') date.setMonth(date.getMonth() + 1, 1)
  else return midnight(start, size === 'week' ? 7 : 1)
  return date.setHours(0, 0, 0, 0)
}

function chart(period: TrendPeriod, size: BucketSize, sensors: TrendOptions['sensors']) {
  const buckets: TrendBucket[] = []
  const { entries } = period
  // Walk the newest-first list backwards once, retaining empty periods.
  let index = entries.length
  let start = period.start
  while (start < period.end) {
    const end = Math.min(nextBoundary(start, size), period.end)
    const limit = index
    while (index > 0 && entries[index - 1].startedAt < end) index--
    buckets.push({ start, end, totals: totals(entries.slice(index, limit), sensors) })
    start = end
  }
  return buckets
}

export function buildTrends(entries: readonly Entry[], options: TrendOptions): Trends {
  const { source, days, route, now = Date.now(), sensors } = options
  const end = midnight(now, 1)
  const earliest = days === 'all' ? -Infinity : midnight(end, -2 * days)
  const selected = entries
    .filter((entry) => {
      const frame = entry.state?.frame
      return (
        entry.status === 'saved' &&
        entry.source === source &&
        (route === undefined || entry.route === route) &&
        typeof entry.startedAt === 'number' &&
        entry.startedAt >= earliest &&
        entry.startedAt < end &&
        Number.isFinite(new Date(entry.startedAt).getTime()) &&
        frame &&
        Number.isFinite(frame.seconds) &&
        frame.seconds > 0 &&
        Number.isFinite(frame.distanceM) &&
        frame.distanceM >= 0 &&
        Number.isFinite(frame.ascentM) &&
        frame.ascentM >= 0
      )
    })
    .sort((a, b) => b.startedAt - a.startedAt)

  const start = days === 'all' ? midnight(selected.at(-1)?.startedAt ?? now) : midnight(end, -days)
  function period(start: number, end: number): TrendPeriod {
    const entries = selected.filter((e) => e.startedAt >= start && e.startedAt < end)
    return { start, end, entries, totals: totals(entries, sensors) }
  }
  const current = period(start, end)
  const previous = days === 'all' ? null : period(earliest, start)
  const bucketSize = granularity(start, end)
  const courses = new Set(current.entries.map((e) => e.route))
  const routes = Array.from(courses, (route) => {
    const rides = current.entries.filter((e) => e.route === route)
    return { route, totals: totals(rides, sensors) }
  })
  return { current, previous, bucketSize, buckets: chart(current, bucketSize, sensors), routes }
}
