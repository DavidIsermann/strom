import { clamp, mix, wrap } from '../world/path'

/** What the wheels roll on, taken from the tags of the 198 OpenStreetMap ways of the loop
 * (surface, width, sidewalk, lanes, maxspeed) and checked against the aerial image.
 *
 * - `square`: natural stone from wall to wall, no kerb. Mühlenstraße, Michaelstraße, Markt, Grube
 * - `park`: paved path through a green
 * - `street`: carriageway between kerbs. The rider keeps to the right half
 * - `lane`: three metre farm track with a grassy edge
 * - `trail`: asphalt cycle path */
export type Kind = 'square' | 'park' | 'street' | 'lane' | 'trail'
type Row = readonly [
  from: number,
  kind: Kind,
  /** Full width of the carriageway in metres, where it is mapped or visible from above. */
  width?: number,
  /** Pavements: both sides, only right, or none. */
  walks?: 2 | 1 | 0,
  /** Centre line, and edge lines as well on the rural stretch of the Querweg. */
  lines?: 1 | 2,
]

export const lanes: readonly Row[] = [
  [0, 'park'],
  [283, 'square'],
  [812, 'street', 5.4, 2],
  [924, 'park'],
  [1239, 'street', 6, 2],
  [1561, 'street', 6.4, 2],
  [2709, 'street', 6.6, 2, 1],
  [3250, 'street', 6.4, 0, 2],
  [3647, 'lane'],
  [8250, 'street', 5, 0],
  [8453, 'square'],
  [8806, 'street', 5, 0],
  [9079, 'lane'],
  [13496, 'street', 5.4, 2],
  [14497, 'street', 5, 0],
  [14669, 'lane'],
  [14959, 'trail'],
  [17469, 'street', 4.6, 0],
  [17605, 'trail'],
  [18627, 'street', 5, 0],
  [18676, 'trail'],
  [20318, 'street', 6.6, 1, 1],
  [20713, 'trail'],
  [21802, 'street', 6.6, 2, 1],
  [22407, 'street', 6.2, 2],
  [23153, 'park'],
  [23331, 'street', 5.6, 2],
  [23832, 'street', 6.6, 2, 1],
  [23863, 'street', 6, 2],
  [24112, 'park'],
]

/** The mapped line is the middle of the road. Draw the carriageway this far to the left,
 * so the rider and the oncoming bikes each have a lane of their own. */
const KEEP_RIGHT = 0.8
/** Level strip shared with the finish line, the crowd and the houses, on either side. */
export const EDGE = 4.65
const BLEND = 7

function shape([, kind, width = 6, walks = 0]: Row) {
  if (kind === 'square') return { left: EDGE, right: EDGE, walkLeft: 0, walkRight: 0 }
  if (kind === 'park') return { left: 2.35, right: 2.35, walkLeft: 0, walkRight: 0 }
  if (kind !== 'street') return { left: 2, right: 2, walkLeft: 0, walkRight: 0 }
  const left = Math.min(width / 2 + KEEP_RIGHT, 3.95)
  const right = Math.max(2.1, width - left)
  return { left, right, walkLeft: walks === 2 ? 1 : 0, walkRight: walks ? 1 : 0 }
}
export type Lane = ReturnType<typeof shape> & { kind: Kind; lines: number }

/** Cross-section at a station. Widths change over a few metres, the surface at a clean joint. */
export function laneAt(length: number) {
  const shapes = lanes.map(shape)
  return (distance: number): Lane => {
    const s = wrap(distance, length)
    let i = lanes.length - 1
    while (lanes[i][0] > s) i--
    const from = lanes[i][0]
    const to = lanes[i + 1]?.[0] ?? length
    // Meet the neighbour half way at both ends, including across the start line.
    const near = s - from < to - s ? (i + lanes.length - 1) % lanes.length : (i + 1) % lanes.length
    const t = clamp(0.5 + Math.min(s - from, to - s) / (2 * BLEND), 0, 1)
    const a = shapes[near],
      b = shapes[i]
    return {
      kind: lanes[i][1],
      lines: lanes[i][4] ?? 0,
      left: mix(a.left, b.left, t),
      right: mix(a.right, b.right, t),
      walkLeft: mix(a.walkLeft, b.walkLeft, t),
      walkRight: mix(a.walkRight, b.walkRight, t),
    }
  }
}
