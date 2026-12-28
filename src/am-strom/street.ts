import { sit } from './visitors'
import { seeded } from '../world/path'
import { type Frame, white, tau, type Point } from './mesh'
import { print, type Tile } from './print'

export const iron = 0x303b40,
  zinc = 0x88959a,
  stone = 0xb6aea1,
  wood = 0xa4633a
const oak = [0xa26540, 0xb47749, 0x965630, 0x9f653d]

export function seat(f: Frame, concrete = false, guests: number[] = []) {
  for (const x of guests) sit(f.shift(x, 0, 0.04), concrete ? 0.47 : 0.48)
  const b = f.block
  b.level = 0
  if (concrete) {
    for (const x of [-1.17, 1.17]) {
      f.box(x, 0.13, 0, 0.26, 0.56, 0.58, stone)
      f.box(x, 0.36, 0, 0.23, 0.08, 0.54, iron)
    }
    f.box(0, 0.41, 0, 2.6, 0.12, 0.58, 0xcac1b2)
  } else {
    for (const x of [-0.78, 0.78]) {
      f.box(x, 0.16, 0, 0.115, 0.56, 0.34, iron)
      f.box(x, 0.4, 0, 0.105, 0.07, 0.63, iron)
      f.rod([x, 0.36, -0.21], [x, 0.9, -0.35], 0.045, iron)
    }
    for (let i = 0; i < 5; i++) f.box(0, 0.455, 0.244 - i * 0.113, 2.05, 0.05, 0.099, oak[i % 4])
    for (let i = 0; i < 3; i++) f.box(0, 0.604 + i * 0.115, -0.24 - i * 0.03, 2.05, 0.095, 0.044, oak[i])
    b.level = 2
    for (const x of [-0.78, 0.78]) {
      f.rod([x, 0.43, 0.17], [x, 0.69, 0.19], 0.023, iron)
      f.rod([x, 0.68, 0.19], [x, 0.68, -0.29], 0.024, iron)
    }
  }
  b.level = 0
}

export function bin(f: Frame) {
  const b = f.block
  b.level = 1
  f.drum(0, -0.12, 0, 0.175, 0.94, iron, 10, 0.23)
  f.drum(0, 0.82, 0, 0.225, 0.02, 0x121a1b, 10)
  f.drum(0, 0.94, 0, 0.25, 0.055, zinc, 10, 0.23)
  for (const z of [-0.21, 0.21]) f.box(0, 0.84, z, 0.06, 0.24, 0.025, iron)
  b.level = 2
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12
    f.shift(0, 0, 0, a).rod([0, 0.12, 0.19], [0, 0.78, 0.232], 0.013, zinc)
  }
  b.level = 0
}

export function sign(f: Frame, upper: Tile, lower?: Tile) {
  f.drum(0, -0.2, 0, 0.044, 3.33, zinc, 8)
  for (const [i, tile] of [upper, lower].entries()) {
    if (!tile) continue
    const y = 2.91 - i * 0.35
    f.box(0, y, 0.054, 1.58, 0.305, 0.04, 0x757e80)
    f.panel(0, y, 0.078, 1.565, 0.292, white, tile)
    for (const x of [-0.1, 0.1]) f.box(x, y, 0.002, 0.023, 0.24, 0.093, zinc)
  }
}

/** Steel tubs, clipped shrubs and loose flowering grasses. The folded cards
 * carry individual leaves; opaque cores preserve volume at grazing angles. */
