import { bollard, buoy, enamel, ivory, orange, rail, rubber, steel, teak } from '../riverlife/fittings'
import { type Builder, type Vec, rounded } from '../riverlife/geometry'
import { apron, deck, hinge } from './crossing'

export const navy = 0x143964,
  scarlet = 0xb72927,
  cream = 0xf5ebd3,
  yellow = 0xf4b638
const wet = 0x38504e,
  blue = 0x286e9b,
  copper = 0x814333
const upper = deck + 3.06
const sides = [-1, 1]
export const waterline = rounded(-hinge, hinge, 5.46, 1.43)

// Vector strokes on the two enamel nameboards. The upright leans forward.
function nameboard(b: Builder, side: number) {
  const x = side * 5.451
  b.box(x, 1.69, -5.7, 0.05, 0.67, 4.77, copper)
  if (b.detail < 2) return
  // Grid positions of the M, I, C, H, A, E, L and numerals.
  const strokes = [
    '0600234046',
    '0040 2026 0646',
    '40000646',
    '0006 0343 4046',
    '062046 1333',
    '40000646 0333',
    '000646',
    '062046 1333',
    '',
    '0040 2026 0646',
    '0040 2026 0646',
  ]
  for (const [i, glyph] of strokes.entries()) {
    const p = (u: number, v: number): Vec => [
      x + side * 0.033,
      1.91 - v * 0.071,
      -5.7 - side * ((i - 5) * 0.392 + (u - 2) * 0.067 + (3 - v) * 0.012),
    ]
    for (const run of glyph.split(' '))
      for (let j = 2; j < run.length; j += 2) {
        b.beam(p(+run[j - 2], +run[j - 1]), p(+run[j], +run[j + 1]), 0.033, ivory)
      }
  }
}

/** Layered cobalt and turquoise breakers, painted directly on the bulwark. */
function waves(b: Builder, side: number) {
  if (!b.detail) return
  const segments = b.detail === 2 ? 12 : 5
  for (let k = 0; k < 8; k++) {
    for (let i = 0; i < segments; i++) {
      const strip = (j: number, layer: number): Vec => {
        const t = j / segments,
          z = side * (-12.8 + (k + t) * 3.2)
        const swell = Math.pow(Math.sin(Math.PI * t), 2) * (0.6 + 0.25 * Math.sin(k * 2))
        return [
          side * 5.442,
          1.037 + (layer === 0 ? 0 : 0.14 + swell * (1.24 - layer * 0.27)),
          z + side * swell * 0.42,
        ]
      }
      for (const [n, c] of [blue, 0x5698b0, navy].entries()) {
        const base = n === 2 ? 0 : n + 2
        b.quad(strip(i + 1, base), strip(i, base), strip(i, n + 1), strip(i + 1, n + 1), c)
      }
    }
  }
  nameboard(b, side)
}

function stairs(b: Builder, x: number, z: number, dir: number) {
  const p = (side: number, y: number, t: number): Vec => [
    x + side * 0.65,
    deck + 3.06 * t + y,
    z + dir * 3.35 * t,
  ]
  for (const side of sides) {
    b.beam(p(side, -0.18, 0), p(side, -0.18, 1), 0.18, cream)
    b.beam(p(side, 1, 0), p(side, 1, 1), 0.065, navy)
    if (b.detail) {
      b.beam(p(side, 0.52, 0), p(side, 0.52, 1), 0.039, steel)
      for (const t of [0, 0.5, 1]) b.beam(p(side, 0, t), p(side, 1, t), 0.044, enamel)
    }
  }
  if (b.detail === 2) {
    for (let j = 1; j <= 16; j++) {
      b.box(x, deck + (3.06 * j) / 16 - 0.075, z + (dir * 3.35 * (j - 0.5)) / 16, 1.33, 0.16, 0.22, wet)
    }
  } else {
    b.quad(p(-dir, 0, 0), p(-dir, 0, 1), p(dir, 0, 1), p(dir, 0, 0), wet)
  }
}

