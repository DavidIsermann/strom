import { type Frame, white } from '../am-strom/mesh'
import { bin, iron, racks, zinc } from '../am-strom/street'
import { roadster } from './roadster'
import { signs } from './print'
import { basalt, ivory, pennant, red, type Site } from './site'

const claret = 0x82212b
const brass = 0xcb9b61

function bottle(f: Frame, x: number, y: number, z: number, green = false) {
  const color = green ? 0x2a503a : 0x60351f
  f.drum(x, y, z, 0.035, 0.153, color, 7)
  f.drum(x, y + 0.153, z, 0.035, 0.036, color, 7, 0.017)
  f.drum(x, y + 0.189, z, 0.017, 0.068, color, 7)
  f.drum(x, y + 0.042, z, 0.036, 0.083, green ? ivory : 0xd08b37, 7)
  f.drum(x, y + 0.251, z, 0.02, 0.012, brass, 7)
}

function awning(f: Frame, w: number, reach: number) {
  const b = f.block
  const p = (u: number, v: number, t = 1) => f.p(u, 2.77 - 0.28 * t + v, t * reach)
  b.level = 0
  b.quad(p(-w, 0), p(w, 0), p(w, 0, 0), p(-w, 0, 0), claret)
  f.rod([-w, 2.49, reach], [w, 2.49, reach], 0.034, iron, 6)
  for (const s of [-1, 1]) f.rod([s * (w - 0.12), 2.21, 0], [s * (w - 0.12), 2.49, reach], 0.024, zinc)
  b.level = 1
  for (let i = 0; i < 16; i++) {
    const x = (j: number) => w * ((2 * (i + j)) / 16 - 1)
    const edge = (j: number) => p(x(j), -0.14 - 0.063 * Math.sin(j * Math.PI))
    for (let j = 0; j < 4; j++) {
      const a = j / 4,
        c = (j + 1) / 4
      b.quad(edge(a), edge(c), p(x(c), 0), p(x(a), 0), 0xa12e39, undefined, 0.8)
      b.level = 2
      b.rod(edge(a), edge(c), 0.009, ivory, 3)
      b.level = 1
    }
  }
  b.level = 0
}

/** Street-facing hatch with a recessed counter. The narrow end has its own awning. */
function hut(f: Frame) {
  const b = f.block
  f.box(0, 1.31, -0.42, 3.8, 2.62, 1.89, ivory)
  f.box(0, 1.22, 0.54, 3.36, 2.43, 0.04, 0x362925)
  f.box(0, 0.485, 0.945, 3.78, 0.97, 0.85, red)
  f.box(0, 0.092, 0, 3.84, 0.184, 2.78, claret)
  for (const s of [-1, 1]) {
    f.box(s * 1.697, 1.38, 0.96, 0.4, 2.43, 0.86, ivory)
    f.box(s * 1.501, 1.52, 1.37, 0.078, 1.18, 0.084, red)
  }
  f.box(0, 2.35, 0.96, 3.8, 0.61, 0.88, red)
  f.box(0, 2.72, 0, 4.14, 0.28, 3.15, red)
  f.box(0, 2.579, 0, 4.17, 0.064, 3.17, ivory)
  f.box(0, 2.889, 0, 4.23, 0.093, 3.25, iron)
  f.box(0, 2.972, 0, 4.18, 0.083, 3.19, zinc)
  f.box(0, 1.005, 1.16, 3.4, 0.085, 1.09, 0xb0875a)
  f.box(0, 1.011, 1.704, 3.44, 0.072, 0.054, ivory)
  f.box(0, 2.198, 1.434, 2.97, 0.378, 0.096, iron)
  f.panel(0, 2.198, 1.49, 2.925, 0.343, white, signs.drinks)
  f.box(-0.09, 3.325, 1.345, 3.14, 0.65, 0.14, iron)
  f.panel(-0.09, 3.325, 1.419, 3.09, 0.596, white, signs.kiosk)
  f.box(-1.91, 3.37, 1.32, 0.43, 0.86, 0.43, red)
  f.box(-1.91, 3.903, 1.32, 0.55, 0.416, 0.55, ivory)
  f.panel(-1.91, 3.903, 1.604, 0.546, 0.268, white, signs.imbiss)
  const side = f.shift(-1.906, 0, 0, Math.PI / 2)
  side.panel(0, 1.43, 0, 1.64, 1.32, white, signs.counter)
  side.panel(1.32, 3.9, 0.286, 0.52, 0.264, white, signs.imbiss)
  awning(side, 1.56, 0.94)
  awning(f.shift(0, 0, 1.55), 2.065, 0.76)
  pennant(f.shift(1.11, 2.995, -0.51, 1.2), 2.23, 0.99, 0.69, [red, ivory])
  pennant(f.shift(0.16, 2.995, -0.56, 0.99), 2.55, 1.05, 0.7, [ivory, red, ivory])
  b.level = 1
  f.panel(0, 1.55, 0.575, 2.98, 0.97, white, signs.counter)
  f.box(0.92, 1.533, 1.07, 0.77, 1.01, 0.71, 0xdedbc9)
  f.panel(0.92, 1.533, 1.432, 0.66, 0.89, white, signs.counter)
  f.box(-0.89, 1.079, 1.34, 0.86, 0.063, 0.49, zinc)
  f.box(-0.89, 1.41, 1.34, 0.86, 0.04, 0.49, 0xe5dcc4)
  f.box(-0.89, 1.377, 1.54, 0.8, 0.034, 0.05, 0xffcf80)
  for (const x of [-1.27, -0.51]) f.box(x, 1.24, 1.55, 0.022, 0.32, 0.021, ivory)
  f.panel(-1.691, 1.532, 1.395, 0.35, 0.76, white, signs.menu)
  f.panel(-1.688, 2.118, 1.41, 0.268, 0.268, white, signs.number)
  for (const s of [-1, 1]) {
    f.box(s * 1.886, 1.48, 1.396, 0.037, 2.16, 0.037, claret)
    f.box(s * 1.83, 0.527, 1.378, 0.12, 0.721, 0.04, ivory)
  }
  for (const x of [-0.25, 0.25]) f.drum(x, 1.052, 1.184, 0.053, 0.19, ivory, 8, 0.079)
  f.box(0, 2.039, 1.243, 2.67, 0.04, 0.1, 0xffe6ad)
  side.box(0, 0.524, 0.27, 1.67, 1.048, 0.528, claret)
  side.panel(0, 0.55, 0.54, 1.59, 0.754, white, signs.stickers)
  side.box(0, 1.029, 0.3, 1.735, 0.072, 0.61, ivory)
  b.level = 2
  for (let i = -11; i <= 11; i++) f.box(0.145 * i, 0.56, 1.379, 0.015, 0.712, 0.02, claret)
  for (let i = 0; i < 7; i++) {
    f.rod(
      [-0.59 - 0.101 * i, 1.163, 1.18],
      [-0.59 - 0.101 * i, 1.163, 1.476],
      0.056,
      i % 2 ? 0xd6944d : 0xe9b067,
      7,
    )
    bottle(side, -0.636 + 0.127 * i, 1.068, 0.235, i > 3)
  }
  bottle(f, 0.433, 1.048, 1.545)
  for (const x of [-1.31, 1.31]) {
    f.rod([x, 0.624, 1.378], [x, 0.979, 1.66], 0.028, iron)
    f.box(x, 2.831, 1.593, 0.183, 0.105, 0.06, 0xf5ebd0)
  }
  b.level = 0
}

