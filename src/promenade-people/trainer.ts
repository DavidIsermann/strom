import type { Loft } from './loft'
import { soleBack, soleFront } from './rig'
import { fabric as f } from './wardrobe'

/** Broader toe box, narrow heel counter and a scooped ankle opening.
 * Keep the two sole pivots exact, including on the toe-off frame. */
export function trainer(loft: Loft, foot: number, x: number) {
  const center = (soleFront - soleBack) / 2
  const length = (soleFront + soleBack) / 2
  const side = Math.sign(x)
  loft(
    foot,
    f.sole,
    16,
    [
      [-0.95, 0.049, length, center, x, 0.59],
      [-0.944, 0.054, length, center, x, 0.92],
      [-0.941, 0.056, length, center, x, 0.91],
      [-0.925, 0.057, length + 0.004, center, x],
      [-0.922, 0.055, length + 0.003, center, x, 0.78],
      [-0.918, 0.054, length + 0.002, center, x],
      [-0.9, 0.053, 0.115, 0.053, x],
      [-0.891, 0.05, 0.109, 0.05, x],
      [-0.882, 0.049, 0.083, 0.023, x],
      [-0.853, 0.047, 0.064, 0.004, x],
      [-0.836, 0.045, 0.055, -0.002, x],
      [-0.841, 0.031, 0.042, -0.004, x, 0.39],
    ],
    'both',
    foot,
    (v, c, s, r) => {
      const toe = Math.max(0, c)
      const heel = Math.max(0, -c)
      const height = r < 8 ? 1 : 0.4
      v.x += (v.x - x) * height * (0.78 * toe * toe + 0.37 * heel * heel - 0.076 * heel)
      v.x -= side * 0.008 * toe * toe
      v.y += r === 0 ? 0.003 * s * s : 0.004 * toe ** 3
      if (r > 2 && r < 8) v.y += 0.007 * heel - 0.007 * toe
      if (r > 7) v.y -= 0.015 * s * s
      if (r < 2) v.pigment = f.rubber
      else if (r >= 5) v.pigment = r === 10 || heel > 0.85 || r === 5 ? f.panel : f.shoe
    },
  )
  // Tongue and eye stays flank the lace crossings.
  loft(foot, f.shoe, 8, [
    [-0.89, 0.036, 0.021, 0.105, x, 0.64],
    [-0.867, 0.035, 0.019, 0.078, x, 0.68],
    [-0.833, 0.031, 0.016, 0.054, x, 0.84],
    [-0.827, 0.027, 0.011, 0.05, x],
  ])
  for (let i = 0; i < 4; i++) {
    const d = 0.115 - i * 0.012
    const y = -0.885 + i * 0.011
    loft(
      foot,
      f.sole,
      6,
      [
        [y, 0.034, 0.005, d, x, 0.76],
        [y + 0.005, 0.033, 0.005, d, x],
      ],
      'both',
      foot,
      (v, c, s) => {
        v.d += 0.008 * c - 0.013 * s * s
        v.y += 0.004 * s * (i % 2 ? 1 : -1)
      },
    )
  }
  for (const direction of [-1, 1]) {
    const edge = x + direction * 0.05
    loft(
      foot,
      f.panel,
      6,
      [
        [-0.915, 0.005, 0.029, 0.062, edge],
        [-0.903, 0.006, 0.032, 0.046, edge],
        [-0.884, 0.004, 0.015, 0.009, edge - direction * 0.003],
      ],
      'none',
    )
  }
}
