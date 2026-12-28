import type { Reading } from '../ride'
import type { Activity, Entry } from '../storage/journal'
import { recordedPulseZone } from '../training/analysis'
import { rideTargets, type TargetTime } from '../training/sectionTargets'

interface SensorMeans {
  avgHeartRateBpm: number | null
  heartRateSeconds: number
  avgCadenceRpm: number | null
  cadenceSeconds: number
}

export interface SensorStats extends SensorMeans {
  id: string
  source: Entry['source']
  revision: number
  /** Only for a ride with a workout: time within the pulse targets of its sections. Absent without
   * a usable workout or any measurement. Always two numbers, however long the ride was. */
  targetTime?: TargetTime
}

export interface TrendTotals extends SensorMeans {
  count: number
  seconds: number
  distanceM: number
  ascentM: number
  avgPowerW: number | null
  avgSpeedKmh: number | null
  /** Time within the target that applied: the global zone, or that of the section in a workout. */
  zone2Seconds: number | null
  zoneMeasuredSeconds: number
  /** Part of `zoneMeasuredSeconds` that was judged by section targets instead of the global zone. */
  sectionMeasuredSeconds: number
}

class Mean {
  seconds = 0
  private sum = 0

  add(value: number | null | undefined, seconds: number) {
    if (
      value == null ||
      !Number.isFinite(value) ||
      value < 0 ||
      !Number.isFinite(seconds) ||
      seconds <= 0
    )
      return
    this.sum += value * seconds
    this.seconds += seconds
  }

  get value() {
    return this.seconds ? this.sum / this.seconds : null
  }
}

/** Cache by entry id. Each sample represents one active second, even after a pause. */
export function activitySensors({ entry, samples }: Activity): SensorStats {
  const { id, source, revision, state } = entry
  const heart = new Mean()
  const cadence = new Mean()
  function measure({ heartRateBpm, cadenceRpm }: Reading, seconds: number) {
    if (source === 'trainer' && heartRateBpm) heart.add(heartRateBpm, seconds)
    cadence.add(cadenceRpm, seconds)
  }
  if (entry.status === 'saved') {
    for (const sample of samples) measure(sample, 1)
    if (state.partial) measure(state.partial.mean, state.partial.seconds)
  }
  const targets =
    entry.status === 'saved' && entry.workout !== undefined ? rideTargets({ entry, samples }) : undefined
  const targetTime = targets?.kind === 'sections' ? targets.time : undefined
  return {
    id,
    source,
    revision,
    avgHeartRateBpm: heart.value,
    heartRateSeconds: heart.seconds,
    avgCadenceRpm: cadence.value,
    cadenceSeconds: cadence.seconds,
    ...(targetTime && { targetTime }),
  }
}

/** Only a summary of exactly this stored version of the ride. */
function matching(entry: Entry, stats = entry.sensorSummary) {
  const { id, source, revision } = entry
  return stats?.id === id && stats.source === source && stats.revision === revision ? stats : undefined
}

/**
 * Time within the pulse target of a saved ride, without its series. A stored workout alone decides,
 * even if it is damaged. The global zone is then never used instead. `undefined` means not measured.
 */
export function pulseTargetTime(
  entry: Entry,
  stats?: SensorStats,
): (TargetTime & { by: 'sections' | 'ride' }) | undefined {
  if (entry.workout === undefined) {
    const zone = recordedPulseZone(entry)
    return (
      zone && { by: 'ride', measuredSeconds: zone.measuredSeconds, insideSeconds: zone.inZoneSeconds }
    )
  }
  const time = entry.source === 'trainer' ? matching(entry, stats)?.targetTime : undefined
  if (!time) return
  const { measuredSeconds, insideSeconds } = time
  if (
    measuredSeconds > 0 &&
    insideSeconds >= 0 &&
    insideSeconds <= measuredSeconds &&
    measuredSeconds <= entry.state.frame.seconds + 1e-6
  )
    return { by: 'sections', measuredSeconds, insideSeconds }
}

export function totals(
  entries: readonly Entry[],
  sensors?: ReadonlyMap<string, SensorStats>,
): TrendTotals {
  const power = new Mean()
  const heart = new Mean()
  const cadence = new Mean()
  let seconds = 0,
    distanceM = 0,
    ascentM = 0,
    zoneMeasuredSeconds = 0,
    sectionMeasuredSeconds = 0,
    inZone = 0
  for (const entry of entries) {
    const frame = entry.state.frame
    seconds += frame.seconds
    distanceM += frame.distanceM
    ascentM += frame.ascentM
    const watts =
      Number.isFinite(frame.workKj) && frame.workKj >= 0
        ? (frame.workKj * 1000) / frame.seconds
        : frame.avgPowerW
    power.add(watts, frame.seconds)

    const stats = matching(entry, sensors?.get(entry.id))
    const time = pulseTargetTime(entry, stats)
    if (time) {
      zoneMeasuredSeconds += time.measuredSeconds
      if (time.by === 'sections') sectionMeasuredSeconds += time.measuredSeconds
      inZone += time.insideSeconds
    }
    if (stats) {
      heart.add(stats.avgHeartRateBpm, stats.heartRateSeconds)
      cadence.add(stats.avgCadenceRpm, stats.cadenceSeconds)
    }
  }
  return {
    count: entries.length,
    seconds,
    distanceM,
    ascentM,
    avgSpeedKmh: seconds ? (distanceM / seconds) * 3.6 : null,
    avgPowerW: power.value,
    zone2Seconds: zoneMeasuredSeconds ? inZone : null,
    zoneMeasuredSeconds,
    sectionMeasuredSeconds,
    avgHeartRateBpm: heart.value,
    heartRateSeconds: heart.seconds,
    avgCadenceRpm: cadence.value,
    cadenceSeconds: cadence.seconds,
  }
}