function table(b: Site, f: Frame) {
  f.drum(0, 0, 0, 0.277, 0.051, iron, 12)
  f.drum(0, 0.048, 0, 0.044, 0.98, zinc, 8)
  f.drum(0, 1.011, 0, 0.397, 0.068, claret, 16)
  f.drum(0, 1.077, 0, 0.395, 0.019, ivory, 16)
  b.level = 2
  f.drum(0, 0.429, 0, 0.176, 0.025, zinc, 10)
  bottle(f, -0.17, 1.096, 0.027)
  bottle(f, 0.194, 1.096, -0.13, true)
  b.level = 0
  b.contact(f, 1.02, 1.02)
  b.person(f, -0.766, 0.132, 1.85)
  b.person(f, 0.815, -0.194, -1.16)
}

export function buedchen(b: Site) {
  // The actual kiosk is on the upper street, behind the line of trees. Keep its
  // chainage and bring the forecourt down between two existing plane trees.
  const foundation = b.at(-677.6, -8.77)
  const threshold = b.route.position(-677.6).y - foundation.origin[1]
  const pad = foundation.plinth(8.54, 8.05, 0x9b9080, Math.max(0.052, threshold + 0.06))
  const f = pad.shift(0.23, 0, -0.887, 0.56)
  const high = pad.origin[1] - b.route.at(-677.6).y
  const steps = Math.max(1, Math.ceil(high / 0.164))
  for (let i = 1; i < steps; i++) {
    const h = (high * i) / steps
    pad.box(0, -h - 0.204, 4.025 + i * 0.31 - 0.155, 8.51, 0.408, 0.314, 0xb8ab96)
  }
  hut(f)
  for (const u of [-0.97, 0.97]) {
    const [x, y, z] = f.p(u, 2.008, 1.28)
    b.lamps.push({ x, y, z })
  }
  b.contact(f, 6.11, 4.59)
  b.person(f, -0.13, 2.167, Math.PI - 0.17)
  b.person(f, -1.28, 2.42, Math.PI - 0.43)
  table(b, pad.shift(2.86, 0, 2.67, 1.05))
  const board = pad.shift(-2.87, 0, 2.495, 0.84)
  for (const x of [-0.348, 0.348])
    for (const s of [-1, 1]) {
      board.rod([x, 0, 0.27 * s], [x, 1.227, 0], 0.035, 0x80432a)
    }
  board.box(0, 1.178, 0, 0.81, 0.077, 0.089, brass)
  b.quad(
    board.p(-0.33, 0.16, 0.249),
    board.p(0.33, 0.16, 0.249),
    board.p(0.33, 1.15, 0.023),
    board.p(-0.33, 1.15, 0.023),
    white,
    signs.menu,
  )
  b.contact(board, 1.15, 0.91)
  // Bottle crates stacked beside the return hatch.
  for (let i = 0; i < 3; i++) {
    const y = 0.274 * i
    f.box(-2.21, y + 0.136, -0.969, 0.411, 0.27, 0.54, i % 2 ? 0x414d47 : 0x963029)
    f.box(-2.21, y + 0.259, -0.969, 0.424, 0.032, 0.554, 0x63282a)
    f.box(-2.21, y + 0.193, -0.69, 0.176, 0.044, 0.016, iron)
  }
  const rack = b.at(-686.7, -9.6, 0.02)
  racks(rack, [0xb25335, 0x2c5e65, 0xa99062])
  bin(b.pavement(685.6, -4.7))
  const gathering = b.pavement(682.98, -5.51)
  b.person(gathering, -0.52, 0, 1.24)
  b.person(gathering, 0.68, 0.129, -1.79)
  b.seat(b.pavement(664.7, -5.2))
  b.seat(b.pavement(695.9, -5.26))
  roadster(b, b.pavement(670.1, -4.93, 0.19), 0x36685d)
  b.walk(722, 647, 3.38)
}
