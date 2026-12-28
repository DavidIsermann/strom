import { type Frame, tau, white } from '../am-strom/mesh'
import { iron, zinc } from '../am-strom/street'
import { bank } from './banks'
import { signs } from './print'
import { blue, ivory, pennant, red, type Site } from './site'

const rubber = 0x23282a

function lifering(f: Frame) {
  const b = f.block
  b.level = 1
  const p = (i: number, r: number, h: number) =>
    f.p(r * Math.cos((i * tau) / 24), r * Math.sin((i * tau) / 24), h)
  for (let i = 0; i < 24; i++) {
    const c = i % 6 === 0 ? ivory : 0xe24523
    for (const s of [-1, 1]) {
      b.quad(p(i, 0.246, 0), p(i + 1, 0.246, 0), p(i + 1, 0.282, 0.052 * s), p(i, 0.282, 0.052 * s), c)
      b.quad(p(i, 0.282, 0.052 * s), p(i + 1, 0.282, 0.052 * s), p(i + 1, 0.356, 0), p(i, 0.356, 0), c)
    }
  }
  b.level = 0
}

export function pile(f: Frame, top: number) {
  f.drum(0, -0.52, 0, 0.37, top + 0.52, 0x535f64, 10)
  f.drum(0, top - 0.58, 0, 0.38, 0.58, ivory, 10)
  f.drum(0, top - 0.67, 0, 0.387, 0.096, 0xdfa33b, 10)
  f.drum(0, top, 0, 0.395, 0.15, iron, 10, 0.23)
  f.block.level = 1
  f.drum(0, 0.1, 0, 0.39, 0.86, 0x333d3e, 10)
  f.drum(0, 1.01, 0, 0.457, 0.38, 0x3f5157, 10)
  f.block.level = 0
}

/** Jointed Warren truss from the top of the quay to a floating landing. */
function gangway(f: Frame, length: number) {
  const b = f.block
  const rail = (s: number, u: number, h: number) =>
    f.p(1.22 * s, 0.167 + h + (1.46 - f.origin[1] - 0.167) * u, u * length)
  b.quad(rail(-1, 0, 0), rail(1, 0, 0), rail(1, 1, 0), rail(-1, 1, 0), 0x8e9696)
  for (const s of [-1, 1]) {
    for (const h of [-0.119, 1.23])
      b.rod(rail(s, 0, h), rail(s, 1, h), h < 0 ? 0.225 : 0.106, h < 0 ? blue : ivory)
    for (let i = 0; i < 12; i++) {
      const u = i / 12
      b.rod(rail(s, u, (i % 2) * 1.23), rail(s, u + 1 / 12, (1 - (i % 2)) * 1.23), 0.078, ivory)
      b.level = 1
      b.rod(rail(s, u, -0.09), rail(s, u, 1.24), 0.049, zinc)
      b.level = 0
    }
    b.level = 1
    for (const h of [0.31, 0.68, 0.96]) b.rod(rail(s, 0, h), rail(s, 1, h), 0.024, zinc)
    b.level = 0
  }
  b.level = 2
  for (let i = 1; i < 40; i++) b.rod(rail(-1, i / 40, 0.009), rail(1, i / 40, 0.009), 0.021, iron)
  b.level = 0
}

