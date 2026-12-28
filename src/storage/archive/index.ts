import { t } from '../../i18n'
import { activitySensors } from '../../trends/metrics'
import type { PulseSession } from '../../training/pulse'
import { completeSeconds, MissingSamples, type Activity, type Entry, type Journal } from '../journal'
import {
  ArchiveError,
  ArchiveValidator,
  addDuration,
  blockSize,
  check,
  decodeBlock,
  encodeBlock,
  format,
  readHeader,
  maxRides,
  parseBlock,
  validatePulseZone,
  validateSeries,
  validateWorkout,
  version,
} from './format'
import { compress, records } from './stream'
import { archiveSummary } from './summary'

export interface ArchiveCounts {
  readonly newCount: number
  readonly existingCount: number
}

export interface ArchivePreview extends ArchiveCounts {
  /** Detached display data. UI edits must never mutate a validated record. */
  readonly incoming: ReadonlyArray<ReturnType<typeof archiveSummary>>
  apply(signal?: AbortSignal): Promise<ArchiveCounts>
}

function failure(error: unknown, signal: AbortSignal | undefined, fallback: string) {
  if (signal?.aborted) return new ArchiveError(t('Vorgang abgebrochen.', 'Cancelled.'))
  if (error instanceof ArchiveError) return error
  if (error instanceof DOMException && error.name === 'QuotaExceededError')
    return new ArchiveError(
      t('Nicht genug lokaler Speicherplatz für die Fahrten.', 'Not enough local storage for the rides.'),
    )
  return new ArchiveError(fallback, { cause: error })
}

type Archive = { blob: Blob; filename: string; count: number }

/** `samples`: no usable series, whatever else is damaged. Otherwise the series is intact, and
 * `pulse-zone` means that the workout is as well, if there is one. */
type Damage = 'samples' | 'workout' | 'pulse-zone'
export type DamagedRide = ReturnType<typeof archiveSummary> & { readonly damage: Damage }

/** The strict export found rides without a usable series, workout or pulse zone. Nothing was exported
 * or changed. */
export class DamagedRides extends ArchiveError {
  constructor(
    readonly damaged: ReadonlyArray<DamagedRide>,
    /** Rides with an intact series, including those that lose their workout and pulse zone in a
     * rescued archive. */
    readonly readableCount: number,
    /** Only after explicit consent: archive a copy without exactly the listed damage.
     * A ride that loses its workout or its global pulse zone always loses both. */
    readonly rescue: (signal?: AbortSignal) => Promise<Archive>,
  ) {
    super(
      t(
        'Beschädigte Fahrten gefunden. Es wurde keine Sicherung erstellt.',
        'Damaged rides found. No backup was created.',
      ),
    )
  }
}

function record({ sensorSummary: _, ...entry }: Entry) {
  return entry
}

type Read =
  | { activity: Activity; damage?: Exclude<Damage, 'samples'> }
  | { activity?: undefined; damage: 'samples' }

/** Reports damage only if the other metadata is valid and the series, workout or pulse zone is
 * proven to be bad. */
async function readRide(db: Journal, listed: Entry, validator: ArchiveValidator): Promise<Read> {
  let activity: Activity
  try {
    activity = await db.load(listed.id)
  } catch (error) {
    if (!(error instanceof MissingSamples)) throw error
    validator.entry(record(listed))
    return { damage: 'samples' }
  }
  validator.entry(record(activity.entry))
  if (!valid(() => validateSeries(activity))) return { damage: 'samples' }
  const damage = !valid(() => validateWorkout(activity.entry))
    ? 'workout'
    : !valid(() => validatePulseZone(activity.entry))
      ? 'pulse-zone'
      : undefined
  if (!damage) return { activity }
  // A detached copy. The stored ride keeps everything. The global zone applied at most until the
  // workout began and would count as the target of the whole ride once the workout is gone.
  // Without a damaged zone, the time in the targets of the workout would pass for the whole of it.
  const {
    workout: _,
    workoutRejected: _rejected,
    pulseZone: __,
    pulseZoneRejected: _unreadable,
    ...entry
  } = activity.entry as Entry & PulseSession
  return { activity: { ...activity, entry }, damage }
}

function valid(validate: () => void) {
  try {
    validate()
    return true
  } catch (error) {
    if (!(error instanceof ArchiveError)) throw error
    return false
  }
}

/** The damage a person has agreed to, by ride ID. */
type Consent = ReadonlyMap<string, Damage>
const missing = (consent?: Consent) =>
  [...(consent?.values() ?? [])].filter((d) => d === 'samples').length

async function* exportRecords(
  db: Journal,
  rides: readonly Entry[],
  consent?: Consent,
  signal?: AbortSignal,
) {
  yield { format, version, count: rides.length - missing(consent) }
  const validator = new ArchiveValidator()
  const found = new Map<string, Damage>()
  const damaged: DamagedRide[] = []
  for (const listed of rides) {
    signal?.throwIfAborted()
    const { activity, damage } = await readRide(db, listed, validator)
    if (consent) check(consent.get(listed.id) === damage, changed)
    else if (damage) {
      found.set(listed.id, damage)
      damaged.push({ ...archiveSummary(listed), damage })
    }
    // Without consent the export has already failed. Only complete the list of damaged rides.
    if (!activity || damaged.length) continue
    yield record(activity.entry)
    for (let i = 0; i < activity.samples.length; i += blockSize) {
      signal?.throwIfAborted()
      yield encodeBlock(activity.samples.slice(i, i + blockSize))
    }
  }
  if (damaged.length)
    throw new DamagedRides(damaged, rides.length - missing(found), (signal) => write(db, signal, found))
}

