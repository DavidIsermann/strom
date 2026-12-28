import type { RoadSection } from '../havel-course'
import { clamp, mix } from '../world/path'

type Span = Pick<RoadSection, 'from' | 'to'>

/** Smooth in path metres so a change of width stays continuous as the grade changes. */
function band(s: number, from: number, to: number, edge: number) {
  const x = clamp(0.5 + Math.min(s - from, to - s) / (edge * 2), 0, 1)
  return x * x * (3 - 2 * x)
}

export function roadWidth(sections: readonly RoadSection[], spans: readonly Span[]) {
  const forest = sections.find((s) => s.kind === 'krone')!
  const road = sections.find((s) => s.kind === 'chaussee')!
  return (s: number) => {
    const krone = band(s, forest.from, forest.to, 25)
    const avenue = band(s, road.from, road.to, 25)
    const town = 1 - krone - avenue
    // Fahrspur is the front-wheel trace. The asphalt centre runs to its left.
    const half = 2.25 + 0.15 * krone + 1.5 * avenue
    const centre = -0.75 - 1.3 * avenue
    let bridge = 0
    for (const { from, to } of spans) bridge = Math.max(bridge, band(s, from - 2.5, to + 2.5, 2.5))
    const divider = Math.max(
      band(s, 6900, 8300, 14),
      band(s, 8840, 9530, 12),
      band(s, 10170, 11480, 12),
      band(s, 11950, 12950, 20),
      band(s, 13510, 14380, 15),
      band(s, 14900, 15410, 14),
    )
    return {
      half,
      centre,
      town,
      avenue,
      krone,
      divider,
      bridge,
      left: centre - half,
      right: centre + half,
      shoulder: mix(0.83, 0.002, bridge),
    }
  }
}
export type Width = ReturnType<ReturnType<typeof roadWidth>>