function saloon(b: Builder, side: number) {
  const x = side * 4.28
  b.box(x, (deck + upper) / 2, -5.6, 1.99, 3.05, 9.4, cream)
  b.box(x, (deck + upper) / 2, 6, 1.99, 3.05, 7.8, cream)
  b.box(x, upper - 0.07, 0, 2.24, 0.17, 20.15, ivory)
  for (const dir of sides) {
    stairs(b, x, dir * 13.4, -dir)
    rail(
      b,
      [
        [x + dir * 0.99, upper, -10],
        [x + dir * 0.99, upper, 10],
      ],
      1.07,
      navy,
    )
    const a = x + dir * 1.004
    for (let j = 0; j < 6; j++) {
      const lo = -9.96 + j * 1.46,
        hi = lo + 1.26
      if (b.detail) b.box(a, 2.996, (lo + hi) / 2, 0.027, 1.45, 1.33, steel)
      const pane = (z: number, h: number): Vec => [a + dir * 0.021, h, z]
      const l = dir > 0 ? hi : lo,
        r = dir > 0 ? lo : hi
      b.pane(
        pane(l, 2.33),
        pane(r, 2.33),
        pane(r, 3.66),
        pane(l, 3.66),
        j % 3 === 0 ? 0x274445 : 0x38565c,
        [0.32, 0.58, 0.54, 0.12, 0.44, 0.47][j],
      )
    }
    for (const z of [3.1, 8.84]) {
      b.box(a, 2.31, z, 0.04, 2.34, 0.9, teak)
      b.box(a + dir * 0.035, 2.79, z, 0.04, 0.94, 0.64, 0x2d4346, z < 5 ? 0.23 : 0.12)
      if (b.detail === 2) b.box(a + dir * 0.071, 2.13, z + 0.3, 0.07, 0.057, 0.21, steel)
    }
    if (!b.detail) continue
    for (const [i, c] of [navy, ivory, blue, cream].entries()) {
      const z = 4.37 + i * 0.94
      b.box(a, 2.85, z, 0.055, 1.21, 0.82, c)
      if (b.detail === 2)
        for (let j = 0; j < 4; j++)
          b.box(a + dir * 0.034, 3.28 - j * 0.16, z, 0.012, 0.056, 0.6, i % 2 ? navy : ivory)
    }
  }
  if (side === 1) stairs(b, x, 2.31, -1)
  for (const z of [-7.3, -4.9, -2.5, 1.2, 8.5]) {
    const box = x + side * 0.68
    if (b.detail) {
      b.box(box, upper + 0.35, z, 0.51, 0.68, 1.7, ivory)
      b.box(box, upper + 0.76, z, 0.59, 0.14, 1.77, z < 0 ? teak : scarlet)
    }
    if (z === -7.3 || z === 8.5) buoy(b, x + side * 1.135, upper + 0.54, z)
  }
}

function bridge(b: Builder) {
  const x = 3.64,
    z = 5.56
  b.box(x, upper + 0.5, z, 2.99, 1.03, 4.02, cream)
  b.box(x, upper + 1.03, z, 3.2, 0.12, 4.15, navy)
  // Outward raked glazing on all four faces of the offset wheelhouse.
  const p = (i: number, top: number): Vec => {
    const a = i % 4 >= 2 ? 1 : -1,
      c = i === 1 || i === 2 ? 1 : -1
    return [x + a * (1.54 + top * 0.34), upper + 1.08 + top * 1.47, z + c * (2.02 + top * 0.45)]
  }
  for (let i = 0; i < 4; i++) {
    const at = (t: number, h: number): Vec => {
      const a = p(i, h),
        d = p((i + 1) % 4, h)
      return [a[0] + t * (d[0] - a[0]), a[1], a[2] + t * (d[2] - a[2])]
    }
    const n = i % 2 ? 3 : 4
    for (let j = 0; j < n; j++) {
      const a = j / n,
        c = (j + 1) / n
      b.pane(
        at(c, 0),
        at(a, 0),
        at(a, 1),
        at(c, 1),
        j % 2 ? 0x254244 : 0x37585e,
        i === 2 ? 0.117 : 0.042,
      )
      b.beam(at(a, 0), at(a, 1), j === 0 ? 0.105 : 0.048, j === 0 ? cream : rubber)
    }
  }
  b.box(x, upper + 2.56, z, 3.98, 0.14, 5.29, ivory)
  b.box(x, upper + 2.73, z, 4.06, 0.24, 5.37, scarlet)
  const h = upper + 2.9
  if (!b.detail) {
    b.box(x, h + 1.5, z, 0.28, 3, 0.28, navy)
    return
  }
  for (const side of sides) {
    b.beam([x + side * 0.45, h - 0.09, z], [x + side * 0.22, h + 2.93, z], 0.086, navy)
    b.beam([x, h + 2.62, z], [x, h, z + side * 2.35], 0.018, steel)
    b.box(x + side * 1.89, h, z, 0.23, 0.22, 0.46, side > 0 ? scarlet : 0x008850)
    if (b.detail === 2) {
      for (let j = 0; j < 7; j++) {
        const a: Vec = [x, h + 2.41 - j * 0.3, z + side * (0.18 + j * 0.27)]
        const c: Vec = [x, a[1] - 0.21, a[2] + side * 0.19]
        const d: Vec = [x + 0.09, a[1] - 0.42, a[2] - 0.1 * side]
        const color = [ivory, navy, scarlet, yellow][j % 4]
        b.quad(a, c, d, d, color)
        b.quad(c, a, d, d, color)
      }
    }
  }
  for (let i = 0; i < 5; i++) b.box(x, h + 0.37 + 0.58 * i, z, 0.84 - 0.087 * i, 0.063, 0.17, navy)
  b.box(x, h + 2.95, z, 0.58, 0.29, 0.45, enamel)
  b.beam([x, h, z - 0.95], [x - 0.2, h + 2.47, z - 1.08], 0.034, rubber)
}

