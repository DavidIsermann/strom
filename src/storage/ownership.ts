import { t } from '../i18n'
import type { Entry } from './journal'

const heldKey = (id: string) => 'strom.recording.' + id
const lastRide = 'strom.recording'

export class RecordingBusy extends Error {
  constructor() {
    super(t('Diese Fahrt läuft in einem anderen Fenster.', 'This ride is running in another window.'))
  }
}

// A remembered id is just a hint. Browsers can clone sessionStorage when a
// tab is duplicated; only the exclusive lock authorizes a recovery or delete.
export function rememberRecording(id?: string) {
  if (typeof window === 'undefined') return
  try {
    if (id) window.sessionStorage.setItem(lastRide, id)
    else window.sessionStorage.removeItem(lastRide)
  } catch {
    // Blocked storage must not stop a ride.
  }
}

export function recentRecording(entries: Entry[]) {
  let preferred: string | null = null
  try {
    preferred = window.sessionStorage.getItem(lastRide)
  } catch {
    // The journal is already ordered by start time.
  }
  const open = entries.filter((entry) => entry.status === 'open')
  return open.find((entry) => entry.id === preferred) ?? open[0]
}

function manager() {
  return typeof window === 'undefined' ? undefined : window.navigator?.locks
}

/** List only abandoned recordings, never a neighbour's paused workout.
 * This snapshot is for display only. Recheck on every action. */
export async function availableRecordings(entries: Entry[]) {
  const locks = manager()
  if (!locks?.query || !entries.some((entry) => entry.status === 'open')) return entries
  const { held } = await locks.query()
  const keys = new Set(held?.map((lock) => lock.name))
  return entries.filter((entry) => entry.status !== 'open' || !keys.has(heldKey(entry.id)))
}

/** Acquire before reading the checkpoint. A lock lasts across pauses and
 * backgrounding. Chrome releases it when the document is destroyed, even on a
 * crash. Don't enqueue a waiter which could steal a ride minutes later. Older
 * clients without Web Locks still have the journal's revision checks. */
export function reserveRecording(id: string): Promise<() => void> {
  const locks = manager()
  if (!locks) return Promise.resolve(() => {})
  return new Promise((accept, reject) => {
    void locks
      .request(heldKey(id), { ifAvailable: true }, (lock) => {
        if (!lock) return reject(new RecordingBusy())
        return new Promise<void>((release) => accept(release))
      })
      .catch(reject)
  })
}
