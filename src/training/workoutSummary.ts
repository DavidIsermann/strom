import type { RideFrame } from '../ride'
import type { Goal, PhaseName, Section, StoredWorkout } from '../workout'

/** Boundaries are sums of fractional clock readings. Less than this is no overlap. */
const sameInstantSeconds = 1e-6

/** Based on the mean pulse of each recorded second. Both bounds count as inside. */
export type ZoneTime = { belowSeconds: number; insideSeconds: number; aboveSeconds: number }

/** Every time is in active seconds, so pauses do not count. */
export type SectionSummary = {
  phase: PhaseName
  begunBy: Section['begunBy']
  /** What the rider asked for. Neither proof of a request to the trainer nor of its effect. */
  goal: Goal
  /** Absent if only the rider could end this section. */
  plannedSeconds?: number
  from: number
  /** End of the section, or of the ride while it was still running. */
  to: number
  seconds: number
  /**
   * Part of `seconds` in recorded seconds that reach across a boundary. Their only mean belongs to
   * both sides, so they enter no statistics. A section within one second consists of nothing else.
   */
  mixedSeconds: number
  /** Absent without any usable measurement. `measuredSeconds` is the weight of the mean. */
  power?: { measuredSeconds: number; meanWatts: number }
  /** The same for the pulse. `zone` exists only for a pulse goal, with that section's own bounds. */
  heartRate?: { measuredSeconds: number; meanBpm: number; zone?: ZoneTime }
}

type Sums = { mixed: number; powerTime: number; joules: number; pulseTime: number; beats: number }

/**
 * Separates the recorded ride into the sections of its workout, in order and without unridden ones.
 * `frames` are chronological means per second, including the partial last one, as in
 * `activitySeries`. `elapsedSeconds` is the active time of the same ride. If the workout is ahead of
 * it, they were not stored together and there is no summary.
 */
export function summarizeWorkout(
  workout: StoredWorkout,
  frames: readonly RideFrame[],
  elapsedSeconds: number,
): SectionSummary[] | undefined {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < workout.clock) return
  const parts = workout.sections
    .map(({ phase, goal, begunBy, seconds, from, to }) => {
      // Never beyond the plan. What followed it was not recorded and is not guessed here.
      const end = to ?? Math.min(elapsedSeconds, from + (seconds ?? Infinity))
      const sums: Sums = { mixed: 0, powerTime: 0, joules: 0, pulseTime: 0, beats: 0 }
      const zone: ZoneTime = { belowSeconds: 0, insideSeconds: 0, aboveSeconds: 0 }
      return { phase, goal, begunBy, planned: seconds, from, to: end, sums, zone }
    })
    .filter(({ from, to }) => to > from)

  let first = 0
  let recorded = 0
  for (const { seconds: end, powerW, heartRateBpm } of frames) {
    // A frame describes its own second at most. After a gap it says nothing about the missing ones.
    const start = Math.max(recorded, Math.ceil(end) - 1)
    if (!(end > start)) continue
    recorded = end
    while (first < parts.length && parts[first].to <= start + sameInstantSeconds) first++
    if (first === parts.length) break
    const { from, to, goal, sums, zone } = parts[first]
    if (start < from - sameInstantSeconds || end > to + sameInstantSeconds) {
      for (let i = first; i < parts.length && parts[i].from < end - sameInstantSeconds; i++) {
        const part = parts[i]
        part.sums.mixed += Math.min(end, part.to) - Math.max(start, part.from)
      }
      continue
    }
    const dt = end - start
    if (Number.isFinite(powerW) && powerW >= 0) {
      sums.powerTime += dt
      sums.joules += powerW * dt
    }
    if (heartRateBpm === undefined || !Number.isFinite(heartRateBpm) || heartRateBpm <= 0) continue
    sums.pulseTime += dt
    sums.beats += heartRateBpm * dt
    if (goal.kind !== 'pulse') continue
    if (heartRateBpm < goal.min) zone.belowSeconds += dt
    else if (heartRateBpm > goal.max) zone.aboveSeconds += dt
    else zone.insideSeconds += dt
  }

  return parts.map(({ phase, goal, begunBy, planned, from, to, sums, zone }) => ({
    phase,
    begunBy,
    goal,
    ...(planned !== undefined && { plannedSeconds: planned }),
    from,
    to,
    seconds: to - from,
    mixedSeconds: sums.mixed,
    ...(sums.powerTime > 0 && {
      power: { measuredSeconds: sums.powerTime, meanWatts: sums.joules / sums.powerTime },
    }),
    ...(sums.pulseTime > 0 && {
      heartRate: {
        measuredSeconds: sums.pulseTime,
        meanBpm: sums.beats / sums.pulseTime,
        ...(goal.kind === 'pulse' && { zone }),
      },
    }),
  }))
}
