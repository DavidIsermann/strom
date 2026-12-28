import type { Builder, Vec } from '../riverlife/geometry'
import { rubber, sides, spar, steel, teak, white } from './geometry'

/** Shrouds step inwards at the spreaders. The mainsail is flaked into a
 * tapered stack pack above the boom, with the head tucked against the spar. */
export function rig(
  b: Builder,
  fine: Builder,
  foot: Vec,
  height: number,
  halfBeam: number,
  bow: Vec,
  stern: Vec,
  cover: number,
  heading: number,
  classic = false,
) {
  const [, y, z] = foot
  const head: Vec = [0, y + height, z - 0.022 * height]
  const mast = classic ? 0x975730 : 0xc2cbcd
  const line = classic ? 0x463526 : 0x55606a
  const lift = classic ? 1.13 : 0
  const boom: Vec = [0, y + 1.94 + lift, z - 0.04]
  const clew: Vec = [0, y + 2.18 + lift, z - 0.81 * (z - stern[2])]
  spar(b, foot, head, classic ? 0.21 : 0.151, mast, 0.092, 6)
  spar(b, boom, clew, 0.109, mast, 0.082, 5)
  spar(b, bow, head, classic ? 0.044 : 0.077, classic ? line : white, 0.049, 4)
  spar(b, stern, head, 0.035, line)
  spar(b, clew, head, 0.031, line)
  const levels = height > 13 ? [0.39, 0.68] : [0.53]
  for (const side of sides) {
    let shroud: Vec = [side * halfBeam * 0.91, y, z - 0.62]
    for (const level of levels) {
      const cross: Vec = [0, y + height * level, z - height * level * 0.022]
      const tip: Vec = [side * halfBeam * (0.93 - level * 0.44), cross[1], cross[2] - 0.16]
      spar(b, cross, tip, 0.073, mast, 0.044, 4)
      spar(b, shroud, tip, 0.039, line)
      spar(fine, shroud, cross, 0.024, line)
      shroud = tip
    }
    spar(b, shroud, head, 0.034, line)
    spar(fine, [side * 0.19, boom[1] + 0.29, z - 0.4], [side * 0.09, head[1], head[2]], 0.022, steel)
    // Bag sides, the curved folds and canvas ties at the lazy jacks.
    const point = (k: number, top: boolean): Vec => {
      const t = k / 6
      const lift = top ? 0.36 + 0.42 * Math.exp(-k) + 0.056 * Math.cos(3 * k) : 0
      return [
        side * (0.21 - 0.11 * t),
        boom[1] + 0.06 + 0.24 * t + lift,
        boom[2] + t * (clew[2] - boom[2]),
      ]
    }
    for (let i = 0; i < 6; i++) {
      b.quad(point(i, false), point(i + 1, false), point(i + 1, true), point(i, true), cover, 0.64, 1)
      if (side > 0) {
        const a = point(i, true),
          c = point(i + 1, true)
        b.quad(a, c, [-c[0], c[1], c[2]], [-a[0], a[1], a[2]], cover, 1.3)
      }
      if (i % 2) {
        spar(fine, point(i, false), point(i, true), 0.039, white)
        spar(fine, point(i, true), [side * 0.14, y + height * 0.54, z - 0.21], 0.021, line)
      }
    }
  }
  // Anemometer, masthead light and small unbranded wind vane.
  spar(fine, head, [0, head[1] + 0.62, head[2]], 0.035, rubber)
  if (classic || (height > 12 && heading > 0)) b.lenses.push([0, head[1] - 0.12, head[2]])
  b.box(0, head[1] - 0.12, head[2], 0.24, 0.19, 0.24, white)
  const h = head[1] - 0.58
  const l = head[2]
  const red = cover === 0x8e3839 || classic
  const tip = red ? 0xe1b758 : 0xcb401f
  b.quad(
    [0, h, l],
    [0.2, h - 0.06, l - heading * 0.63],
    [0.2, h - 0.42, l - heading * 0.63],
    [0, h - 0.51, l],
    tip,
  )
  b.quad(
    [0.2, h - 0.06, l - heading * 0.63],
    [0.11, h - 0.15, l - heading * 1.08],
    [0.11, h - 0.25, l - heading * 1.08],
    [0.2, h - 0.42, l - heading * 0.63],
    tip,
    0.85,
    1,
  )
  if (classic) {
    const peak: Vec = [0, y + height * 0.8, z - 3.95]
    spar(b, [0, peak[1] - 1.5, z - 0.23], peak, 0.106, teak, 0.066, 5)
    spar(b, peak, head, 0.044, line)
    spar(b, peak, clew, 0.042, line)
  }
}
