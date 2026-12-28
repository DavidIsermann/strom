import type { RideFrame } from '../ride'

// Find the FIRST arrival, including on a plateau of equal metre readings.
// Work, unlike the last instantaneous reading, includes the entire interval.
export function crossing(samples: readonly RideFrame[], at: number) {
  if (at <= 0) return { seconds: 0, workKj: 0 }
  let lo = 0
  let hi = samples.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (samples[mid].distanceM < at) lo = mid + 1
    else hi = mid
  }
  const end = samples[lo]
  if (!end) return
  const previous = samples[lo - 1]
  const metres = previous?.distanceM ?? 0
  const time = previous?.seconds ?? 0
  const work = previous?.workKj ?? 0
  const part = (at - metres) / (end.distanceM - metres)
  return {
    seconds: time + part * (end.seconds - time),
    workKj: work + part * (end.workKj - work),
  }
}

export interface Split {
  fromM: number
  distanceM: number
  startSeconds: number
  duration: number
  watts: number
  speedKmh: number
  complete: boolean
}

/** Sections are relative to the chosen start, as in the live lap counter.
 * A finish is the first arrival at its distance, even if the rider stops
 * exactly there. Speed and work use active time, including coasting. */
export function distanceSplits(samples: readonly RideFrame[], stepM: number): Split[] {
  const last = samples.at(-1)
  if (
    !last ||
    !Number.isFinite(stepM) ||
    stepM <= 0 ||
    !Number.isFinite(last.distanceM) ||
    last.distanceM <= 0
  )
    return []
  const result: Split[] = []
  let previous = { seconds: 0, workKj: 0 }
  const total = last.distanceM
  // The supported intervals all exceed the distance possible in a second.
  // Limit malformed input before iterating, including subnormal step sizes.
  const count = Math.ceil(total / stepM)
  if (count > samples.length + 1) return []
  for (let i = 0; i < count; i++) {
    const fromM = i * stepM
    const toM = (i + 1) * stepM
    const complete = toM <= total + 1e-6
    const target = Math.min(total, toM)
    const end = complete ? crossing(samples, target) : last
    if (!end || end.seconds <= previous.seconds || target - fromM < 1e-6) break
    const duration = end.seconds - previous.seconds
    result.push({
      fromM,
      distanceM: target - fromM,
      startSeconds: previous.seconds,
      duration,
      watts: Math.max(0, (1000 * (end.workKj - previous.workKj)) / duration),
      speedKmh: (3.6 * (target - fromM)) / duration,
      complete,
    })
    previous = end
  }
  return result
}

/** Only emphasize a unique, whole-second difference between full splits. */
export function bestSplit(parts: readonly Split[]) {
  let index = -1
  let best = Infinity
  let complete = 0
  for (let i = 0; i < parts.length; i++) {
    if (!parts[i].complete) continue
    complete++
    const time = Math.round(parts[i].duration)
    if (time < best) {
      best = time
      index = i
    } else if (time === best) index = -1
  }
  return complete >= 2 ? index : -1
}
