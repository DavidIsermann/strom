import { type Frame, type Point, tau, white } from '../am-strom/mesh'
import { face, iron, level, pale, quarter, type Yard } from './masonry'
import { tile } from './surfaces'
import { contact } from './terrace'

const enamel = 0x28423c,
  timber = 0xbe6d37,
  canvas = 0xffedcd

function restaurant(yard: Yard) {
  const { trim: t, glass, stone: s, shade } = yard
  level(yard, 0)
  s.box(1.05, -0.91, -16.37, 30.7, 7.77, 8.52, 0xa99a90)
  s.box(22.64, -0.71, -22.53, 12.41, 9.25, 23.3, 0xa39482)
  for (const [x, y, z, w, d] of [
    [1.05, 3.04, -16.37, 31.28, 9.14],
    [22.64, 4.0, -22.53, 13, 23.93],
  ]) {
    t.box(x, y, z, w, 0.29, d, enamel)
    t.box(x, y + 0.16, z, w - 0.46, 0.08, d - 0.46, 0x787653)
  }
  level(yard, 1)
  for (let j = 0; j < 10; j++) {
    const x = -12.78 + j * 3.06
    glass.panel(x, 1.08, -20.655, 2.77, 2.6, 0x414846, undefined, 0.39)
    t.box(x, 1.07, -20.69, 0.097, 2.57, 0.14, pale)
    t.box(x, 1.96, -20.71, 2.85, 0.108, 0.19, pale)
    t.box(x, 0.45, -20.8, 2.94, 0.104, 0.55, 0xad7241)
    if (j % 3 === 0) t.box(x, 3.34, -15.86, 1.66, 0.35, 1.58, 0xbacaca)
  }
  const front = face(t, 3, 14.31)
  front.panel(-16.42, 1.17, 0.02, 7.4, 2.66, 0x343936)
  front.box(-16.42, 2.5, 0.51, 8.52, 0.46, 1.4, enamel)
  front.panel(-16.42, 2.53, 1.248, 4.1, 0.39, white, tile.counter)
  for (const z of [-20, -18.04, -16.21, -14.31, -12.58]) front.box(z, 0.91, 0.26, 0.13, 3.26, 0.17, pale)
  front.box(-16.33, 0.27, 0.39, 7.39, 0.127, 1.02, timber)
  front.panel(-14.79, 1.27, 0.45, 0.82, 1.29, white, tile.menu)
  for (let j = 0; j < 4; j++)
    face(glass, 3, 14.37).panel(-13.43 - 1.81 * j, 1.29, 0, 1.65, 2.29, 0x4d4740)
  level(yard, 2)
  for (const z of [-19.65, -19.35, -18.95, -15.99, -15.68]) {
    const height = 0.19 + Math.sin(z * 30) * 0.036
    front.drum(z, 0.346, 0.689, 0.058, height, 0x714026, 6, 0.05)
    front.drum(z, 0.346 + height, 0.689, 0.054, 0.04, 0xf5ebca, 6, 0.04)
  }
  for (const z of [-18.78, -16.88, -14.98]) {
    front.rod([z, 2.38, 0.88], [z, 2.05, 0.88], 0.017, iron)
    front.drum(z, 1.9, 0.88, 0.154, 0.156, 0x98603c, 8, 0.053)
    face(yard.bulbs, 3, 14.31).drum(z, 1.838, 0.88, 0.064, 0.091, canvas, 6)
  }
  // Slim horizontal casements wrap around the service wing.
  for (let i = 0; i < 5; i++) {
    const u = 17.88 + i * 2.35
    for (const z of [-34.23, -10.835]) {
      t.box(u, 1.68, z, 1.32, 1.61, 0.14, enamel)
      glass.panel(u, 1.68, z + (z < -20 ? -0.116 : 0.116), 1.11, 1.41, 0x374443)
      t.box(u, 1.58, z, 1.23, 0.078, 0.32, pale)
      t.box(u, 0.856, z, 1.42, 0.105, 0.48, 0xb7b0a1)
    }
  }
  contact(shade, 1, -17.55, 36, 14)
  contact(shade, 22, -22, 19, 28)
  // Small glazed roof monitor on the rear wing.
  t.box(21.54, 4.36, -20.74, 4.9, 0.51, 6.45, 0x788e89)
  for (const z of [-23, -21, -19]) t.box(21.54, 4.64, z, 5.09, 0.096, 0.097, pale)
}

