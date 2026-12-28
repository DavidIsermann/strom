import type { Activity, Entry } from '../storage/journal'
import type { RideFrame } from '../ride'
import { storedPulseZone } from './pulse'

export function recordedPulseZone(entry: Entry) {
  const zone = storedPulseZone(entry)
  return zone && zone.measuredSeconds > 0 ? zone : undefined
}

export function total(entries: readonly Entry[]) {
  const summary = { seconds: 0, metres: 0, climb: 0, kj: 0, watts: 0, count: entries.length }
  let zone2: number | undefined
  for (const entry of entries) {
    const f = entry.state.frame
    summary.seconds += f.seconds
    summary.metres += f.distanceM
    summary.climb += f.ascentM
    // With a workout the global zone did not apply. See `pulseTargetTime` for its own targets.
    const zone = entry.workout === undefined ? recordedPulseZone(entry) : undefined
    if (zone) zone2 = (zone2 ?? 0) + zone.inZoneSeconds
    summary.kj += f.workKj
  }
  summary.watts = summary.seconds ? (summary.kj * 1000) / summary.seconds : 0
  return { ...summary, zone2 }
}

/** Local midnight boundaries, including daylight-saving changes. */
export function calendar(entries: readonly Entry[], now: number, span = 28) {
  const day = new Date(now)
  day.setHours(0, 0, 0, 0)
  const days = Array.from({ length: span + 1 }, (_, i) => {
    const date = new Date(day)
    date.setDate(day.getDate() - span + 1 + i)
    return date.getTime()
  })
  return days.slice(0, -1).map((ts, i) => ({
    ts,
    ...total(entries.filter((e) => e.startedAt >= ts && e.startedAt < days[i + 1])),
  }))
}
export function activitySeries({ entry, samples }: Activity) {
  const { frame, partial } = entry.state
  if (!partial) return samples
  return [
    ...samples,
    {
      ...frame,
      heartRateBpm: undefined,
      cadenceRpm: undefined,
      trainerSpeedKmh: undefined,
      ...partial.mean,
    },
  ]
}

type OptionalSensor = 'heartRateBpm' | 'cadenceRpm' | 'trainerSpeedKmh'

/** Only intervals with a recorded mean contribute, including a valid partial last second.
 * Zone time is tracked separately from live packets and may include shorter intervals. */
export function sensorSummary(series: readonly RideFrame[], key: OptionalSensor) {
  let sum = 0,
    duration = 0,
    previous = 0
  for (const s of series) {
    const dt = s.seconds - previous
    previous = s.seconds
    const n = s[key]
    if (n === undefined) continue
    sum += n * dt
    duration += dt
  }
  return { mean: duration ? sum / duration : undefined, seconds: duration }
}

export function average(series: readonly RideFrame[], key: OptionalSensor) {
  return sensorSummary(series, key).mean
}
