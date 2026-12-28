import type { Activity } from '../storage/journal'

const durations = [5, 60, 300, 1200] as const
export type PowerDuration = (typeof durations)[number]

export type Effort = { watts: number; endSeconds: number }

/** Highest mean power for each uninterrupted window of complete one-second observations. */
export function bestEfforts({ entry, samples }: Activity): Record<PowerDuration, Effort | null> {
  const best: Record<PowerDuration, Effort | null> = { 5: null, 60: null, 300: null, 1200: null }
  if (entry.status !== 'saved') return best

  const stops = new Set<number>()
  const mixed = new Set<number>()
  for (const { at, duration } of entry.pauses ?? []) {
    if (duration <= 0) continue
    // A pause inside an active second mixes pre- and post-pause power in one sample.
    if (Number.isInteger(at)) stops.add(at)
    else mixed.add(Math.ceil(at))
  }

  const sums = { 5: 0, 60: 0, 300: 0, 1200: 0 }
  let run = 0
  for (let i = 0; i < samples.length; i++) {
    const { seconds, powerW } = samples[i]
    if (
      !Number.isInteger(seconds) ||
      seconds < 1 ||
      mixed.has(seconds) ||
      !Number.isFinite(powerW) ||
      powerW < 0
    ) {
      run = 0
      continue
    }
    if (samples[i - 1]?.seconds !== seconds - 1 || stops.has(seconds - 1)) run = 0
    run++
    for (const width of durations) {
      sums[width] = run === 1 ? powerW : sums[width] + powerW
      if (run > width) sums[width] -= samples[i - width].powerW
      const watts = sums[width] / width
      if (run >= width && watts > (best[width]?.watts ?? -1))
        best[width] = { watts, endSeconds: seconds }
    }
  }
  return best
}

/** The watts of `bestEfforts` alone. */
export function bestPowers(activity: Activity): Record<PowerDuration, number | null> {
  const best = bestEfforts(activity)
  return {
    5: best[5]?.watts ?? null,
    60: best[60]?.watts ?? null,
    300: best[300]?.watts ?? null,
    1200: best[1200]?.watts ?? null,
  }
}
