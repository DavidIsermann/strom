import { clamp, mix } from '../world/path'
import { crestCm, dx, dz, medianCm, slip, x0, z0 } from './survey'
import { clearings } from './stern-survey'
import type { Vec } from '../riverlife/geometry'

export type Ground = (x: number, z: number) => number
export const spacing = 6
export const length = (medianCm.length - 1) * 18
export const lane = 3.55
export const fall = 0.018

// u runs SW along the chord. Positive v points NW, towards the rider.
// The basis stays fixed even where the bike route diverges at Hüttenweg.
export const station = (x: number, z: number) => (x - x0) * dx + (z - z0) * dz
export const lateral = (x: number, z: number) => (z - z0) * dx - (x - x0) * dz
export const point = (u: number, v: number, y: number): Vec => [
  x0 + u * dx - v * dz,
  y,
  z0 + u * dz + v * dx,
]
export function level(ground: Ground, u: number, v: number) {
  return ground(x0 + u * dx - v * dz, z0 + u * dz + v * dx)
}
function sample(values: number[], u: number) {
  const k = Math.min(values.length - 2, Math.floor(u / 18))
  return mix(values[k], values[k + 1], u / 18 - k) * 0.01
}
export function median(u: number) {
  return sample(medianCm, u)
}

export function ramp(u: number) {
  let i = 1
  while (i + 1 < slip.length && u > slip[i][0]) i++
  const a = slip[i - 1],
    b = slip[i]
  return mix(a[1], b[1], (u - a[0]) / (b[0] - a[0]))
}

// A narrow median between the six lanes in the north opens up to a
// green strip between the two-lane sections south of the junction.
export function inside(u: number) {
  return 1.84 + 1.99 * clamp((u - 1554) / 450, 0, 1)
}
export function outside(u: number) {
  return inside(u) + lane * 2 + mix(4.14, 2.77, clamp((u - 1974) / 84, 0, 1))
}

function exclusions() {
  const circles: { x: number; z: number; radius: number }[] = []
  function keep(u: number, v: number, radius: number) {
    const [x, , z] = point(u, v, 0)
    circles.push({ x, z, radius })
  }
  for (let u = 0; u <= length; u += 10) keep(u, median(u), outside(u) + 0.35)
  for (let u = 2020; u < 2545; u += 5) keep(u, ramp(u), 3.72)
  for (let v = -38; v < -9; v += 5) keep(2299.4 + (v + 17.1) * 0.38, v, 4.6)
  circles.push(...clearings)
  return circles
}
export const treeExclusions = /* @__PURE__ */ exclusions()

export type Row = { u: number; mid: number; y: number; inside: number; edge: number }
export function surface(row: Row, r: number, lift = 0): Vec {
  return point(row.u, row.mid + r, row.y - Math.abs(r) * fall + lift)
}

// A running upper envelope accommodates the coarser built-in relief.
// Spread local rises out in both directions, then soften the grade
// breaks without lowering the pavement back through a high point.
export function alignment(ground: Ground) {
  const rows: Row[] = []
  for (let u = 0; u <= length; u += spacing) {
    const mid = median(u),
      edge = outside(u)
    let top = -Infinity
    for (let i = -1; i <= 1; i++) {
      const t = clamp(u + i * 2, 0, length)
      for (let j = 0; j <= 10; j++) {
        const d = mix(inside(t) + 0.3, outside(t) - 0.24, j / 10)
        const v = median(t)
        top = Math.max(top, Math.max(level(ground, t, v + d), level(ground, t, v - d)) + d * fall)
      }
    }
    const crest = sample(crestCm, u)
    const deck =
      u <= 12 || (u >= 2244 && u <= 2328) || (u >= 3318 && u <= 3390) || (u >= 4452 && u <= 4518)
    const y = Math.max(top, deck ? crest : Math.min(crest, top + 0.76)) + 0.145
    rows.push({ u, mid, y, inside: inside(u), edge })
  }
  const maxRise = 0.039 * spacing
  for (let i = 1; i < rows.length; i++) rows[i].y = Math.max(rows[i].y, rows[i - 1].y - maxRise)
  for (let i = rows.length - 2; i >= 0; i--) rows[i].y = Math.max(rows[i].y, rows[i + 1].y - maxRise)
  const heights = rows.map((r) => r.y)
  for (let i = 1; i < rows.length - 1; i++)
    rows[i].y = (heights[i - 1] + 2 * heights[i] + heights[i + 1]) / 4
  return rows
}
