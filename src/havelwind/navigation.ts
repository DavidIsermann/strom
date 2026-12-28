import { clamp, wrap } from '../world/path'
import type { lanes } from './layout'

export type Ground = (x: number, z: number) => number
export type Lane = (typeof lanes)[number]
export type Kind = Lane[0]
export const wakeRange = 590
export const range = { salon: 770, sail: 485, ferry: 435, skiff: 272 }

/** The ferry keeps its orientation when backing off either landing. The other
 * boats turn on semicircles tangent to both legs, at constant water speed. */
export function passage([kind, x, z, endX, endZ, radius, speed, offset]: Lane) {
  const length = Math.hypot(endX - x, endZ - z)
  const dx = (endX - x) / length
  const dz = (endZ - z) / length
  const leg = length + Math.PI * radius
  const dwell = 32
  const duration = radius ? leg / speed : dwell + length / speed + 12

  function position(distance: number) {
    if (!radius) return { x: x + dx * distance, z: z + dz * distance, dx, dz }
    const sign = distance < leg ? 1 : -1
    const s = sign === 1 ? distance : distance - leg
    const angle = Math.max(0, s - length) / radius
    const sin = Math.sin(angle),
      cos = Math.cos(angle)
    const forward = Math.min(s, length) + radius * sin
    const side = sign * radius * cos
    return {
      x: (sign === 1 ? x : endX) + sign * dx * forward - dz * side,
      z: (sign === 1 ? z : endZ) + sign * dz * forward + dx * side,
      dx: sign * (dx * cos + dz * sin),
      dz: sign * (dz * cos - dx * sin),
    }
  }

  function at(seconds: number) {
    const t = wrap(seconds, 2 * duration)
    if (radius) return position(wrap(t * speed + offset, leg * 2))
    // Symmetric acceleration/deceleration over 12 s, then rest at the quay.
    const u = clamp((t < duration ? t : t - duration) - dwell, 0, duration - dwell)
    const remaining = duration - dwell - u
    const s =
      u < 12
        ? (speed * u * u) / 24
        : remaining < 12
          ? length - (speed * remaining * remaining) / 24
          : speed * (u - 6)
    return position(t < duration ? s : length - s)
  }

  /** The generator tests the entire swept hull and wake against both water
   * masks. Recheck the lane once in case a different terrain is loaded. */
  function navigable(ground: Ground) {
    const halfWidth = kind === 'salon' ? 6 : kind === 'ferry' ? 2 : 3
    const total = radius ? 2 * leg : length
    for (let i = 0, n = Math.ceil(total / 2); i <= n; i++) {
      const p = position((total * i) / n)
      for (let w = -halfWidth; w <= halfWidth; w += halfWidth) {
        if (!(ground(p.x - w * p.dz, p.z + w * p.dx) <= 0)) return false
      }
    }
    return true
  }
  return { kind, at, navigable, period: 2 * duration }
}