function gate(b: Site, f: Frame, north: boolean) {
  const height = north ? 3.48 : 3.18
  f.box(0, 0.071, 0, 3.92, 0.17, 2.64, iron)
  f.box(0, 0.144, -1.34, 2.31, 0.064, 0.125, 0xdaa232)
  for (const x of [-1.46, 1.46]) {
    f.box(x, height / 2, 0, 0.213, height, 0.22, blue)
    f.box(x, 0.365, 0, 0.33, 0.495, 0.344, zinc)
    f.box(x, 1.21, 0.864, 0.152, 2.11, 0.152, ivory)
    f.box(x, 1.26, 0, 0.112, 0.129, 2.22, ivory)
    b.level = 1
    f.rod([x, 1.31, 1.118], [x, height - 0.16, 0.07], 0.066, zinc)
    for (let i = -5; i <= 5; i++) f.box(x, 0.689, 0.2 * i, 0.034, 1.1, 0.034, iron)
    b.level = 0
  }
  f.box(0, height - 0.15, 0, 3.34, 0.66, 0.28, ivory)
  const front = f.shift(0, height - 0.15, -0.15, Math.PI)
  front.panel(0, 0, 0, 3.19, 0.562, white, north ? signs.park : signs.landing)
  const plate = f.shift(-1.721, height - 0.15, 0.11, 1.56)
  plate.box(0, 0, 0, 0.782, 0.777, 0.076, ivory)
  plate.panel(0, 0, 0.041, 0.72, 0.72, white, north ? signs.numberOne : signs.numberEight)
  f.box(-1.54, 1.5, -0.05, 0.073, 0.92, 0.89, ivory)
  lifering(f.shift(-1.649, 1.5, 0.019, Math.PI / 2))
  const flag = f.shift(1.47, 0, 0.58, -0.4)
  pennant(flag, 6.42, 1.78, 1.03, north ? [blue, ivory, blue] : [red, ivory])
  // Steel gate with latch and a small shore power cabinet.
  const box = f.shift(-2.87, 0, -1.32)
  box.box(0, 0.63, 0, 0.74, 1.38, 0.812, 0xa4a8a3)
  box.box(0, 1.35, 0, 0.81, 0.115, 0.875, blue)
  b.level = 1
  box.box(0, 0.14, 0, 0.79, 0.291, 0.834, iron)
  for (let i = 0; i < 6; i++) box.box(-0.377, 0.59 + i * 0.054, 0, 0.026, 0.026, 0.54, iron)
  for (let i = -7; i <= 7; i++) f.box(i * 0.17, 0.8, -0.81, 0.036, 1.24, 0.037, zinc)
  for (const h of [0.22, 0.63, 1.43]) f.box(0, h, -0.81, 2.96, 0.066, 0.059, ivory)
  f.box(0, 0.98, -0.86, 0.19, 0.27, 0.078, blue)
  b.level = 0
  b.contact(box, 1.6, 1.58)
  b.contact(f, 5.86, 4.52)
  b.person(f, -1.33, -2.36, 1.37)
  b.person(f, -0.17, -2.58, -0.97)
}

export function steiger(b: Site, north: boolean) {
  const m = north ? 1137 : 958
  const f = bank(b, m)
  const length = north ? 13 : 17
  const depth = 1.46 - f.origin[1]
  gate(b, f, north)
  gangway(f, length)
  const quay = f.shift(0, depth, length + 2.01)
  const span = north ? 11.8 : 15
  quay.box(0, -0.993, 0, 2 * span, 1.91, 4.96, blue)
  quay.box(0, -0.06, 0, 2 * span + 0.13, 0.116, 5.04, ivory)
  quay.box(0, 0.014, 0, 2 * span, 0.046, 4.89, 0xa28061)
  quay.box(0, -0.431, 2.58, 2 * span, 0.237, 0.34, rubber)
  for (const s of [-1, 1]) {
    const x = (span - 1.61) * s
    pile(quay.shift(x, -1.46, -3.18), north ? 6.81 : 7.7)
    quay.box(x, -0.353, -2.77, 1.35, 0.77, 1.17, blue)
    quay.box(s * 2.52, 0.535, -1.61, 1.321, 1.045, 0.56, ivory)
    lifering(quay.shift(s * 2.52, 0.559, -1.982, Math.PI))
    for (const y of [0.57, 1.052]) {
      quay.rod([1.37 * s, y, -2.31], [s * (span - 0.13), y, -2.31], 0.043, ivory)
      quay.rod([s * (span - 0.13), y, -2.31], [s * (span - 0.13), y, 2.22], 0.043, ivory)
    }
    b.level = 1
    for (let j = 0; j <= 7; j++) {
      const u = s * (1.37 + ((span - 1.5) * j) / 7)
      quay.box(u, 0.538, -2.31, 0.062, 1.077, 0.062, ivory)
      if (j % 2) quay.box(u, -0.67, 2.628, 0.33, 1.236, 0.31, rubber)
    }
    for (let j = 0; j < 4; j++)
      quay.box(s * (span - 0.13), 0.541, -1.11 + j * 1.1, 0.058, 1.074, 0.058, ivory)
    b.level = 0
  }
  if (north) {
    for (const x of [-8, -3])
      for (const z of [-1.8, 0.72]) quay.box(x, 1.29, z, 0.092, 2.58, 0.092, zinc)
    quay.box(-5.5, 2.574, -0.54, 5.82, 0.14, 3.44, ivory)
    quay.box(-5.5, 2.464, -0.54, 5.73, 0.11, 3.41, blue)
    quay.box(-5.5, 0.226, -1.51, 4.55, 0.47, 0.59, 0x95623c)
  }
  // Slim landward indicator, offset from the line of black road bollards.
  const board = f.shift(-6.19, 0, -5.27, 2.18)
  board.drum(0, 0, 0, 0.058, 1.8, iron, 6)
  board.box(0, 2.14, 0, 0.863, 0.868, 0.068, ivory)
  board.panel(0, 2.14, 0.043, 0.776, 0.78, white, north ? signs.numberOne : signs.numberEight)
  board.box(0, 0.713, 0, 0.346, 1.428, 0.341, blue)
  b.contact(board, 1.04, 1.04)
  if (!north) {
    const waiting = f.shift(4.44, 0, -5.14)
    b.seat(waiting, true)
    b.person(waiting, 2.76, 0.29, -0.46)
    b.person(waiting, 3.71, 0.557, -1.89)
  }
}

