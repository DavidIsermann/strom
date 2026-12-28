import { fields as survey } from './fields.json'

/** What stood on a parcel on the day of the flight, in the order used by the ground shader. */
export const crops = ['none', 'stubble', 'grain', 'green', 'soil'] as const
export type Crop = (typeof crops)[number]
export type Parcel = { crop: Crop; angle: number; ring: number[]; box: [number, number, number, number] }

const parcels: Parcel[] = survey.map(([crop, degrees, ...ring]) => {
  const outline = ring as number[]
  const x = outline.filter((_, i) => i % 2 === 0),
    z = outline.filter((_, i) => i % 2)
  return {
    crop: crop as Crop,
    angle: ((degrees as number) * Math.PI) / 180,
    ring: outline,
    box: [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)],
  }
})

/** X of every crossing of a horizontal line with the outline, in order. */
function crossings(ring: number[], z: number) {
  const hits: number[] = []
  for (let i = 0; i < ring.length; i += 2) {
    const j = (i + 2) % ring.length
    const a = ring[i + 1],
      b = ring[j + 1]
    if (a > z !== b > z) hits.push(ring[i] + ((ring[j] - ring[i]) * (z - a)) / (b - a))
  }
  return hits.sort((a, b) => a - b)
}

export function parcelAt(x: number, z: number) {
  return parcels.find(
    ({ ring, box }) =>
      x > box[0] &&
      x < box[2] &&
      z > box[1] &&
      z < box[3] &&
      crossings(ring, z).filter((hit) => hit < x).length % 2 === 1,
  )
}

/** Two bytes per texel: direction of work over half a turn, and the crop. */
export function drawFields(x0: number, z0: number, texel: number, columns: number, rows: number) {
  const data = new Uint8Array(columns * rows * 2)
  // Simplified outlines overlap a little. The first one wins, as in parcelAt.
  for (const { crop, angle, ring, box } of [...parcels].reverse()) {
    const kind = crops.indexOf(crop) * 51
    const turn = Math.round(((angle / Math.PI) % 1) * 255)
    const last = Math.min(rows - 1, Math.floor((box[3] - z0) / texel))
    for (let j = Math.max(0, Math.floor((box[1] - z0) / texel)); j <= last; j++) {
      const hits = crossings(ring, z0 + (j + 0.5) * texel)
      for (let k = 0; k + 1 < hits.length; k += 2) {
        const from = Math.max(0, Math.ceil((hits[k] - x0) / texel - 0.5))
        const to = Math.min(columns - 1, Math.floor((hits[k + 1] - x0) / texel - 0.5))
        for (let i = from; i <= to; i++) {
          data[2 * (j * columns + i)] = turn
          data[2 * (j * columns + i) + 1] = kind
        }
      }
    }
  }
  return data
}
