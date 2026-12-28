import { t } from '../i18n'
import type { Activity, Entry, Journal } from '../storage/journal'
import { activitySeries } from '../training/analysis'
import { completedAscents } from '../training/ascents'
import type { Climb } from '../world/climbs'
import { circuits } from '../world/course'

/** The fastest complete ascent of a climb within one earlier ride. */
export interface Effort {
  rideId: string
  /** Start of that ride in Unix milliseconds. */
  startedAt: number
  /** Active seconds from foot to summit. */
  duration: number
  watts: number
}

export interface PriorEfforts {
  climb: Climb
  /** Fastest earlier ride. Among equal times, the first one to set it. */
  best?: Effort
  /** Most recent earlier ride, which can be the same one as `best`. */
  latest?: Effort
  /** Comparable rides. Several laps in one ride count once. */
  count: number
  /** Rides that covered this climb but whose recording is damaged. Above zero,
   * `best`, `latest` and `count` may be missing a ride. */
  unreadable: number
  /** Rides that covered this climb with another total mass, left out of the rest. */
  otherMass: number
}

type RideEfforts = ReadonlyMap<number, Effort>

// A few numbers per ride, so the next report doesn't read the archive again.
// Saved rides are immutable. Deleted ones are no longer listed.
const cache = new WeakMap<object, Map<string, { version: string; efforts: RideEfforts }>>()

const mass = ({ state }: Entry) => state.config.weightKg + state.config.bikeKg

function readable(entry: Entry) {
  const { startM, state } = entry
  return (
    state?.version === 1 &&
    startM >= 0 &&
    state.frame?.distanceM >= 0 &&
    !!state.config &&
    mass(entry) > 0
  )
}

/** Whether the ride got from foot to summit, known from its metadata alone. */
function covers({ route, startM, state }: Entry, { from, to }: Climb) {
  const foot = from - startM
  const first = foot < -1e-6 ? foot + circuits[route].length : foot
  return first + to - from <= state.frame.distanceM + 1e-6
}

function fastest(activity: Activity): RideEfforts {
  const { id, startedAt, state } = activity.entry
  const samples = activitySeries(activity)
  let previous = { seconds: 0, distanceM: 0, workKj: 0 }
  // Negated, so that NaN fails as well.
  for (const s of samples) {
    if (!(
      s.seconds >= previous.seconds &&
      s.distanceM >= previous.distanceM &&
      s.workKj >= previous.workKj
    ))
      throw new Error(t('Die Messreihe ist beschädigt.', 'The recorded data is damaged.'))
    previous = s
  }
  for (const key of ['seconds', 'distanceM', 'workKj'] as const)
    if (!(Math.abs(previous[key] - state.frame[key]) < 1e-6))
      throw new Error(
        t('Die Messreihe passt nicht zur Fahrt.', 'The recorded data does not match the ride.'),
      )

  const efforts = new Map<number, Effort>()
  for (const { climb, duration, watts } of completedAscents(activity, samples)) {
    const known = efforts.get(climb.from)
    if (!known || duration < known.duration)
      efforts.set(climb.from, { rideId: id, startedAt, duration, watts })
  }
  return efforts
}

/**
 * Earlier efforts on every climb completed in this ride, keyed by `climb.from`.
 * A climb without a comparable ride is included with a count of zero.
 *
 * Only saved rides on the same course, from the same source and with an earlier
 * start are considered. The virtual speed depends on the total mass of rider and
 * bike, so times with another mass are counted but not compared.
 *
 * Rides are read one at a time, and only if their distance covers a requested
 * climb. Rejects with the reason of the signal once aborted. A read that is
 * already in progress finishes first.
 */
export async function priorEfforts(
  activity: Activity,
  journal: Pick<Journal, 'list' | 'load'>,
  signal: AbortSignal,
): Promise<ReadonlyMap<number, PriorEfforts>> {
  signal.throwIfAborted()
  const result = new Map<number, PriorEfforts>()
  for (const { climb } of completedAscents(activity))
    result.set(climb.from, { climb, count: 0, unreadable: 0, otherMass: 0 })
  if (!result.size) return result

  const { route, source, startedAt } = activity.entry
  const riderMass = mass(activity.entry)
  const entries = (await journal.list()).filter(
    (e) => e.status === 'saved' && e.route === route && e.source === source && e.startedAt < startedAt,
  )
  signal.throwIfAborted()
  let known = cache.get(journal)
  if (!known) cache.set(journal, (known = new Map()))

  // The journal lists the newest ride first.
  for (const entry of entries) {
    const valid = readable(entry)
    const climbs = [...result.values()].filter((c) => !valid || covers(entry, c.climb))
    if (!climbs.length) continue
    if (valid && Math.abs(mass(entry) - riderMass) > 1e-6) {
      for (const c of climbs) c.otherMass++
      continue
    }

    const version = entry.revision + ':' + entry.updatedAt
    const cached = known.get(entry.id)
    let efforts = cached?.version === version ? cached.efforts : undefined
    if (!efforts && valid) {
      try {
        efforts = fastest(await journal.load(entry.id))
        known.set(entry.id, { version, efforts })
      } catch {
        // One damaged ride must not hide the others. Not cached, so it is retried.
      }
      signal.throwIfAborted()
    }
    for (const c of climbs) {
      const effort = efforts?.get(c.climb.from)
      if (!effort) {
        c.unreadable++
        continue
      }
      c.count++
      c.latest ??= effort
      if (!c.best || effort.duration <= c.best.duration) c.best = effort
    }
  }
  return result
}
