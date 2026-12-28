import type { RideFrame } from '../ride'
import type { Activity } from '../storage/journal'
import { restoreWorkout, slowPacing, storeWorkout, type Section, type StoredProblem } from '../workout'
import { activitySeries } from './analysis'
import { storedPulseZone, type PulseTarget } from './pulse'
import { summarizeWorkout, type SectionSummary, type ZoneTime } from './workoutSummary'

/** Active seconds of the ride with one pulse target. Chronological, never overlapping. */
export type TargetSpan = { from: number; to: number; target: PulseTarget }
/** `measuredSeconds` counts only time with both a target and a pulse. */
export type TargetTime = { measuredSeconds: number; insideSeconds: number }
export type TargetProblem = StoredProblem | 'riding-time' | 'pulse-zone'

/** Where the pulse targets of a ride come from. `time` is absent without any measurement. */
export type RideTargets =
  /**
   * Ride with a workout. `spans` leaves out sections without a pulse goal and may be empty. It begins
   * with the target of the ride if that applied until the workout started. That is no section.
   */
  | { kind: 'sections'; sections: SectionSummary[]; spans: TargetSpan[]; time?: TargetTime }
  /** Older ride, or one without a workout: a single target. `time` was counted from live packets. */
  | { kind: 'ride'; spans: TargetSpan[]; time?: TargetTime }
  | { kind: 'none' }
  /** Something is stored but unusable. Never replaced by another target. */
  | { kind: 'invalid'; problem: TargetProblem }

/**
 * From its start on, a stored workout alone decides, even if it is damaged or has no pulse goal. The
 * global zone counts only before it, or for the whole ride without one. A workout that was once
 * rejected stays unusable. `samples` must come from `activitySeries` of the same activity.
 */
export function rideTargets(activity: Activity, samples = activitySeries(activity)): RideTargets {
  const { entry } = activity
  if (entry.source !== 'trainer') return { kind: 'none' }
  const elapsed = entry.state.frame.seconds
  if (entry.workout !== undefined) {
    // The stored clock can lag behind the ride. Phases that ended in between end on schedule.
    const restored = restoreWorkout(entry.workout, elapsed)
    if (!restored.ok) return { kind: 'invalid', problem: restored.problem }
    // The ride has caught up since, but nobody rode by these targets.
    if (entry.workoutRejected) return { kind: 'invalid', problem: 'riding-time' }
    const sections = summarizeWorkout(storeWorkout(restored.state), samples, elapsed)
    if (!sections) return { kind: 'invalid', problem: 'riding-time' }
    const spans: TargetSpan[] = []
    const time: TargetTime = { measuredSeconds: 0, insideSeconds: 0 }
    const begin = restored.state.sections[0].from
    if (begin > 0 && (entry as { pulseZone?: unknown }).pulseZone !== undefined) {
      const zone = storedPulseZone(entry)
      if (!zone || zone.measuredSeconds > begin + 1e-6) return { kind: 'invalid', problem: 'pulse-zone' }
      spans.push({ from: 0, to: begin, target: zone.target })
      time.measuredSeconds = zone.measuredSeconds
      time.insideSeconds = zone.inZoneSeconds
    }
    for (const { goal, from, to, heartRate } of sections) {
      if (goal.kind !== 'pulse') continue
      spans.push({ from, to, target: { min: goal.min, max: goal.max } })
      time.measuredSeconds += heartRate?.measuredSeconds ?? 0
      time.insideSeconds += heartRate?.zone?.insideSeconds ?? 0
    }
    return { kind: 'sections', sections, spans, ...(time.measuredSeconds > 0 && { time }) }
  }

  if ((entry as { pulseZone?: unknown }).pulseZone === undefined) return { kind: 'none' }
  const zone = storedPulseZone(entry)
  if (!zone) return { kind: 'invalid', problem: 'pulse-zone' }
  const { target, measuredSeconds, inZoneSeconds } = zone
  return {
    kind: 'ride',
    spans: [{ from: 0, to: elapsed, target }],
    ...(measuredSeconds > 0 && { time: { measuredSeconds, insideSeconds: inZoneSeconds } }),
  }
}

/** `summarizeWorkout` reads only the bounds and times. Its type requires the rest. */
const asSection = ({ from, to, target }: TargetSpan): Section => ({
  phase: 'main',
  begunBy: 'plan',
  goal: { kind: 'pulse', ...target, startWatts: 0, pacing: slowPacing },
  from,
  to,
})

/**
 * Target and time below, inside and above it for one recorded second. `undefined` if none applies or
 * if the second reaches across a boundary. `zone` is absent without a pulse.
 */
export function targetSecond(
  spans: readonly TargetSpan[],
  frame: RideFrame,
): { target: PulseTarget; zone?: ZoneTime } | undefined {
  let low = 0
  let high = spans.length
  while (low < high) {
    const mid = (low + high) >> 1
    if (spans[mid].to < frame.seconds) low = mid + 1
    else high = mid
  }
  // A rounded boundary can lie just before the end of its second, so the previous span may own it.
  const near = spans.slice(Math.max(0, low - 1), low + 1)
  const parts = summarizeWorkout(
    {
      version: 2,
      sections: near.map(asSection),
      requests: [],
      clock: 0,
      ceilingWatts: null,
      heldWatts: null,
    },
    [frame],
    frame.seconds,
  )
  // Every recorded second has watts. Only the section that owns it completely received them.
  const owner = parts?.findIndex(({ power }) => power) ?? -1
  if (owner < 0) return
  const zone = parts![owner].heartRate?.zone
  return { target: near[owner].target, ...(zone && { zone }) }
}