const changed = t(
  'Die gespeicherten Fahrten haben sich geändert. Bitte starte die Sicherung erneut.',
  'The saved rides have changed. Please start the backup again.',
)

async function write(journal: Journal, signal?: AbortSignal, consent?: Consent): Promise<Archive> {
  try {
    signal?.throwIfAborted()
    const rides: Entry[] = []
    let seconds = 0
    let agreed = 0
    for (const entry of await journal.list()) {
      if (entry.status !== 'saved') continue
      seconds = addDuration(seconds, entry.state.frame.seconds)
      rides.push(entry)
      if (consent?.has(entry.id)) agreed++
    }
    check(
      rides.length <= maxRides,
      t('Das Archiv umfasst mehr als 10.000 Fahrten.', 'The archive holds more than 10,000 rides.'),
    )
    const count = rides.length - missing(consent)
    if (consent) {
      check(agreed === consent.size, changed)
      check(
        count > 0,
        t('Es gibt keine weiteren lesbaren Fahrten.', 'There are no other readable rides.'),
      )
    }
    const blob = await compress(exportRecords(journal, rides, consent, signal), signal)
    const filename =
      (consent ? 'Strom-unvollstaendig-' : 'Strom-') +
      new Date().toISOString().slice(0, 10) +
      '.strom.gz'
    return { blob, filename, count }
  } catch (error) {
    throw failure(
      error,
      signal,
      t('Das Fahrtenarchiv konnte nicht erstellt werden.', 'The ride archive could not be created.'),
    )
  }
}

/** All saved rides or none. Throws DamagedRides if only the series, workouts or pulse zones of single
 * rides are at fault. */
export function exportArchive(journal: Journal, signal?: AbortSignal) {
  return write(journal, signal)
}

type Pending = { entry: Entry; blocks: Float64Array[] }

function* chunks(blocks: Float64Array[]) {
  for (const block of blocks) yield decodeBlock(block)
}

function preview(journal: Journal, pending: Pending[], count: number): ArchivePreview {
  const counts = (newCount: number) => ({ newCount, existingCount: count - newCount })
  return {
    ...counts(pending.length),
    incoming: pending.map(({ entry }) => archiveSummary(entry)),
    async apply(signal) {
      try {
        signal?.throwIfAborted()
        const batch = pending.map(({ entry, blocks }) => ({ entry, chunks: chunks(blocks) }))
        return counts(batch.length ? await journal.addSaved(batch, signal) : 0)
      } catch (error) {
        throw failure(
          error,
          signal,
          t(
            'Die Übernahme ist fehlgeschlagen. Es wurden keine Fahrten hinzugefügt.',
            'The import failed. No rides were added.',
          ),
        )
      }
    },
  }
}

/** Validate the complete file, including skipped IDs and the gzip trailer, before offering a write. */
export async function previewArchive(
  journal: Journal,
  file: Blob,
  signal?: AbortSignal,
): Promise<ArchivePreview> {
  const input = records(file, signal)
  async function next() {
    signal?.throwIfAborted()
    const result = await input.next()
    check(!result.done, t('Das Fahrtenarchiv ist unvollständig.', 'The ride archive is incomplete.'))
    return result.value
  }
  try {
    const { count, revision } = readHeader(await next())
    const ids = new Set(
      await journal.ids().catch(() => {
        throw new ArchiveError(
          t('Die lokalen Fahrten konnten nicht gelesen werden.', 'The local rides could not be read.'),
        )
      }),
    )
    const validator = new ArchiveValidator()
    const pending: Pending[] = []
    for (let i = 0; i < count; i++) {
      const entry = validator.entry(await next())
      if (revision === 1)
        check(
          entry.state.frame.trainerSpeedKmh === undefined &&
            entry.state.partial?.mean.trainerSpeedKmh === undefined,
        )
      validateWorkout(entry)
      validatePulseZone(entry)
      const blocks: Float64Array[] = []
      const seconds = completeSeconds(entry.state)
      for (let j = 0; j < seconds; j += blockSize) {
        blocks.push(parseBlock(await next(), Math.min(blockSize, seconds - j), revision))
      }
      const activity = { entry, samples: blocks.flatMap(decodeBlock) }
      validateSeries(activity)
      if (!ids.has(entry.id)) {
        entry.sensorSummary = activitySensors(activity)
        pending.push({ entry, blocks })
      }
    }
    check(
      (await input.next()).done,
      t('Das Archiv enthält unerwartete weitere Daten.', 'The archive contains unexpected extra data.'),
    )
    return preview(journal, pending, count)
  } catch (error) {
    throw failure(
      error,
      signal,
      t(
        'Die Datei ist beschädigt oder kein gültiges Strom-Archiv.',
        'The file is damaged or not a valid Strom archive.',
      ),
    )
  } finally {
    await input.return(undefined)
  }
}
