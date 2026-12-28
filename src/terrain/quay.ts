// [route z, perpendicular offset from centreline, upper landing height] in m.
// The edit points follow the change in levels in the DGM cross-sections.
const levels = [
  [0, 7.6, 8.90], [100, 7.8, 8.80], [200, 8.3, 8.45],
  [255, 9.6, 8.25], [290, 10.2, 8.12], [334, 8.7, 8.24],
  [400, 9.8, 8.12], [500, 11.6, 8.06], [600, 11.9, 8.10],
  [700, 12.9, 8.06], [800, 12.2, 8.13], [900, 13.7, 8.05],
  [970, 15.3, 7.85], [1020, 17.1, 7.55],
]

/** Inner face at route point + offset * (unit dz, -unit dx), for z=0..1020. */
export function quayProfile(z: number) {
  let i = 1
  while (i < levels.length - 1 && levels[i][0] < z) i++
  const a = levels[i - 1], b = levels[i]
  const t = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0])))
  return { offset: a[1] + t * (b[1] - a[1]), top: a[2] + t * (b[2] - a[2]) }
}