export function moorings(b: Site, m: number) {
  const f = bank(b, m)
  // At Schlossufer the existing railing is continuous. Only add the
  // outer guide piles and tie-ins, without running a gangway through it.
  for (const x of [-9, -7.42, 7.42, 9]) {
    pile(f.shift(x, -f.origin[1], 5.31), 7.83)
    f.box(x, 1.39, 5.31, 0.87, 0.28, 0.84, 0x465059)
  }
  for (const x of [-8.21, 8.21]) {
    f.box(x, 1.39, 5.31, 2.33, 0.25, 0.49, iron)
    f.box(x, -2.61, 5.31, 2.33, 0.43, 0.65, iron)
  }
  // Guide collars and an outboard service pontoon below the unbroken rail.
  const deck = f.shift(0, 1.55 - f.origin[1], 6.99)
  deck.box(0, -1.02, 0, 20.91, 2.01, 2.58, blue)
  deck.box(0, 0.01, 0, 21, 0.092, 2.73, ivory)
  for (const s of [-1, 1]) {
    deck.box(9.92 * s, 0.62, 0, 0.094, 1.21, 0.084, zinc)
    deck.box(10.43 * s, -0.62, 0, 0.206, 1.285, 2.52, rubber)
    deck.box(0, 0.846, s * 1.21, 20.41, 0.039, 0.037, ivory)
    for (let i = -5; i <= 5; i++) deck.box(i * 2, 0.424, s * 1.21, 0.055, 0.864, 0.055, zinc)
  }
  const cabinet = f.shift(3.84, 0.022, -3.38, 2.24)
  cabinet.box(0, 0.681, 0, 0.886, 1.397, 0.661, 0xb4b6af)
  cabinet.box(0, 0.137, 0, 0.937, 0.298, 0.714, iron)
  cabinet.box(0, 1.402, 0, 0.925, 0.109, 0.745, blue)
  cabinet.box(0, 0.891, 0.33, 0.766, 0.811, 0.054, 0x697778)
  b.level = 1
  for (let j = 0; j < 5; j++) cabinet.box(0, 0.58 + 0.043 * j, 0.383, 0.63, 0.026, 0.057, iron)
  for (const x of [-0.17, 0.17]) cabinet.drum(x, 0.961, 0.39, 0.084, 0.173, blue, 8)
  b.level = 0
  b.contact(cabinet, 1.81, 1.55)
  const stand = b.pavement(m, 8.1)
  b.person(stand, -0.58, 0, 0.4)
  b.person(stand, 0.57, 0.17, -1.32)
}