/** 33 m hull between the hinges. Local +Z points towards Kaiserswerth. */
export function ship(b: Builder) {
  const plan = waterline
  b.band(plan, -1.05, 0.17, 0.89, 0.979, scarlet)
  b.band(plan, 0.17, 0.81, 0.979, 1, navy)
  b.band(plan, 0.81, 1.02, 1.01, 1.01, rubber)
  b.band(plan, 1.02, deck, 1, 0.993, cream)
  b.deck(plan, deck, 0x727975, 0.994)
  if (b.detail) b.band(plan, 0.32, 0.386, 0.991, 0.993, enamel)
  for (const side of sides) {
    b.box(side * 5.32, 1.548, 0, 0.2, 1.06, 26, cream)
    b.box(side * 5.32, 2.08, 0, 0.23, 0.086, 26.2, navy)
    b.box(side * 2.34, deck + 0.01, 0, 0.113, 0.021, 32.96, yellow)
    b.box(side * 3.21, deck + 0.028, 0, 0.09, 0.051, 26, enamel)
    waves(b, side)
    saloon(b, side)
    for (const dir of sides) {
      const z = dir * 14.77
      b.box(side * 4.6, 1.54, z, 0.14, 0.95, 3.38, cream)
      b.box(side * 4.6, 2.03, z, 0.19, 0.085, 3.51, navy)
      b.box(side * 3.74, 1.59, dir * 16.1, 0.14, 1.1, 0.2, scarlet)
      if (!b.detail) continue
      bollard(b, side * 4.07, deck, z, rubber)
      b.beam([side * 4.55, 2, z], [side * 4.55, 3.39, z], 0.055, ivory)
      b.beam([side * 4.55, 3.39, z], [side * 4.06, 3.39, z], 0.05, ivory)
      b.box(side * 4.06, 3.29, z, 0.32, 0.15, 0.28, steel)
      b.box(side * 4.06, 3.19, z, 0.3, 0.06, 0.24, 0xffefb5)
      b.box(side * 3.98, deck + 0.28, dir * 15.61, 0.46, 0.54, 0.79, navy)
      buoy(b, side * 4.77, 1.61, z)
    }
    if (!b.detail) continue
    // Twin flukes, stocks and a small hawse at each rubbing strake.
    const tip: Vec = [side * 5.56, 0.31, 7.36]
    b.beam(tip, [side * 5.56, 0.96, 7.36], 0.067, steel, 6)
    for (const k of sides) {
      const fluke: Vec = [side * 5.56, 0.74, 7.36 + k * 0.44]
      b.beam(tip, fluke, 0.125, steel)
      b.beam([side * 5.56, 0.92, 7.36], [side * 5.56, 0.92, 7.36 + k * 0.26], 0.052, steel)
    }
    const pole = side === 1 ? -8.7 : -2.7
    b.beam([side * 4.27, upper, pole], [side * 4.27, 9.14, pole], 0.046, steel)
    b.box(3.35 * side, 2.01, -0.54, 0.21, 1.36, 0.41, scarlet)
    if (b.detail === 2)
      for (let i = 0; i < 8; i++) {
        b.box(side * 1.16, deck + 0.013, -14 + i * 4, 0.065, 0.019, 2.34, 0x586165)
        b.box(side * 2.99, deck + 0.015, -14 + i * 4, 0.29, 0.02, 0.46, steel)
      }
  }
  bridge(b)
  if (b.detail) {
    for (const [side, z, shirt, skin, hair] of [
      [-1, -6.27, orange, 0xc17f57, 0x56372c],
      [-1, -3.69, blue, 0xa56647, rubber],
      [-1, -0.28, cream, 0xe5b78d, 0x896148],
      [-1, 2.4, scarlet, 0xd78f66, navy],
      [1, -6.04, navy, 0xb36748, rubber],
      [1, -3.56, orange, 0xd89a71, 0x80522d],
      [1, -1.37, blue, 0xe3aa83, 0x654130],
    ]) {
      const p = (u: number, h: number, v: number): Vec => [side * (4.68 + u), upper + h, z + v]
      b.beam(p(0, 0.86, 0), p(0.076, 1.42, 0), 0.206, shirt, 6)
      b.beam(p(0.112, 1.43, 0), p(0.136, 1.64, 0), 0.135, skin, 7)
      b.beam(p(0.127, 1.59, 0), p(0.116, 1.727, 0), 0.142, hair, 7)
      for (const s of sides) {
        b.beam(p(0, 0.95, s * 0.094), p(-0.05 * s, 0.07, s * 0.138), 0.104, navy)
        const elbow = p(0.309, 1.125, s * 0.235)
        b.beam(p(0.054, 1.36, s * 0.172), elbow, 0.092, shirt)
        b.beam(elbow, p(0.584, 1.115, s * 0.163), 0.072, skin)
        if (b.detail === 2) b.box(...p(0.04 - 0.05 * s, 0.065, s * 0.138), 0.28, 0.116, 0.14, rubber)
      }
    }
  }
}