/** Alternating canvas gores and a separate scalloped valance. */
function parasol(f: Frame, x: number, z: number, r: number, accent: number) {
  const u = f.shift(x, f.floor(x, z), z)
  u.drum(0, -0.17, 0, 0.056, 3.72, pale, 6, 0.034)
  u.drum(0, 0, 0, 0.27, 0.17, iron, 8)
  const p = (j: number, w: number, h: number) =>
    u.p(w * Math.sin((j * tau) / 10), h, w * Math.cos((j * tau) / 10))
  for (let j = 0; j < 10; j++) {
    const color = j % 2 ? canvas : accent,
      a = p(j, r, 2.49),
      b = p(j + 1, r, 2.49)
    const c = p(j + 1, 0.32 * r, 2.97),
      d = p(j, 0.32 * r, 2.97)
    f.block.quad(a, b, c, d, color, undefined, 0.89)
    f.block.tri(d, c, p(0, 0, 3.6), color)
    const left = p(j, r, 2.35),
      right = p(j + 1, r, 2.35)
    f.block.quad(left, right, b, a, color, undefined, 0.74)
    f.block.tri(left, p(j + 0.5, r * 0.95, 2.26), right, color)
  }
}

function seating(yard: Yard, x: number, z: number, k: number) {
  const { trim: t, shade } = yard
  const y = t.floor(x, z)
  const a = t.shift(x, y, z, 0.04 * Math.sin(k * 17))
  level(yard, 2)
  a.box(0, 0.78, 0, 2.31, 0.104, 0.76, k % 2 ? timber : 0xd59956)
  for (const s of [-1, 1]) a.box(0, 0.449, s * 0.69, 2.31, 0.086, 0.286, 0xc17b42)
  for (const u of [-0.87, 0.87]) {
    const foot = a.floor(u, 0) - 0.07
    a.box(u, (0.756 + foot) / 2, 0, 0.073, 0.756 - foot, 0.145, enamel)
    a.box(u, 0.39, 0, 0.092, 0.081, 1.5, enamel)
  }
  contact(shade, x, z, 3.4, 2.43)
  for (const u of [-0.87, 0.87])
    for (const s of [-1, 1]) {
      a.rod([u, a.floor(u, s * 0.74) - 0.07, s * 0.74], [u, 0.39, s * 0.68], 0.044, enamel)
      a.rod([u, 0.12, s * 0.57], [u, 0.71, s * 0.1], 0.035, enamel)
    }
  if (k % 3 === 0) {
    // One drink each, a folded route card and a red cap left on the bench.
    for (const s of [-1, 1]) {
      a.drum(0.31 * s, 0.839, 0.14 * s, 0.048, 0.193, 0xe29d3c, 6, 0.066)
      a.drum(0.31 * s, 1.026, 0.14 * s, 0.066, 0.029, 0xffe6c6, 6)
    }
    a.shift(0.67, 0.85, -0.04, 0.22).box(0, 0, 0, 0.42, 0.015, 0.29, 0xe7dcb2)
    a.drum(-0.67, 0.49, 0.7, 0.13, 0.102, 0xdd4d2d, 8, 0.066)
    a.box(-0.55, 0.517, 0.7, 0.17, 0.018, 0.14, 0xb73624)
  }
}

function bicycle(t: Frame, color: number) {
  const p = (x: number, k: number, r: number): Point => [
    x + r * Math.cos((k * tau) / 14),
    0.346 + r * Math.sin((k * tau) / 14),
    0,
  ]
  for (const x of [-0.524, 0.524]) {
    for (let i = 0; i < 14; i++) {
      t.rod(p(x, i, 0.332), p(x, i + 1, 0.332), 0.026, 0x242223)
      if (i % 2 === 0) t.rod([x, 0.346, 0], p(x, i, 0.33), 0.006, 0xa6a6a2, 3)
    }
  }
  const rear: Point = [-0.524, 0.346, 0],
    front: Point = [0.524, 0.346, 0],
    bb: Point = [-0.06, 0.301, 0]
  const seat: Point = [-0.223, 0.892, 0],
    stem: Point = [0.394, 0.877, 0]
  for (const [a, b] of [
    [rear, bb],
    [rear, seat],
    [bb, seat],
    [bb, stem],
    [seat, stem],
    [front, stem],
  ])
    t.rod(a, b, 0.029, color)
  t.rod(seat, [-0.27, 1.01, 0], 0.021, iron)
  t.box(-0.27, 1.03, 0, 0.256, 0.064, 0.148, 0x352622)
  t.rod(stem, [0.438, 0.993, 0], 0.025, iron)
  t.rod([0.436, 0.993, -0.26], [0.436, 0.993, 0.26], 0.021, iron)
  t.box(-0.58, 0.578, 0.085, 0.29, 0.319, 0.142, 0xd18c2d)
  t.box(-0.58, 0.733, 0.085, 0.309, 0.062, 0.157, 0x514839)
}

