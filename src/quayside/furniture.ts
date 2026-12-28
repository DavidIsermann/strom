import type { Builder, Vec } from '../riverlife/geometry'
import { seeded } from '../world/path'

const frame = 0x465155,
  wood = 0xa6643f,
  edge = 0x693b29,
  brass = 0xc19d62,
  porcelain = 0xf6edd9

/** A turned profile shared by terracotta, crockery and glasses. */
export function turned(b: Builder, x: number, z: number, rings: number[][], n: number) {
  function ring(i: number, [y, r]: number[]): Vec {
    const a = (2 * Math.PI * i) / n
    return [x + r * Math.sin(a), y, z + r * Math.cos(a)]
  }
  for (let k = 1; k < rings.length; k++) {
    const a = rings[k - 1],
      c = rings[k]
    for (let i = 0; i < n; i++)
      b.quad(ring(i, a), ring(i + 1, a), ring(i + 1, c), ring(i, c), c[2], 0.72, 1)
  }
}

function drinks(b: Builder, h: number) {
  for (const s of [-1, 1]) {
    const x = s * 0.32,
      z = s * 0.16
    b.box(x, h + 0.004, z, 0.12, 0.008, 0.12, porcelain)
    turned(
      b,
      x,
      z,
      [
        [h + 0.008, 0.035],
        [h + 0.024, 0.035, 0xd3c6b7],
        [h + 0.139, 0.041, s < 0 ? 0x9c4614 : 0xcb7c25],
        [h + 0.162, 0.041, porcelain],
        [h + 0.162, 0, porcelain],
      ],
      7,
    )
  }
  b.beam([0.08, h, -0.14], [0.08, h + 0.17, -0.14], 0.053, 0x405e4e, 7)
  b.beam([0.08, h + 0.17, -0.14], [0.08, h + 0.258, -0.14], 0.023, 0x768255, 7)
  b.beam([0.08, h + 0.254, -0.14], [0.08, h + 0.277, -0.14], 0.025, brass, 7)
  b.box(0.08, h + 0.09, -0.14, 0.097, 0.068, 0.097, 0xefe1ba)
}

/** The seat surface is 46 cm above the paving, matching the pedestrian rig. */
export function bistro(b: Builder) {
  const close = b.detail === 2
  if (close) {
    for (let i = -2; i <= 2; i++) b.box(0, 0.744, i * 0.155, 1.14, 0.055, 0.15, i % 2 ? wood : 0xb9784a)
    b.box(0, 0.698, 0, 1.08, 0.04, 0.725, edge)
    drinks(b, 0.772)
  } else b.box(0, 0.735, 0, 1.14, 0.075, 0.775, wood)
  b.beam([0, 0.02, 0], [0, 0.713, 0], 0.066, frame)
  b.box(0, 0.018, 0, 0.207, 0.036, 0.61, frame)
  for (const s of [-1, 1]) {
    const x = s * 0.96
    b.box(x, 0.433, 0, 0.435, 0.054, 0.465, 0x996342)
    if (close) {
      for (const z of [-0.202, 0.202]) {
        b.beam([x + s * 0.21, 0, z], [x + s * 0.167, 0.43, z], 0.024, frame)
        b.beam([x - s * 0.21, 0, z], [x - s * 0.167, 0.43, z], 0.024, frame)
        b.beam([x + s * 0.167, 0.43, z], [x + s * 0.265, 0.896, z], 0.025, frame)
        b.beam([x + s * 0.179, 0.186, z], [x - s * 0.179, 0.186, z], 0.014, frame)
      }
      for (let j = 0; j < 4; j++)
        b.box(
          x + s * (0.218 + j * 0.014),
          0.63 + j * 0.075,
          0,
          0.046,
          0.061,
          0.438,
          j % 2 ? wood : 0xbb804f,
        )
    } else {
      b.box(x + s * 0.235, 0.678, 0, 0.043, 0.436, 0.445, wood)
      for (const z of [-0.18, 0.18]) b.box(x, 0.21, z, 0.05, 0.42, 0.048, frame)
    }
  }
}

/** Tall trestles with galvanised square stools on the terrace perimeter. */
export function trestle(b: Builder) {
  b.box(0, 1.06, 0, 1.24, 0.066, 0.72, wood)
  for (const z of [-0.29, 0.29]) {
    for (const s of [-1, 1]) b.beam([s * 0.53, 0, z], [s * 0.36, 1.04, z], 0.059, edge)
  }
  if (b.detail === 1) return
  b.box(0, 0.19, 0, 1.06, 0.052, 0.06, brass)
  b.box(0, 1.096, 0, 1.255, 0.008, 0.27, 0x59744a)
  drinks(b, 1.101)
  for (const s of [-1, 1]) {
    const x = s * 0.898,
      iron = 0x929e9d
    b.box(x, 0.745, 0, 0.34, 0.048, 0.34, 0x3e4749)
    for (const z of [-0.145, 0.145]) {
      for (const w of [-1, 1])
        b.beam([x + w * 0.184, 0, z * 1.23], [x + w * 0.135, 0.72, z], 0.025, iron)
      b.box(x, 0.24, z * 1.15, 0.355, 0.028, 0.03, iron)
      b.box(x + Math.sign(z) * 0.165, 0.24, 0, 0.03, 0.028, 0.36, iron)
    }
  }
}

