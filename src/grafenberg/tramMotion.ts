import { clamp, Path, wrap } from '../world/path'
import { rails } from './streets.json'

// Grafenberger Allee, citybound. Match streetLife's chords in plan, so
// neither the timetable nor the sound needs the terrain or a renderer.
export function citybound() {
  const line = rails.find((r) => r[0] === 39003 && r[1] === -12172)!
  const points = []
  for (let i = 0; i < line.length; i += 2) points.push({ x: line[i] / 10, y: 0, z: line[i + 1] / 10 })
  return new Path(points, false).sections(1.8, 1)
}

// Staged departure beyond the Staufenplatz shelters. The nose stops before
// the cycle crossing at rail metre 355. Bogie centres are estimates in metres.
export const bogies = [-11.8, -1.65, 1.65, 11.8]
export const cruise = 9
const start = 18,
  stop = 317,
  ramp = 9
const approach = 3400,
  nominalRiderSpeed = 9
const duration = (stop - start) / cruise + ramp

// Symmetric acceleration and braking at 1 m/s². Keep the parked vehicle
// in place at both ends even if the rider stops to watch.
function motion(seconds: number) {
  const t = clamp(seconds, 0, duration)
  const speed = cruise * Math.min(1, t / ramp, (duration - t) / ramp)
  const station =
    t < ramp
      ? start + (speed * t) / 2
      : t > duration - ramp
        ? stop - (speed * (duration - t)) / 2
        : start + cruise * (t - ramp / 2)
  return { station, speed }
}

/** One clock per scene or ride. Interpolate the trigger between updates
 * of different cadence. After a seek only the picture uses an estimate. */
export function tramClock(length: number) {
  let departure: number | undefined
  let previous = 0,
    lastTime = -Infinity,
    observed = false
  return (distance: number, seconds: number) => {
    const s = wrap(distance, length)
    const dt = seconds - lastTime
    const advance = distance - previous
    if (s < approach || dt < 0 || advance < 0 || advance > s + 1e-6) {
      departure = undefined
      observed = false
    }
    if (departure === undefined && s >= approach) {
      const crossed = advance > s - approach && dt >= 0 && dt < 2 && advance <= 40 * dt
      observed = s === approach || crossed
      departure = seconds - (s - approach) * (crossed ? dt / advance : 1 / nominalRiderSpeed)
    }
    previous = distance
    lastTime = seconds
    return { ...motion(departure === undefined ? 0 : seconds - departure), observed }
  }
}