/** Both apron meshes share this geometry. The top plane passes through the pivot. */
export function ramp(b: Builder) {
  b.box(0, -0.085, apron / 2, 7.4, 0.17, apron, 0x6a726f)
  for (const s of sides) {
    const x = s * 3.66
    b.box(x, -0.1, 2.74, 0.19, 0.34, 5.47, navy)
    b.box(s * 2.34, 0.01, 2.74, 0.12, 0.02, 5.47, yellow)
    const wall = (j: number, h: number): Vec => [
      x + j * 0.084,
      h === 0 ? 0 : h === 1 ? 0.96 : 0.17,
      h === 2 ? apron : 0,
    ]
    for (const k of sides) {
      const a = wall(k, 0),
        d = wall(k, 1),
        e = wall(k, 2),
        f: Vec = [a[0], 0, apron]
      if (k > 0) b.quad(f, a, d, e, cream)
      else b.quad(a, f, e, d, cream)
    }
    b.beam(wall(0, 1), wall(0, 2), 0.094, navy)
    if (!b.detail) continue
    b.beam([x - s * 0.19, -0.05, 0], [x + s * 0.21, -0.05, 0], 0.17, rubber, 8)
    b.beam([x + s * 0.21, -0.05, 0], [x + s * 0.24, -0.05, 0], 0.118, steel, 8)
    for (const z of [0.3, 1.76, 3.34, 4.8])
      b.box(x, 0.45 - 0.072 * z, z, 0.215, 0.91 - 0.143 * z, 0.096, steel)
    for (const d of [1.32, 2.74]) b.box(s * d, -0.21, 2.63, 0.18, 0.18, 5.21, rubber)
  }
  b.box(0, 0.018, 5.36, 7.23, 0.04, 0.26, yellow)
  if (b.detail === 2) for (let i = 1; i < 24; i++) b.box(0, 0.008, i * 0.217, 7.21, 0.018, 0.036, steel)
}

export function barrier(b: Builder) {
  b.box(1.82, 0, 0, 3.64, 0.134, 0.107, ivory)
  for (let i = 0; i < 4; i++) b.box(0.4 + i * 0.91, 0, 0, 0.47, 0.141, 0.116, scarlet)
  b.beam([0, 0.42, 0], [1.16, 0.086, 0], 0.035, scarlet)
  b.box(0, 0.17, 0, 0.11, 0.59, 0.121, scarlet)
}