function tub(b: Builder) {
  const clay = 0xb36943
  turned(
    b,
    0,
    0,
    [
      [0, 0.221],
      [0.065, 0.228, 0x784c38],
      [0.53, 0.327, clay],
      [0.53, 0.352, 0x8e5032],
      [0.605, 0.352, 0xc17b4e],
      [0.605, 0.308, 0xd49465],
      [0.575, 0.306, clay],
      [0.575, 0, 0x35261f],
    ],
    b.detail === 2 ? 12 : 7,
  )
}

function leaf(
  b: Builder,
  x: number,
  y: number,
  z: number,
  a: number,
  length: number,
  rise: number,
  width: number,
  paint: number,
) {
  const dx = Math.cos(a),
    dz = Math.sin(a)
  const point = (t: number, h: number, w: number): Vec => [
    x + dx * t * length - dz * w * width,
    y + h,
    z + dz * t * length + dx * w * width,
  ]
  const root = point(0, 0, 0),
    tip = point(1, rise, 0)
  const ridge = point(0.49, rise * 0.55 + length * 0.31, 0)
  for (const side of [-1, 1])
    b.quad(root, point(0.45, rise * 0.53 + length * 0.22, side), tip, ridge, paint, 0.47, 1.18)
}

export function palm(b: Builder) {
  tub(b)
  const rng = seeded(238)
  turned(
    b,
    0,
    0,
    [
      [0.54, 0.08],
      [1.44, 0.063, 0x795334],
      [1.67, 0.118, 0x886a39],
    ],
    7,
  )
  if (b.detail === 2)
    for (let j = 0; j < 9; j++) {
      const y = 1 + j * 0.071
      turned(
        b,
        0,
        0,
        [
          [y, 0.089],
          [y + 0.048, 0.097, 0x95764c],
        ],
        6,
      )
    }
  for (let j = 0; j < (b.detail === 2 ? 32 : 12); j++) {
    const a = j * 2.4,
      rise = 0.94 * rng() - 0.31
    const l = 0.47 + rng() * 0.39 - Math.max(0, rise) * 0.53
    const shade = [0x697f32, 0x91a638, 0x4f742f, 0x385827][j % 4]
    const x = 0.29 * l * Math.cos(a),
      z = 0.29 * l * Math.sin(a)
    if (b.detail === 2) {
      b.beam([0, 1.58, 0], [x, 1.72 + rise * 0.42, z], 0.013, shade, 3)
      for (const f of [-1, 0, 1])
        leaf(b, x, 1.72 + rise * 0.42, z, a + f * 0.23, l * 0.75, rise - 0.14, 0.056, shade)
    } else leaf(b, 0, 1.6, 0, a, l, rise, 0.17, shade)
  }
  if (b.detail === 2)
    for (let j = 0; j < 14; j++)
      leaf(b, 0, 0.57, 0, j * 2.4, 0.29 + rng() * 0.12, rng() * 0.25, 0.069, 0x718033)
}

export function geraniums(b: Builder) {
  tub(b)
  const rng = seeded(607)
  for (let j = 0; j < (b.detail === 2 ? 42 : 16); j++) {
    const a = j * 2.4,
      r = rng() * 0.27,
      h = 0.36 - r + rng() * 0.24
    const x = r * Math.cos(a),
      z = r * Math.sin(a)
    leaf(b, x, 0.56, z, a, 0.23 + rng() * 0.11, h - 0.23, 0.094, j % 2 ? 0x4b672f : 0x758e35)
    if (j % 3 !== 0) continue
    b.beam([x, 0.57, z], [x * 1.22, 0.57 + h, z * 1.22], 0.011, 0x4e6636, 3)
    const color = [0xe05449, 0xd23242, 0xffdbbf, 0xe68867][j % 4]
    turned(
      b,
      x * 1.22,
      z * 1.22,
      [
        [0.52 + h, 0.012],
        [0.573 + h, 0.071, color],
        [0.63 + h, 0, color],
      ],
      5,
    )
  }
}

export function flowerBox(b: Builder) {
  b.box(0, 0.121, 0, 0.39, 0.244, 1.67, 0x40504b)
  b.box(0, 0.235, 0, 0.445, 0.066, 1.74, 0x577065)
  const rng = seeded(456)
  for (let k = 0; k < 8; k++) {
    const z = -0.73 + k * 0.207
    for (let i = 0; i < (b.detail === 2 ? 9 : 4); i++) {
      const a = i * 2.39 + k * 1.6
      leaf(b, 0, 0.26, z, a, 0.23 + 0.24 * rng(), 0.37 * rng() - 0.1, 0.109, i % 2 ? 0x344c29 : 0x5e7933)
    }
    const h = 0.41 + 0.15 * rng()
    const c = k % 3 === 0 ? 0xffd0b1 : 0xdd3c50
    turned(
      b,
      -0.159,
      z,
      [
        [h - 0.154, 0.031],
        [h - 0.054, 0.115, c],
        [h, 0, c],
      ],
      5,
    )
  }
}
