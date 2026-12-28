import { laneRows, type Rows } from './dataLanes'
import type { Size } from './lanes'

/** In a short window keep enough room for the enlarged measurement and scroll the
 * sheet, never compress a curve into the value above it. */
export function reportSize(size: Size): Size {
  const { width, height } = size
  const narrow = size.narrow || width < 960
  const u = narrow ? Math.max(0.6, Math.min(1.5, width / 540, height / 1030)) : size.u
  return { width, u, narrow, height: Math.max(height, Math.ceil((narrow ? 1030 : 900) * u)) }
}

export type ReportLayout = {
  rows: Rows
  /** Line above the lanes with the other measurements. Starts below the credit of the map. */
  legendTop: number
  /** Boxes of the values at the left end. The text stands on the lower edge of its box. */
  values: { top: number; height: number }[]
  /** The facts of a section share one line, because several would reach the large value. */
  flat: boolean
}

/** Everything in the ride report that has to keep clear of the lanes on the canvas. */
export function reportLayout(size: Size, big: number): ReportLayout {
  const { u, height, narrow } = size
  const rows = laneRows(size, big, (narrow ? 520 : big ? 514 : 470) * u, height - 58 * u)
  const values = rows.bases.map((base, lane) => {
    const h = rows.heights[lane]
    // On phones the values stand above their lane, otherwise above the strip that runs below them.
    if (narrow) {
      const room = (lane === big ? 104 : 44) * u
      return { top: base - h - room, height: room - 3 * u }
    }
    return { top: base - h - 10 * u, height: h - (lane === big ? 12 : 1) * u }
  })
  return { rows, legendTop: rows.top - 36 * u, values, flat: narrow || big > 0 || u < 1.3 }
}
