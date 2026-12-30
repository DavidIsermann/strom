import { clamp, mix } from '../../world/path'
import { profiles, openings, crossings } from './sites.json'

const TRANSITION = 6
export const FLARE = 2
const PAVEMENT = 4.65

/** Directed widths. The path is offset 70 cm to the right of the mapped
 * centre. Keep the four metre training strip even on one-lane roads. */
function shape([, width, walks]: number[], side: number) {
  const half = width / 20
  const shift = Math.min(0.7, half - 2)
  const lane = Math.min(4, half - side * shift)
  const walk = walks === 4 || (walks & (side < 0 ? 1 : 2)) !== 0
  return { lane, drop: walk ? 0 : -0.065, rim: walk ? PAVEMENT : lane + 0.45, kerb: walk && walks !== 4 }
}

const lanes = [-1, 1].map((side) => profiles.map((row) => shape(row, side)))
const mouths = [-1, 1].map((side) => openings.filter(([dir]) => dir === side))

export function crossSection(s: number) {
  let i = 0
  while (i + 1 < profiles.length && profiles[i + 1][0] <= s) i++
  const before = s - profiles[i][0]
  const after = (profiles[i + 1]?.[0] ?? Infinity) - s
  const j = before < after ? Math.max(0, i - 1) : i + 1
  const t = clamp(0.5 - Math.min(before, after) / (2 * TRANSITION), 0, 0.5)
  const crossing = crossings.some(([a, b]) => a <= s && s <= b)
  const side = (index: number) => {
    const a = lanes[index][i],
      b = lanes[index][j]
    const lane = mix(a.lane, b.lane, t)
    let flare = 0
    for (const [a, b] of crossings) flare = Math.max(flare, 1 - Math.max(a - s, s - b, 0) / FLARE)
    for (const [, start, end] of mouths[index]) {
      if (s < start - FLARE) break
      if (s < end + FLARE) flare = Math.max(flare, 1 - Math.max(start - s, s - end, 0) / FLARE)
    }
    const rim = mix(mix(a.rim, b.rim, t), PAVEMENT, flare)
    return {
      lane: mix(lane, rim, flare),
      rim,
      drop: mix(a.drop, b.drop, t) * (1 - flare),
      kerb: a.kerb,
      paved: profiles[i][2] === 4,
      flare,
    }
  }
  const left = side(0),
    right = side(1)
  return { left, right, crossing, marked: !!profiles[i][3] && !left.flare && !right.flare }
}
