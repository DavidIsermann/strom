import type { Circuit } from '../course'

/** Cells of the survey: `span` metres along each edge of the course and `across` metres sideways. */
export const reach = 8,
  span = 0.5,
  across = 0.1
export const columns = Math.round((2 * reach) / across)
/** Heights above the riding line. A level surface below `floor` can carry a person. */
export const grid = { low: -1.6, high: 4.1, floor: 0.6, slice: 0.19 } as const
export const slice = (height: number) => Math.floor((height - grid.low) / grid.slice)

/** Tells whether the tables still belong to the course. */
export const track = ({ points }: Circuit) =>
  points.reduce(
    (sum, p) => [p.x, p.y, p.z].reduce((n, v) => (31 * n + Math.round(100 * v)) >>> 0, sum),
    points.length,
  )

/** First row of cells for every edge of the course, and the number of all rows at the end. */
export function starts({ points }: Circuit) {
  const first = new Uint32Array(points.length + 1)
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]
    first[i + 1] = first[i] + Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / span))
  })
  return first
}
