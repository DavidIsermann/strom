import tracks from '../gleisbogen/tracks.json'
import survey from '../havelbruecken/survey.json'
import { clamp, mix } from '../world/path'
import { columns, rows, size, X, Z, type Field } from './field'

const cutting = new Set(Object.values(tracks))

export const railAxes = [
  survey.heer1,
  survey.heer2,
  survey.heerSouth,
  survey.heerNorth,
  survey.messe1,
  survey.messe2,
  survey.messeSouth,
  survey.messeNorth,
  survey.siding,
  ...cutting,
]

/** Fit the slopes to the actual rail centre lines on the open approaches.
 * The coarse 128 m fallback can otherwise span an entire trench in one plane.
 * Keep a common envelope where several tracks share a bed, independent of
 * iteration order. On the survey grid the adjustment stays under the ballast. */
export function railBed(grid: Field, axes = railAxes) {
  const { steps, heights, offsets, radii, measured } = grid
  const ceiling = new Map<number, number>()
  const foundation = new Map<number, number>()
  for (const axis of axes) {
    // At Jafféstraße the closest rail passes seven metres below the road.
    // Even the coarse terrain needs the surveyed, narrow cutting here.
    const narrow = measured || cutting.has(axis)
    const shoulder = narrow ? 2.35 : 3.6
    const reach = axis === tracks.loop ? 2.8 : axis === tracks.yard ? 5.4 : narrow ? 4.7 : 16
    for (let k = 1; k < axis.length; k++) {
      const [x, z, y] = axis[k - 1],
        [xx, zz, yy] = axis[k]
      const dx = xx - x,
        dz = zz - z
      const length2 = dx * dx + dz * dz
      if (!length2) continue
      const left = Math.min(x, xx) - reach,
        right = Math.max(x, xx) + reach
      const top = Math.min(z, zz) - reach,
        bottom = Math.max(z, zz) + reach
      const lastColumn = Math.min(columns - 1, Math.floor((right - X) / size))
      const lastRow = Math.min(rows - 1, Math.floor((bottom - Z) / size))
      for (let j = Math.max(0, Math.floor((top - Z) / size)); j <= lastRow; j++) {
        for (let i = Math.max(0, Math.floor((left - X) / size)); i <= lastColumn; i++) {
          const id = i + j * columns,
            pitch = steps[id],
            n = size / pitch
          const ox = X + i * size,
            oz = Z + j * size
          const endX = Math.min(n, Math.floor((right - ox) / pitch)),
            endZ = Math.min(n, Math.floor((bottom - oz) / pitch))
          for (let b = Math.max(0, Math.ceil((top - oz) / pitch)); b <= endZ; b++) {
            for (let a = Math.max(0, Math.ceil((left - ox) / pitch)); a <= endX; a++) {
              const u = ox + a * pitch - x,
                v = oz + b * pitch - z
              const t = clamp((u * dx + v * dz) / length2, 0, 1)
              const diffX = u - dx * t,
                diffZ = v - dz * t
              const d2 = diffX * diffX + diffZ * diffZ
              if (d2 >= reach * reach) continue
              const p = offsets[id] + b * (n + 1) + a
              const height = mix(y, yy, t)
              const d = Math.sqrt(d2)
              const outside = Math.max(0, d - shoulder)
              const cap = height - 0.09 + 0.125 * outside * outside
              const limit = Math.round(cap * 100)
              if (limit < heights[p] && limit < (ceiling.get(p) ?? Infinity)) ceiling.set(p, limit)
              if (d < 5.2) {
                const raised = Math.round(100 * (height - 0.62 - 0.34 * Math.max(0, d - 1.6) ** 2))
                if (heights[p] < raised && raised > (foundation.get(p) ?? -Infinity))
                  foundation.set(p, raised)
                if (!(a % 2) && !(b % 2)) radii[p] = Math.max(radii[p], 420)
              }
            }
          }
        }
      }
    }
  }
  for (const [p, base] of foundation) heights[p] = Math.max(heights[p], base)
  for (const [p, cap] of ceiling) heights[p] = Math.min(heights[p], cap)
}