export function bed(f: Frame, w: number, d: number, h: number, grasses = false) {
  const b = f.block
  const rng = seeded(Math.round(79 * f.origin[0] + 417 * f.origin[2]))
  const shell = grasses ? 0x8e5137 : 0x394244
  b.level = 0
  f.box(0, h * 0.5, 0, w, h, d, shell)
  f.box(0, h + 0.008, 0, w - 0.048, 0.02, d - 0.05, 0x443329)
  for (const s of [-1, 1])
    f.box(0, h - 0.024, (s * d) / 2, w, 0.047, 0.018, grasses ? 0xb37250 : 0x5e6766)
  const n = Math.ceil(w / 0.46)
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5 - n * 0.5) * w) / n
    const size = 0.32 + rng() * 0.16
    if (!grasses) f.drum(x, h, 0, d * 0.355, size * 0.47, 0x43532b, 6, d * 0.226)
    for (let j = 0; j < 4; j++) {
      b.level = j > 1 ? 1 : 0
      const plant = f.shift(x, h - 0.018, (rng() - 0.5) * d * 0.49, j * 1.52 + rng() * 0.55)
      const height = (grasses ? 0.52 : 0.32) + rng() * (grasses ? 0.52 : 0.38)
      const lean = (rng() - 0.5) * 0.24
      const r = 0.26 + rng() * 0.14
      b.quad(
        plant.p(-r * 0.64, 0, 0),
        plant.p(r * 0.64, 0, 0),
        plant.p(r + lean, height, 0.16),
        plant.p(lean - r, height, 0.16),
        grasses && j % 2 === 0 ? 0xffdda2 : 0xe6ecbc,
        grasses && j % 2 === 0 ? print.reeds : print.spray,
        0.45,
      )
    }
    b.level = 2
    if (grasses)
      for (let k = 0; k < 4; k++) {
        const u = x + rng() * 0.25 - 0.125,
          z = (rng() - 0.5) * d * 0.67
        const y = h + 0.32 + rng() * 0.35
        f.rod([x, h, z], [u, y, z], 0.007, 0x74862b, 3)
        f.drum(u, y, z, 0.04, 0.05, k === 2 ? 0xefaa39 : 0xaf7798, 4, 0.02)
      }
    b.level = 0
  }
}

export function planter(f: Frame, w: number, d = 0.78, grasses = false) {
  bed(f.plinth(w - 0.07, d - 0.07, iron, 0.049), w, d, grasses ? 0.36 : 0.52, grasses)
}

