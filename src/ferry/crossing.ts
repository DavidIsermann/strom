import { CubicBezierCurve3, Vector3 } from 'three'
import { eastBank, westBank } from '../long-course'
import { ferryCycle, ferryDwell as dwell } from '../riverlife/navigation'
import { clamp, mix, wrap, type XYZ } from '../world/path'

export type Options = {
  route: XYZ[]
  eastBank?: XYZ[]
  westBank?: XYZ[]
  bridges?: { name: string; points: XYZ[]; pylons: XYZ[] }[]
  spans?: { name: string; from: number; to: number }[]
}
export type Ground = (x: number, z: number) => number

export const deck = 1.14,
  hinge = 16.5,
  apron = 5.5,
  sill = 0.55
export const lowered = Math.asin((sill - deck) / apron)
export const reach = hinge + apron * Math.cos(lowered)
export const half = ferryCycle / 2
const smooth = (n: number) => {
  const x = clamp(n, 0, 1)
  return x * x * (3 - 2 * x)
}

// The positive local Z axis of both slipways points inland. The eastern
// contact is 6.2 m up the existing stone slip in kaiserswerth/river.ts.
function landing(east: boolean, bank: XYZ[]) {
  const z = east ? -7455 : -7614
  let shore = east ? -2891.4 : -3166.2
  for (let i = 1; i < bank.length; i++) {
    const a = bank[i - 1],
      b = bank[i]
    if (a.z <= z && b.z > z && Math.abs(a.x - shore) < 65) {
      shore = mix(a.x, b.x, (z - a.z) / (b.z - a.z))
      break
    }
  }
  const front = east ? shore - 4.4 : shore + 11.4
  const yaw = east ? Math.atan2(-2882 - front, 35) : Math.atan2(-3235.8 - front, -34.6)
  const dx = Math.sin(yaw),
    dz = Math.cos(yaw)
  const x = east ? front + 6.2 * dx : front
  const start = east ? -7462 + 6.2 * dz : -7616
  return { east, x, z: start, yaw, dx, dz }
}

export type Landing = ReturnType<typeof landing>

export function terminals(options: Pick<Options, 'eastBank' | 'westBank'>) {
  return [
    landing(false, options.westBank ?? westBank),
    landing(true, options.eastBank ?? eastBank),
  ] as const
}

/** Integral of a trapezoidal speed profile with a finite acceleration ramp. */
export function travel(seconds: number, duration: number, ramp: number) {
  const t = clamp(seconds, 0, duration)
  const a = Math.min(ramp, t, duration - t)
  const s = (a * a) / (2 * ramp)
  return (t < ramp ? s : t > duration - ramp ? duration - ramp - s : t - ramp * 0.5) / (duration - ramp)
}

/** A free-running double-ended ferry. Bow orientation is independent of
 * direction of travel. Ease the upstream crab angle out before the piles. */
export function crossing([west, east]: ReturnType<typeof terminals>) {
  const at = (p: Landing, s: number) => new Vector3(p.x - s * p.dx, 0, p.z - s * p.dz)
  const curve = new CubicBezierCurve3(
    at(west, reach),
    at(west, reach + 85),
    at(east, reach + 68),
    at(east, reach),
  )
  const point = new Vector3(),
    tangent = new Vector3()
  const duration = half - dwell
  return (seconds: number) => {
    const phase = wrap(seconds, ferryCycle),
      eastbound = phase < half,
      t = phase % half
    const elapsed = t - dwell
    const run = travel(elapsed, duration, 19)
    const power = clamp(Math.min(elapsed, duration - elapsed) / 19, 0, 1)
    const u = eastbound ? run : 1 - run
    curve.getPointAt(u, point)
    curve.getTangentAt(u, tangent)
    const side = eastbound ? 1 : -1
    const clear = smooth((Math.min(elapsed, duration - elapsed) - 9) / 16)
    const yaw = Math.atan2(tangent.x, tangent.z) - side * 0.18 * clear
    const motion = power * Math.PI
    return {
      t,
      phase,
      side,
      power,
      yaw,
      x: point.x,
      z: point.z,
      heave: 0.041 * Math.sin((phase * Math.PI * 2 * 51) / ferryCycle) * power,
      roll: 0.007 * Math.sin((phase * Math.PI * 2 * 43) / ferryCycle) * power,
      pitch: -0.003 * side * Math.sin(motion),
      open: smooth(Math.min(t - 1, dwell - t - 1) / 4),
      gate: smooth(Math.min(t - 5, dwell - t - 5) / 2),
    }
  }
}