function entrance(yard: Yard) {
  const { trim: t, shade } = yard
  level(yard, 1)
  // A timber threshold between the kiosk and the first row of garden tables.
  const gate = t.shift(-21.38, t.floor(-21.38, -14.85), -14.85, quarter - 0.185)
  for (const x of [-2.46, 2.46]) {
    gate.box(x, 1.41, 0, 0.176, 3.5, 0.19, enamel)
    gate.box(x, 3.24, 0, 0.293, 0.165, 0.31, pale)
    gate.rod([x, 2.21, 0], [0.68 * x, 3, 0], 0.076, enamel)
  }
  gate.box(0, 2.97, 0, 5.49, 0.545, 0.236, timber)
  gate.panel(0, 2.97, 0.146, 5.29, 0.49, white, tile.sign)
  const chalk = t.shift(-23.56, t.floor(-23.56, -10.65), -10.65, 1.035)
  chalk.box(0, 0.692, 0, 1.23, 1.39, 0.14, timber)
  chalk.panel(0, 0.737, 0.094, 1.076, 1.22, white, tile.menu)
  chalk.box(0, 1.69, 0, 2.2, 0.328, 0.106, enamel)
  chalk.panel(0, 1.69, 0.08, 2.17, 0.29, white, tile.arrow)
  for (const s of [-1, 1]) chalk.rod([s * 0.46, -0.17, -0.78], [s * 0.46, 1.36, 0], 0.049, iron)
  level(yard, 2)
  for (const u of [-2.46, 2.46]) {
    const [x, , z] = gate.p(u, 0, 0)
    contact(shade, x, z, 1.26, 1.26)
  }
  contact(shade, -23.56, -10.65, 1.69, 1.42)
  contact(shade, -25.29, -7.39, 0.96, 0.8)
  for (let i = 0; i < 9; i++) {
    const z = -9.56 + 1.69 * i
    const a = t.shift(-20.1, t.floor(-20.1, z), z)
    for (const s of [-1, 1]) a.rod([s * 0.36, -0.16, 0], [s * 0.36, 0.68, 0], 0.039, 0x909a98)
    for (let j = 0; j < 6; j++) {
      const p = (k: number): Point => [
        0.36 * Math.cos((k * Math.PI) / 6),
        0.68 + 0.21 * Math.sin((k * Math.PI) / 6),
        0,
      ]
      a.rod(p(j), p(j + 1), 0.039, 0x909a98)
    }
    if (i === 2 || i === 6) {
      bicycle(a.shift(-0.12, 0.01, 0.15, 0.084), i === 2 ? 0xa73121 : 0x79a795)
      contact(shade, -20.1, z, 2.11, 0.69)
    }
  }
  // Yellow post box mapped by the footpath.
  const box = t.shift(-25.29, t.floor(-25.29, -7.39), -7.39, 1.43)
  box.box(0, 0.45, 0, 0.115, 1.23, 0.14, iron)
  box.box(0, 1.17, 0, 0.73, 0.68, 0.39, 0xf5b92b)
  box.box(0, 1.51, 0, 0.78, 0.062, 0.46, 0xffcb43)
  box.box(0, 1.35, 0.2, 0.485, 0.062, 0.03, iron)
  box.box(0, 1.41, 0.24, 0.601, 0.033, 0.125, 0xf4ba37)
  box.panel(0, 1.112, 0.2, 0.29, 0.205, pale)
}

export function kaisergarten(yard: Yard) {
  restaurant(yard)
  entrance(yard)
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 4; i++) {
      const x = -10.89 - i * 3.65,
        z = -24.62 - j * 4.29
      seating(yard, x, z, i + 4 * j)
      if (j === 1 && i % 2 === 0) {
        level(yard, 1)
        parasol(yard.trim, x + 1.68, z + 0.04, 2.56, 0xf5e2bd)
      }
    }
  for (const [i, z] of [-7.95, -4.41, -0.87, 2.67, 6.21].entries()) {
    seating(yard, -14.64, z, 13 + i)
    if (i % 2 === 0) {
      level(yard, 1)
      parasol(yard.trim, -14.64, z, 1.89, i === 2 ? 0x9d4934 : 0xf9dfb9)
    }
  }
  level(yard, 2)
  // A drooping string of small bulbs on the garden face of the sandstone.
  const t = face(yard.trim, 3, 12.35),
    bulbs = face(yard.bulbs, 3, 12.35)
  for (let i = 0; i < 3; i++) {
    const base = -10 + i * 6.66
    const y = (s: number) => 2.87 - 1.56 * s * (1 - s)
    for (let j = 0; j < 7; j++) {
      const x = base + j * 0.951
      t.rod([x, y(j / 7), 0], [x + 0.952, y((j + 1) / 7), 0], 0.014, iron, 3)
      bulbs.drum(x, y(j / 7) - 0.124, 0, 0.052, 0.109, canvas, 5, 0.029)
    }
  }
}
