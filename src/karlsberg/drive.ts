// Outline of the cobbled bus drive and the forecourt in tower coordinates.
// © OpenStreetMap contributors (ODbL): ways 31435559, 72390679, 4693113 and 1539101389.
// The banks in Geoportal Berlin DGM1 fix the usable width between them.
import { mix } from '../world/path'
import { karlsberg, yaw } from './site'

export type Pair = [u: number, v: number]
export type Row = { left: Pair; right: Pair }

/** Left edge of the asphalt next to the mouth, straight to a few millimetres. */
const kerb: Pair = [1.76, 88.85]
const along: Pair = [0.9395, 0.3425]

// Rows start parallel to the Havelchaussee, 16 cm below its asphalt, and
// turn into the axis of the staircase further in.
const mouth = [-0.16, 0.18, 0.38, 0.62, 0.84, 1.1, 1.6, 2.36].map((d): Row => {
  const at = (a: number): Pair => [
    kerb[0] + along[0] * a + along[1] * d,
    kerb[1] + along[1] * a - along[0] * d,
  ]
  return { left: at(-15.5 + 1.1 * d), right: at(7.5 - 0.75 * d) }
})
const neck: Row[] = [
  [-8.2, 80.9, 6.9, 86.9],
  [-7, 79.5, 6, 85.1],
  [-6.2, 78, 5.4, 83.1],
  [-5.6, 76.3, 5, 81],
  [-5.2, 74.5, 4.7, 78.6],
  [-5, 72.5, 4.5, 76],
  [-4.8, 70.4, 4.4, 73.2],
  [-4.6, 68, 4.3, 70],
  [-4.4, 65.5, 4.3, 66.7],
  [-4.3, 62.8, 4.2, 63.3],
  [-4.2, 60, 4.2, 60],
  [-4.1, 54, 4.2, 54],
  [-4.2, 49, 4.3, 49],
  [-4.6, 46, 4.7, 46],
].map(([a, b, c, d]) => ({ left: [a, b], right: [c, d] }))

/** Interpolate the paired edge points without changing their first, dense rows. */
function subdivide(rows: Row[], pitch: number) {
  const result = [rows[0]]
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1],
      b = rows[i]
    const length = Math.max(
      Math.hypot(a.left[0] - b.left[0], a.left[1] - b.left[1]),
      Math.hypot(a.right[0] - b.right[0], a.right[1] - b.right[1]),
    )
    const n = Math.max(1, Math.ceil(length / pitch))
    const between = (p: Pair, q: Pair, t: number): Pair => [mix(p[0], q[0], t), mix(p[1], q[1], t)]
    for (let k = 1; k <= n; k++)
      result.push({ left: between(a.left, b.left, k / n), right: between(a.right, b.right, k / n) })
  }
  return result
}

export const drive = subdivide([...mouth, ...neck], 1.05)

/** Open square up to the chain. The far edge follows the foot of the bank. */
export const square = subdivide(
  [
    [-4.6, 46.1, 4.7],
    [-6.5, 44, 7.5],
    [-9.5, 43, 9.5],
    [-12.5, 42, 13],
    [-16, 40, 20],
    [-18, 38, 25],
    [-20, 35, 28],
    [-21.5, 30, 30],
    [-22, 22.72, 28],
  ].map(([a, v, b]) => ({ left: [a, v], right: [b, v] })),
  1.45,
)

export function across({ left, right }: Row, t: number): Pair {
  return [mix(left[0], right[0], t), mix(left[1], right[1], t)]
}

/** Discs for low vegetation, only where the verge can reach the drive. They
 * stay inside the outer edge so grass still leans over the kerb. */
export const vergeExclusions: { x: number; z: number; radius: number }[] = []
const c = Math.cos(yaw),
  s = Math.sin(yaw)
let last: Row | undefined
for (const row of drive) {
  if (row.left[1] < 64) break
  if (last && Math.hypot(row.left[0] - last.left[0], row.left[1] - last.left[1]) < 0.8) continue
  last = row
  const width = Math.hypot(row.right[0] - row.left[0], row.right[1] - row.left[1])
  const n = Math.ceil((width - 1.5) / 1.1)
  for (let i = 0; i <= n; i++) {
    const [u, v] = across(row, (0.75 + ((width - 1.5) * i) / n) / width)
    vergeExclusions.push({
      x: karlsberg.x + c * u + s * v,
      z: karlsberg.z - s * u + c * v,
      radius: 0.85,
    })
  }
}
