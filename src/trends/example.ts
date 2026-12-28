import { t } from '../i18n'
import { RideEngine } from '../ride'
import type { Activity, Entry } from '../storage/journal'
import { circuits, type RouteId } from '../world/course'

// On-demand introduction for an empty journal. Never connect this module to Journal.
const rides: [number, RouteId, number, number][] = [
  [1, 'long', 72, 177],
  [3, 'city', 22, 151],
  [6, 'north', 35, 182],
  [9, 'city', 24, 170],
  [11, 'north', 31, 158],
  [14, 'long', 61, 161],
  [17, 'city', 40, 168],
  [20, 'north', 32, 154],
  [24, 'city', 20, 178],
  [26, 'long', 52, 147],
  [30, 'north', 30, 141],
  [35, 'long', 64, 153],
  [39, 'city', 20, 167],
  [41, 'north', 28, 159],
  [45, 'city', 26, 134],
  [47, 'long', 51, 152],
  [50, 'city', 24, 139],
  [53, 'north', 31, 146],
]

export function exampleRide(id: string, now: number): Activity {
  const i = rides.findIndex(([day]) => id === 'sample-' + day)
  if (i < 0) throw new Error(t('Unbekannte Beispielfahrt', 'Unknown example ride'))
  const [offset, route, minutes, base] = rides[i]
  const date = new Date(now)
  date.setDate(date.getDate() - offset)
  const startedAt = date.setHours(16 + ((i * 3) % 5), (17 + i * 7) % 60, 0, 0)
  const engine = new RideEngine({ weightKg: 74, bikeKg: 8, ftp: 240 }, circuits[route].gradeAt, circuits[route].limitAt)
  const seconds = minutes * 60 + ((17 * i) % 52)
  for (let t = 0; t < seconds; t++) {
    const variation = 11 * Math.sin(t * 0.02) + 6 * Math.sin(t * 0.28) + 4 * Math.cos(t * 0.17)
    const interval = t % 720 > 655 ? 72 : t % 720 > 500 ? -15 : 0
    const warmup = Math.min(1, (t + 16) / 120, (seconds - t + 8) / 80)
    engine.advance(1, { powerW: Math.round((base + variation + interval) * warmup) })
  }
  return {
    entry: {
      id,
      startedAt,
      updatedAt: startedAt + seconds * 1000,
      source: 'demo',
      route,
      startM: 0,
      pauses: [],
      calibrated: false,
      targetMinutes: minutes,
      revision: 0,
      status: 'saved',
      state: engine.snapshot(seconds),
    },
    samples: engine.samples,
  }
}

/** Yield between batches and retain only totals. Rebuild a trace when opened. */
export async function exampleEntries(now: number) {
  const entries: Entry[] = []
  for (const [offset] of rides) {
    if (entries.length % 3 === 0) await new Promise((resolve) => setTimeout(resolve, 0))
    entries.push(exampleRide('sample-' + offset, now).entry)
  }
  return entries
}
