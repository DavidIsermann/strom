import { type Frame, tau } from '../am-strom/mesh'
import { iron, zinc } from '../am-strom/street'
import { ivory, type Site } from './site'

/** Individual parked Dutch bike on a kickstand, leaning towards the low side. */
export function roadster(b: Site, f: Frame, color: number) {
  const rubber = 0x202426,
    leather = 0x8a4c30
  const p = (x: number, y: number, z = 0) => f.p(x, y, z + 0.092 * y)
  const crank = p(-0.077, 0.292)
  const seat = p(-0.219, 0.79)
  const stem = p(0.37, 0.809)
  b.level = 1
  for (const x of [-0.54, 0.54]) {
    const rim = (j: number, r: number, z = 0) =>
      p(x + r * Math.cos((j * tau) / 24), 0.354 + r * Math.sin((j * tau) / 24), z)
    for (let i = 0; i < 24; i++) {
      for (const s of [-1, 1]) {
        b.quad(
          rim(i, 0.354),
          rim(i + 1, 0.354),
          rim(i + 1, 0.321, 0.023 * s),
          rim(i, 0.321, 0.023 * s),
          rubber,
        )
        b.quad(
          rim(i, 0.321, 0.023 * s),
          rim(i + 1, 0.321, 0.023 * s),
          rim(i + 1, 0.307),
          rim(i, 0.307),
          zinc,
        )
      }
      if (i < 11)
        b.quad(
          rim(i, 0.377, -0.037),
          rim(i + 1, 0.377, -0.037),
          rim(i + 1, 0.377, 0.037),
          rim(i, 0.377, 0.037),
          color,
        )
      b.level = 2
      if (i % 2 === 0)
        b.quad(p(x, 0.349, 0.024), p(x, 0.359, 0.024), rim(i + 0.53, 0.31), rim(i + 0.46, 0.31), zinc)
      b.level = 1
    }
    b.rod(p(x, 0.354, -0.063), p(x, 0.354, 0.063), 0.033, zinc)
  }
  b.rod(seat, crank, 0.031, color, 6)
  b.rod(stem, p(0.24, 0.482), 0.038, color, 6)
  b.rod(p(0.24, 0.482), p(-0.118, 0.397), 0.036, color, 6)
  b.rod(stem, p(0.311, 1.049), 0.024, zinc)
  b.rod(p(0.311, 1.049), p(0.41, 1.073), 0.023, zinc)
  b.rod(p(0.408, 1.073, -0.18), p(0.408, 1.073, 0.18), 0.022, zinc)
  b.rod(seat, p(-0.26, 0.934), 0.021, zinc)
  f.box(-0.268, 0.938, 0.086, 0.238, 0.062, 0.175, leather)
  for (const s of [-1, 1]) {
    b.rod(p(0.408, 1.073, 0.18 * s), p(0.228, 1.096, 0.289 * s), 0.026, leather, 6)
    b.rod(p(0.54, 0.354, 0.042 * s), stem, 0.021, color)
    b.rod(p(-0.54, 0.354, 0.042 * s), crank, 0.019, color)
    b.rod(p(-0.54, 0.354, 0.042 * s), seat, 0.017, color)
  }
  b.rod(crank, p(-0.26, 0.004, 0.293), 0.018, iron)
  f.box(-0.548, 0.76, 0.072, 0.46, 0.034, 0.149, iron)
  b.level = 2
  for (const s of [-1, 1]) {
    b.rod(p(-0.54, 0.354, 0.047 * s), p(-0.735, 0.75, 0.064 * s), 0.012, zinc)
    b.rod(p(-0.077, 0.292, 0.088 * s), p(-0.077, 0.292 + 0.155 * s, 0.088 * s), 0.017, iron)
    f.box(-0.077, 0.292 + 0.155 * s, 0.027 + 0.144 * s, 0.067, 0.043, 0.124, rubber)
  }
  f.box(-0.31, 0.315, 0.094, 0.556, 0.1, 0.047, color)
  f.box(-0.767, 0.735, 0.071, 0.061, 0.079, 0.062, 0xcb2526)
  f.box(0.507, 0.765, 0.068, 0.084, 0.093, 0.069, ivory)
  f.box(-0.548, 0.832, 0.083, 0.392, 0.108, 0.238, leather)
  f.box(-0.548, 0.925, 0.083, 0.397, 0.077, 0.246, 0x714026)
  b.contact(f, 2.52, 0.83)
  b.level = 0
}
