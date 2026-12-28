import { facePrint } from './atlas'
import type { Loft, Ring } from './loft'
import { bone } from './rig'
import { fabric as f } from './wardrobe'

const head = bone.head

/** The face is a continuous surface from chin through nose to forehead.
 * Move samples closer to the sagittal plane to resolve the nasal bridge
 * without wasting the same density under the hair at the back. */
export function features(loft: Loft, style: number, close: boolean) {
  const fine = style % 2 === 1
  // Height, radii and forward offset in millimetres. The fifth value is
  // the raised midline from the philtrum to the tip and bridge of the nose.
  const profile = [
    [549, 31, 44, 65, 0],
    [553, 43, 56, 65, 0],
    [561, 53, 67, 63, 0],
    [571, 60, 75, 56, 0],
    [581, 65, 81, 50, 0],
    [587, 67, 84, 48, 1],
    [592, 68, 86, 47, 1],
    [597, 69, 88, 45, 2],
    [607, 72, 91, 42, 0],
    [615, 74, 93, 40, 4],
    [619, 75, 94, 39, 12],
    [624, 76, 95, 38, 19],
    [630, 77, 96, 37, 20],
    [637, 78, 97, 36, 16],
    [646, 79, 97, 35, 13],
    [654, 79, 96, 34, 11],
    [662, 79, 97, 33, 9],
    [671, 80, 100, 33, 4],
    [679, 81, 102, 32, 1],
    [696, 80, 102, 30, 0],
    [718, 74, 96, 28, 0],
    [746, 58, 74, 28, 0],
  ]
  const rows = close
    ? profile
    : [profile[1], profile[6], profile[12], profile[15], profile[18], profile[21]]
  const face: Ring[] = rows.map(([y, w, d, z]) => [y / 1000, w / 1000, d / 1000, z / 1000])
  const nose = [1, 0.88, 1.08, 0.92][style]
  const arc = [0, 0.07, 0.146, 0.234, 0.36, 0.51, 0.705, 0.91, 1]
  loft(
    head,
    f.skin,
    close ? 32 : 12,
    face,
    'base',
    head,
    (v, c, s, r) => {
      const [y, w, d, z, projection] = rows[r]
      const jaw = Math.max(0, Math.min(1, (624 - y) / 61))
      if (close && c > 0) {
        // More samples at the nostrils, lips and inner eye corners.
        s = Math.sign(s) * arc[Math.round((Math.asin(Math.abs(s)) * 16) / Math.PI)]
        c = Math.sqrt(1 - s * s)
        v.x = (w * s) / 1000
        v.d = (z + d * c) / 1000
      }
      const a = Math.abs(s)
      v.x *= 1 + [-0.015, -0.072, 0.045, -0.032][style] * jaw - (fine ? 0.035 : 0)
      if (y <= 571 || y < 572 + 47 * a ** 3) v.pigment = f.jaw
      v.y += Math.max(0, 0.62 - v.y) * (0.49 * Math.max(0, -c) + 0.16 * a * a)
      v.light *= 1 - 0.42 * Math.max(0, (560 - y) / 12)
      if (c <= 0) return
      const x = Math.abs(v.x) * 1000
      const expression = [1.7, -0.75, 0.65, -1.3][style]
      v.y += 0.001 * expression * Math.exp(-(((y - 670) / 11) ** 2)) * s
      v.d -= 0.003 * Math.exp(-(((y - 578) / 12) ** 2 + (x / 21) ** 2))
      const cheek = Math.exp(-(((x - 42) / 23) ** 2 + ((y - 635) / 19) ** 2))
      const socket = Math.exp(-(((x - 32) / 16) ** 2 + ((y - 655) / 11) ** 2))
      v.d += 0.044 * c * (1 - c) + (0.0045 * cheek - 0.003 * socket)
      if (y < 610) {
        const corners = Math.min(1, x / 23) ** 2
        v.y += (style === 2 ? 0.001 : 0.0035) * corners * Math.exp(-(((y - 592) / 12) ** 2))
        v.d += 0.001 * projection * Math.exp(-((x / 18) ** 2))
      } else {
        const bridge = Math.exp(-((x / (y < 635 ? 10 : 9)) ** 2))
        const wing = Math.exp(-(((x - 12) / 5.5) ** 2 + ((y - 623) / 5.7) ** 2))
        v.d += nose * (0.001 * projection * bridge + 0.0065 * wing)
      }
    },
    undefined,
    facePrint,
  )
  if (!close) return

  for (const side of [-1, 1]) {
    const x = side * (fine ? 0.077 : 0.08)
    loft(
      head,
      f.skin,
      8,
      [
        [0.603, 0.006, 0.008, 0.023, x, 0.72],
        [0.614, 0.011, 0.013, 0.019, x],
        [0.638, 0.014, 0.018, 0.013, x],
        [0.658, 0.012, 0.016, 0.011, x],
        [0.665, 0.006, 0.009, 0.011, x],
      ],
      'both',
      head,
      (v, c, s, r) => {
        if (r === 2 && side * s > 0.5) {
          v.x -= side * 0.006
          v.light *= 0.57
        }
      },
    )
    if (fine)
      loft(head, f.brass, 6, [
        [0.602, 0.002, 0.003, 0.027, x + side * 0.009],
        [0.608, 0.005, 0.005, 0.027, x + side * 0.009],
        [0.612, 0.003, 0.003, 0.027, x + side * 0.009],
      ])
  }
}
