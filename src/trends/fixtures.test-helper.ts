import { RideEngine } from '../ride'
import type { Activity, Entry } from '../storage/journal'

export const engine = () => new RideEngine({ weightKg: 75, bikeKg: 9, ftp: 200 }, () => 0)

export function activity(ride: RideEngine, overrides: Partial<Entry> = {}): Activity {
  return {
    entry: {
      id: 'one',
      source: 'trainer',
      status: 'saved',
      revision: 1,
      startedAt: new Date(2025, 0, 3, 10).getTime(),
      updatedAt: new Date(2025, 0, 3, 12).getTime(),
      route: 'city',
      startM: 0,
      pauses: [],
      calibrated: true,
      targetMinutes: 45,
      state: ride.snapshot(ride.samples.length),
      ...overrides,
    },
    samples: ride.samples,
  }
}
