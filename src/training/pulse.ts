import type { Entry, Session } from '../storage/journal'

export type PulseTarget = { min: number; max: number }
export type PulseZone = {
  target: PulseTarget
  measuredSeconds: number
  inZoneSeconds: number
}

// Journal stores session metadata alongside the engine snapshot, including on checkpoints.
// Next to a workout, `pulseZone` holds only the time before the workout began.
export type PulseSession = Session & {
  pulseZone?: PulseZone
  /** `pulseZone` was unusable when a ride without a workout went on. It stays as it was and is never
   * used again, even once the ride has caught up with its time. */
  pulseZoneRejected?: true
}

export function validPulseTarget(target?: PulseTarget): PulseTarget | undefined {
  if (!target) return
  const { min, max } = target
  if (Number.isInteger(min) && Number.isInteger(max) && min > 0 && min < max && max <= 255)
    return { min, max }
}

/** A checkpoint may contain the rider's bounds before the first measurement. */
export function storedPulseZone(entry: Entry & PulseSession): PulseZone | undefined {
  if (entry.source !== 'trainer' || !entry.pulseZone || entry.pulseZoneRejected) return
  const { target, measuredSeconds, inZoneSeconds } = entry.pulseZone
  if (
    validPulseTarget(target) &&
    Number.isFinite(measuredSeconds) &&
    Number.isFinite(inZoneSeconds) &&
    inZoneSeconds >= 0 &&
    inZoneSeconds <= measuredSeconds &&
    measuredSeconds <= entry.state.frame.seconds + 1e-6
  )
    return entry.pulseZone
}