/** A timber and steel city bicycle. Wheels sit on the same stone pad as the hoop. */
function bicycle(f: Frame, color: number, low: boolean) {
  const b = f.block
  const tyre = 0x242729
  const rim = 0xc0b8a7
  const saddle = low ? 0x7d432b : 0x262525
  for (const hub of [-0.529, 0.529]) {
    const wheel = (i: number, r: number, z: number) =>
      f.p(hub + r * Math.cos((i * tau) / 28), 0.35 + r * Math.sin((i * tau) / 28), z)
    for (let i = 0; i < 28; i++) {
      b.level = 1
      // Crown, both sidewalls and polished inside lip.
      for (const s of [-1, 1]) {
        const u = 0.022 * s
        b.quad(
          wheel(i, 0.35, 0),
          wheel(i + 1, 0.35, 0),
          wheel(i + 1, 0.332, u),
          wheel(i, 0.332, u),
          tyre,
        )
        b.quad(
          wheel(i, 0.332, u),
          wheel(i + 1, 0.332, u),
          wheel(i + 1, 0.308, u * 0.62),
          wheel(i, 0.308, u * 0.62),
          tyre,
        )
      }
      b.quad(
        wheel(i, 0.308, -0.014),
        wheel(i + 1, 0.308, -0.014),
        wheel(i + 1, 0.308, 0.014),
        wheel(i, 0.308, 0.014),
        rim,
      )
      b.level = 2
      if (i % 2 === 0) {
        const p = wheel(i + 1, 0.309, 0),
          u = wheel(i + 1.065, 0.309, 0)
        const z = i % 4 ? 0.043 : -0.043
        b.quad(f.p(hub, 0.346, z), f.p(hub, 0.354, z), p, u, zinc)
      }
      if (i < 14 && low) {
        b.quad(
          wheel(i, 0.379, -0.028),
          wheel(i + 1, 0.379, -0.028),
          wheel(i + 1, 0.379, 0.028),
          wheel(i, 0.379, 0.028),
          color,
        )
      }
    }
    f.rod([hub, 0.35, -0.065], [hub, 0.35, 0.065], 0.029, zinc, 6)
    f.rod([hub, 0.59, 0.017], [hub, 0.65, 0.017], 0.023, 0xee8d26)
  }
  b.level = 1
  const crank: Point = [-0.091, 0.302, 0],
    stem: Point = [0.383, 0.85, 0],
    seat: Point = [-0.205, 0.825, 0]
  f.rod(crank, seat, 0.024, color, 6)
  f.rod(crank, [0.398, 0.72, 0], 0.027, color, 6)
  f.rod(low ? [-0.125, 0.455, 0] : seat, stem, 0.024, color, 6)
  f.rod(stem, [0.409, 0.69, 0], 0.03, color, 6)
  for (const z of [-0.043, 0.043]) {
    f.rod([-0.529, 0.35, z], crank, 0.014, color)
    f.rod([-0.529, 0.35, z], seat, 0.015, color)
    f.rod([0.529, 0.35, z], [0.409, 0.697, z], 0.017, color)
  }
  f.rod(seat, [-0.23, 0.936, 0], 0.021, zinc)
  f.box(-0.25, 0.945, 0, 0.163, 0.052, 0.149, saddle)
  f.box(-0.141, 0.945, 0, 0.108, 0.042, 0.076, saddle)
  f.rod(stem, [0.338, 1.018, 0], 0.023, zinc)
  f.rod([0.338, 1.018, 0], [0.433, 1.018, 0], 0.019, iron)
  f.rod([0.433, 1.018, -0.22], [0.433, 1.018, 0.22], 0.017, zinc)
  for (const s of [-1, 1]) f.rod([0.436, 1.018, s * 0.2], [0.323, 1.046, s * 0.292], 0.025, tyre, 6)
  b.level = 2
  for (const s of [-1, 1]) {
    f.rod([-0.529, 0.35 + s * 0.035, 0.068], [-0.091, 0.302 + s * 0.081, 0.068], 0.007, iron)
    f.rod([-0.091, 0.302, s * 0.069], [-0.091 + s * 0.12, 0.302 + s * 0.086, s * 0.089], 0.014, zinc)
    f.box(-0.091 + s * 0.12, 0.302 + s * 0.086, s * 0.14, 0.075, 0.025, 0.11, tyre)
  }
  f.rod([-0.091, 0.302, 0.038], [-0.091, 0.302, 0.071], 0.087, iron, 10)
  if (low) {
    f.box(-0.55, 0.758, 0, 0.41, 0.026, 0.13, iron)
    for (const z of [-0.06, 0.06]) f.rod([-0.529, 0.35, z], [-0.715, 0.747, z], 0.012, iron)
    f.box(-0.67, 0.59, 0.107, 0.253, 0.3, 0.139, 0x97633d)
    f.box(-0.67, 0.698, 0.122, 0.259, 0.09, 0.15, 0x493d35)
    f.box(-0.76, 0.736, 0, 0.025, 0.048, 0.067, 0xc22b1e)
  }
  b.level = 0
}

export function racks(at: Frame, colors: number[]) {
  const w = colors.length * 1.13 + 1.04
  const f = at.plinth(w, 2.27, 0x8f8c83, 0.064)
  for (const [i, color] of colors.entries()) {
    const hoop = f.shift(1.13 * (i - (colors.length - 1) / 2), 0, 0, 0.795)
    for (const s of [-1, 1]) {
      const x = 0.385 * s
      hoop.drum(x, 0, 0, 0.027, 0.75, zinc, 6)
      hoop.rod([x, 0.75, 0], [0.325 * s, 0.815, 0], 0.028, zinc, 6)
      hoop.drum(x, 0, 0, 0.071, 0.016, iron, 6)
    }
    hoop.rod([-0.325, 0.81, 0], [0.325, 0.81, 0], 0.028, zinc, 6)
    if (color)
      bicycle(
        hoop.shift(i % 2 ? -0.07 : 0.08, 0, 0.131, i % 2 ? Math.PI - 0.085 : 0.063),
        color,
        i % 2 === 0,
      )
  }
  const sign = f.shift(-w / 2 + 0.18, 0, 0.95, 1.25)
  sign.drum(0, 0, 0, 0.031, 1.89, zinc, 6)
  sign.box(0, 1.71, 0.031, 0.398, 0.398, 0.026, zinc)
  sign.panel(0, 1.71, 0.049, 0.387, 0.387, white, print.bike)
}
