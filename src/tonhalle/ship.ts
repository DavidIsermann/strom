import { iron, zinc } from '../am-strom/street'
import { bank } from './banks'
import { blue, ivory, pennant, type Site } from './site'

const navy = 0x203445,
  glass = 0x477481,
  oak = 0xb98656,
  enamel = 0xf5f2e9

/** A moored hotel ship, bow upstream. The lobby is level with the pontoon.
 * Beam, overhangs and lines stay outside both moving lanes of riverlife. */
export function hotelShip(b: Site) {
  const edge = bank(b, 958)
  const f = edge.shift(-12, -edge.origin[1], 27.25)
  const frames = [
    [-41, 2.4, 0.13],
    [-40.5, 4, 0.09],
    [-39, 4.92, 0],
    [-36, 5.25, 0],
    [24, 5.25, 0],
    [31, 5.06, 0.12],
    [36, 4.11, 0.34],
    [40, 2.43, 0.67],
    [42, 0.2, 0.9],
  ]
  for (const s of [-1, 1]) {
    for (let i = 1; i < frames.length; i++) {
      const rim = (k: number, h: number, scale: number, rise: number) => {
        const [x, w, y] = frames[k]
        return f.p(x + (k > 4 ? 1 : -1) * 1.3 * (scale - 1), h + rise * y, s * w * scale)
      }
      const strake = (
        h: number,
        k: number,
        w: number,
        r: number,
        paint: number,
        u: number,
        v: number,
      ) => {
        b.quad(
          rim(i - 1, h, w, u),
          rim(i, h, w, u),
          rim(i, k, r, v),
          rim(i - 1, k, r, v),
          paint,
          undefined,
          0.79,
        )
      }
      strake(-0.78, 0.41, 0.83, 0.957, 0x423330, 0, 0)
      strake(0.41, 1.176, 0.957, 1, navy, 0, 0.92)
      strake(1.176, 1.308, 1, 1.008, iron, 0.92, 1)
      strake(1.308, 1.46, 1.008, 1.008, ivory, 1, 1)
      b.quad(
        rim(i - 1, 1.46, 1.008, 1),
        rim(i, 1.46, 1.008, 1),
        f.p(frames[i][0], 1.46 + frames[i][2], 0),
        f.p(frames[i - 1][0], 1.46 + frames[i - 1][2], 0),
        oak,
      )
      if (i >= 5 || i <= 3) {
        strake(1.46, 2.16, 1.008, 0.985, enamel, 1, 1)
        b.rod(rim(i - 1, 2.46, 0.985, 1), rim(i, 2.46, 0.985, 1), 0.048, zinc)
        b.rod(rim(i, 2.16, 0.985, 1), rim(i, 2.46, 0.985, 1), 0.044, zinc)
      }
    }
  }
  f.box(-40.85, 0.528, 0, 0.32, 2.13, 4.83, navy)
  f.box(41.87, 1.21, 0, 0.28, 2.31, 0.397, ivory)
  // Two continuous glazed decks with projecting horizontal fascias, cabins
  // aft and a broad break in the rhythm at the forward panoramic lounge.
  for (const [x0, x1, y] of [
    [-36, 28, 1.46],
    [-37, 26.5, 3.98],
  ]) {
    const l = x1 - x0,
      x = (x0 + x1) / 2
    f.box(x, y + 0.281, 0, l, 0.562, 9.78, enamel)
    f.box(x, y + 2.356, 0, l + 0.84, 0.328, 10.26, ivory)
    f.box(x, y + 2.471, 0, l + 0.88, 0.097, 10.32, blue)
    f.box(x, y + 1.35, 0, l, 1.68, 9.52, navy)
    for (const s of [-1, 1]) {
      const along = (x: number, v: number) => f.p(x, y + v, s * 4.793)
      b.quad(
        along(x0, 0.585),
        along(x1, 0.585),
        along(x1, 2.16),
        along(x0, 2.16),
        glass,
        undefined,
        0.33,
      )
      for (const u of [x0 + 0.38, 10.4, 13.6, x1 - 0.38]) {
        f.rod([u, y + 0.33, s * 4.886], [u - 1.42 * Math.sign(u), y + 2.3, s * 4.886], 0.274, enamel)
      }
      b.level = 1
      for (let j = 1; j < 26; j++) {
        const u = x0 + (j * l) / 26
        const cabin = u < 10 && j % 2 === 0
        f.box(u, y + 1.363, s * 4.84, cabin ? 0.19 : 0.076, 1.674, 0.107, cabin ? ivory : iron)
        if (cabin) {
          f.box(u - 0.81, y + 1.41, s * 4.808, 0.9, 1.395, 0.026, 0x638b90)
          f.box(u - 0.3, y + 1.41, s * 4.839, 0.056, 1.417, 0.035, 0x314453)
        }
      }
      for (const v of [0.66, 1.07]) f.box(x, y + v, s * 4.988, l, 0.037, 0.036, zinc)
      b.level = 0
      const end = f.shift(s < 0 ? x0 : x1, y, 0, (-s * Math.PI) / 2)
      end.panel(0, 1.346, 0.044, 9.49, 1.66, glass, undefined, 0.48)
      for (let j = -3; j <= 3; j++) end.box(j * 1.35, 1.39, 0.082, 0.084, 1.742, 0.098, ivory)
    }
  }
  f.box(12, 2.58, -4.973, 2.96, 2.31, 0.266, navy)
  f.box(12, 2.671, -5.124, 2.3, 1.58, 0.04, glass)
  f.box(12, 2.64, -5.176, 0.071, 2.266, 0.087, ivory)
  f.box(12, 1.506, -5.272, 2.86, 0.11, 0.867, oak)
  for (const x of [3.7, 20.3]) f.drum(x, 0.73, -5.354, 0.194, 1.22, iron, 8)
  for (const s of [-1, 1]) {
    f.rod([12 + s * 14, 2.02, -4.97], [12 + s * 13.9, 1.52, -6.11], 0.036, 0xc0ad8e)
    for (const h of [6.97, 7.53]) f.box(-5.4, h, s * 4.86, 62.15, 0.048, 0.045, h > 7 ? oak : zinc)
    b.level = 1
    for (let i = 0; i < 32; i++) f.box(-36.4 + i * 2, 7, s * 4.86, 0.044, 1.052, 0.044, ivory)
    b.level = 0
    // Aft canopy and the open sundeck.
    for (let i = 0; i <= 6; i++) f.box(-32.8 + i * 3.1, 7.61, s * 3.86, 0.069, 2.24, 0.069, ivory)
    b.level = 1
    for (let i = 0; i < 7; i++) {
      const deck = f.shift(-9 + 3.51 * i, 6.51, s * 2.9)
      deck.box(0, 0.271, 0, 1.56, 0.25, 0.71, oak)
      deck.box(0, 0.451, 0, 1.58, 0.14, 0.686, 0xe4ddca)
      for (const z of [-0.32, 0.32]) deck.rod([-0.64, 0.491, z], [-0.99, 0.99, z], 0.05, ivory)
      b.quad(
        deck.p(-0.64, 0.49, -0.318),
        deck.p(-0.64, 0.49, 0.318),
        deck.p(-0.99, 0.99, 0.318),
        deck.p(-0.99, 0.99, -0.318),
        0xd6c6a9,
      )
    }
    b.level = 0
  }
  f.box(-23.46, 8.741, 0, 19.65, 0.123, 8.53, 0xe8dbc0)
  f.box(-23.46, 8.626, 0, 19.59, 0.117, 8.42, 0x93724d)
  const helm = f.shift(20.3, 6.494, 0)
  helm.box(0, 0.447, 0, 4.68, 0.894, 7.365, ivory)
  helm.box(0, 1.5, 0, 4.73, 1.24, 7.462, navy)
  helm.box(0.07, 2.196, 0, 5.16, 0.164, 7.82, enamel)
  for (const s of [-1, 1]) {
    for (const x of [-2.354, -0.704, 1.07, 2.354])
      helm.box(x, 1.52, s * 3.727, 0.083, 1.273, 0.105, ivory)
    helm.drum(-0.98, 2.23, 1.6 * s, 0.057, 1.041, zinc, 7)
    helm.box(-0.98, 3.306, 1.6 * s, 0.377, 0.154, 1.064, ivory)
  }
  helm.drum(-1.342, 2.25, 0, 0.081, 2.369, iron, 7, 0.035)
  helm.box(-1.374, 4.023, 0, 0.068, 0.066, 2.02, iron)
  pennant(f.shift(-36.61, 6.53, 0, 2.8), 3.51, 1.53, 0.84, [0x302d28, 0xae2c23, 0xe5b537])
}
