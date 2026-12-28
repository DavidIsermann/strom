import type { Rows } from './dataLanes'
import { measure, type Size } from './lanes'

/** Below this width the values stand above their lanes, because beside them no room is left. */
const wideFrom = 960
/** The height of the design in its own pixels. A shorter window scrolls instead of squeezing it. */
const designHeight = 900
/** Scale kept in low windows. The numbers are read from the bike, so they must not shrink further. */
const lowScale = 0.7

/** Size of the page itself. It is higher than the window where the window is too low. */
export function liveSize(size: Size): Size {
  const { width, height } = size
  const narrow = size.narrow || width < wideFrom
  const u = narrow
    ? Math.max(0.6, Math.min(1.5, width / 540, Math.max(lowScale, height / designHeight)))
    : size.u
  // The scale often comes from the height. Rounding must not turn that into one pixel to scroll.
  return { width, u, narrow, height: Math.max(height, Math.ceil(designHeight * u - 0.01)) }
}
export const liveMeasure = (width: number, height: number) => liveSize(measure(width, height))

/** Power and pulse share most of the room. Without any pulse its lane stays a thin line. */
export function liveRows({ width, height, u, narrow }: Size, pulse: boolean): Rows {
  const top = (narrow ? 384 : 392) * u,
    base = height - 58 * u
  const head = (narrow ? 58 : 0) * u,
    gap = (narrow ? 8 : 30) * u
  const free = base - top - 3 * head - 2 * gap
  const heights = (pulse ? [0.41, 0.34, 0.25] : [0.55, 0.15, 0.3]).map((share) => share * free)
  let y = top - gap
  const bases = heights.map((h) => (y += gap + head + h))
  return {
    heights,
    bases,
    from: (narrow ? 28 : 430) * u,
    to: width - (narrow ? 64 : 130) * u,
    top,
    base,
  }
}

/** Box of the value of each lane. Beside the lanes the text stands on its lower edge, in narrow
 * windows it starts at the upper edge and ends above the lane. */
export const liveValues = ({ u, narrow }: Size, { heights, bases }: Rows) =>
  heights.map((h, lane) => ({
    top: bases[lane] - h - (narrow ? 58 : 20) * u,
    height: narrow ? 52 * u : h + 6 * u,
  }))

/** Upper edge of the choice between the whole ride and its last minutes. */
export const choiceTop = ({ u }: Size, rows: Rows) => rows.top - 42 * u
