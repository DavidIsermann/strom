import type { RideEngine, RideFrame } from '../ride'
import type { Entry } from '../storage/journal'
import type { PulseSession, PulseTarget, PulseZone } from '../training/pulse'
import { rideTargets, type TargetSpan, type TargetTime } from '../training/sectionTargets'
import { targetBands } from './dataLanes'

type Riding = Readonly<{
  session: Readonly<PulseSession>
  /** Zone and time from before a workout that began during the ride, as in `Workout.session`. */
  zoneBefore?: PulseZone
  engine: Pick<RideEngine, 'samples' | 'snapshot'>
}>
/** The pulse targets of a running ride with a workout, counted as in its later report. */
export type LiveTargets =
  /**
   * `spans` and `time` begin with the zone from before the workout, as in the report. `current` is
   * the target of the running section, absent if that one has none.
   */
  | { kind: 'sections'; spans: TargetSpan[]; time?: TargetTime; current?: PulseTarget }
  | { kind: 'none' | 'invalid' }

/**
 * Follows one ride at a time and returns `undefined` for a ride without a workout. The result equals
 * `rideTargets(ride.currentActivity())`, but a long ride is neither copied nor counted again: a
 * second that the workout has passed keeps its section, so its time is added up once.
 */
export function targetReader() {
  let source: readonly RideFrame[] | undefined
  let settled = 0
  let sum: TargetTime = { measuredSeconds: 0, insideSeconds: 0 }

  return ({ session, zoneBefore, engine }: Riding): LiveTargets | undefined => {
    const { workout } = session
    if (workout === undefined) return
    const { samples } = engine
    if (samples !== source) {
      source = samples
      settled = 0
      sum = { measuredSeconds: 0, insideSeconds: 0 }
    }
    const state = engine.snapshot(samples.length)
    // A damaged one can be `null`. The report calls it unreadable, so it must not be passed over.
    const pulseZone = zoneBefore !== undefined ? zoneBefore : session.pulseZone
    const entry: Entry & PulseSession = {
      ...session,
      pulseZone,
      updatedAt: 0,
      status: 'open',
      revision: 0,
      state,
    }
    // The time before the workout is a sum already. Counted with every part, it would add up again.
    const sectionsOnly: Entry & PulseSession = { ...entry, pulseZone: undefined }
    const plus = (a: TargetTime, frames: readonly RideFrame[]): TargetTime => {
      const part = rideTargets({ entry: sectionsOnly, samples: [] }, frames)
      const time = part.kind === 'sections' ? part.time : undefined
      if (!time) return a
      return {
        measuredSeconds: a.measuredSeconds + time.measuredSeconds,
        insideSeconds: a.insideSeconds + time.insideSeconds,
      }
    }
    // Without samples this counts the partial last second and the time before the workout only.
    const last = rideTargets({ entry, samples: [] })
    if (last.kind !== 'sections') return { kind: last.kind === 'invalid' ? 'invalid' : 'none' }

    let passed = settled
    while (passed < samples.length && samples[passed].seconds <= workout.clock) passed++
    if (passed > settled) {
      sum = plus(sum, samples.slice(settled, passed))
      settled = passed
    }
    // The workout can be a moment behind the ride. A section may still end within these seconds.
    let time = settled < samples.length ? plus(sum, samples.slice(settled)) : sum
    if (last.time)
      time = {
        measuredSeconds: time.measuredSeconds + last.time.measuredSeconds,
        insideSeconds: time.insideSeconds + last.time.insideSeconds,
      }

    const { goal, from, seconds = Infinity } = workout.sections[workout.sections.length - 1]
    const applies = goal.kind === 'pulse' && state.frame.seconds <= from + seconds
    return {
      kind: 'sections',
      spans: last.spans,
      ...(time.measuredSeconds > 0 && { time }),
      ...(applies && { current: { min: goal.min, max: goal.max } }),
    }
  }
}

/** The targets below the drawn part of the curve. They end with it, nothing is drawn ahead. */
export const liveBands = (
  spans: readonly TargetSpan[],
  { from, to, length }: { from: number; to: number; length: number },
) =>
  targetBands(
    spans.map((span) => ({ ...span, from: span.from - from, to: Math.min(span.to, to) - from })),
    length,
  )
