import type { Vector3 } from 'three'
import { mix } from '../world/path'
import { line, pos, shift, type Batch } from './model'
import survey from './survey.json'

// Shared frame of the Stößenseebrücke. s runs east along the deck, d to the
// south, h is measured from the graded carriageway and y from the lake.
const [[westX, westZ], [eastX, eastZ]] = survey.heerstrasse
const length = Math.hypot(eastX - westX, eastZ - westZ)
export const axis = line(
  (westX + eastX) / 2,
  20.48,
  (westZ + eastZ) / 2,
  (eastX - westX) / length,
  (eastZ - westZ) / length,
)
// East positive. The 100 m between the bearings is a little shorter than the mapped deck.
export const at = (s: number) => shift(axis, s, 0, s / 200)
export const level = (s: number, d: number, y: number) => pos(shift(axis, s), d, y - axis.y)
export const pitch = 50 / 12
export const ribs = [-8.775, -2.925, 2.925, 8.775]
export const teal = 0x387973,
  edge = 0x56948b,
  dark = 0x295a59,
  web = 0x427e76
export const upper = -1.05
export const chord = (s: number) => -4.7 + 1.18 * (Math.max(0, Math.abs(s) - 25) / 25) ** 2

// Mean line of the two arch flanges, scaled from the 1:125 elevation on sheet
// 29/30 at nodes 8 to 14. The legs leave the shoe at about sixty degrees.
const curve = [
  [0.45, -16.1],
  [0.95, -15.2],
  [2.1, -13.5],
  [pitch, -11.23],
  [2 * pitch, -8.5],
  [3 * pitch, -6.71],
  [4 * pitch, -5.7],
  [5 * pitch, -5.13],
  [6 * pitch, -4.8],
  [7 * pitch, chord(7 * pitch)],
]
const slopes = curve.map((_, i) => {
  const a = curve[Math.max(0, i - 1)],
    b = curve[Math.min(curve.length - 1, i + 1)]
  return (b[1] - a[1]) / (b[0] - a[0])
})
export function bow(s: number) {
  const x = Math.min(curve[curve.length - 1][0], Math.max(curve[0][0], Math.abs(s)))
  let i = 1
  while (i < curve.length - 1 && curve[i][0] < x) i++
  const [x0, y0] = curve[i - 1],
    [x1, y1] = curve[i]
  const w = x1 - x0,
    t = (x - x0) / w
  return mix(y0, y1, t * t * (3 - 2 * t)) + w * t * (1 - t) * ((1 - t) * slopes[i - 1] - t * slopes[i])
}

export type Point = [s: number, h: number]

/** Extrude a convex outline in the plane of a girder. */
export function plate(g: Batch, d: number, width: number, outline: Point[], paint: number) {
  let area = 0
  outline.forEach(([s, h], i) => {
    const [t, k] = outline[(i + 1) % outline.length]
    area += s * k - t * h
  })
  const ring = area > 0 ? outline : outline.slice().reverse()
  const side = (q: number) => ring.map(([s, h]) => pos(at(s), d + q, h))
  g.sweep(side(-width / 2), side(width / 2), paint)
}

/** The hollow-edged gusset between two members that meet at a node. */
export function fillet(
  g: Batch,
  d: number,
  width: number,
  [s, h]: Point,
  a: Point,
  b: Point,
  paint: number,
) {
  // Counter-clockwise in (s, h), as seen from the south.
  const [u, v] = a[0] * b[1] - a[1] * b[0] > 0 ? [a, b] : [b, a]
  const curve = Array.from({ length: 5 }, (_, i): Point => {
    const t = i / 4,
      p = (1 - t) ** 2 + 0.66 * t * (1 - t),
      q = t * t + 0.66 * t * (1 - t)
    return [s + p * u[0] + q * v[0], h + p * u[1] + q * v[1]]
  })
  const p = (q: Point, side: number) => pos(at(q[0]), d + (side * width) / 2, q[1])
  const node: Point = [s, h]
  for (const i of [0, 2]) {
    g.quad(p(node, 1), p(curve[i], 1), p(curve[i + 1], 1), p(curve[i + 2], 1), paint)
    g.quad(p(node, -1), p(curve[i + 2], -1), p(curve[i + 1], -1), p(curve[i], -1), paint)
  }
  for (let i = 0; i < 4; i++)
    g.quad(p(curve[i], 1), p(curve[i], -1), p(curve[i + 1], -1), p(curve[i + 1], 1), paint)
}

/** Orient a four-sided face towards the supplied outside direction. */
export function face(g: Batch, q: Vector3[], outside: Vector3, paint: number) {
  const [a, b, c, d] = q
  const flip = b.clone().sub(a).cross(c.clone().sub(a)).dot(outside) < 0
  if (flip) g.quad(a, d, c, b, paint)
  else g.quad(a, b, c, d, paint)
}
