import { stroll, stand } from './visitors'
import { walk } from './paving'
import { seeded } from '../world/path'
import { type Frame, type Block, tau, white } from './mesh'
import { print } from './print'
import { bed, bin, iron, planter, racks, seat, sign, stone, wood, zinc } from './street'

/** Pleached avenue trees on the park side. The little steel grilles and
 * double stakes sit on the same pad as the trunk. */
function lime(at: Frame, seed: number) {
  const b = at.block
  const rng = seeded(seed)
  const f = at.plinth(1.38, 1.38, stone, 0.033)
  f.box(0, 0.006, 0, 1.19, 0.018, 1.19, iron)
  const trunk = 0x6a5a43
  const h = 3.21 + rng() * 0.61
  f.drum(0, 0.01, 0, 0.115, h, trunk, 7, 0.068)
  for (const s of [-1, 1]) {
    f.drum(0.38 * s, 0, 0, 0.047, 1.93, 0x897458, 6)
    f.rod([0.38 * s, 1.72, 0], [0, 1.76, 0], 0.031, iron)
  }
  b.level = 2
  for (let i = -6; i <= 6; i++) {
    if (i === 0) continue
    f.box(i * 0.086, 0.02, 0, 0.032, 0.016, 1.152, 0x576065)
  }
  b.level = 0
  for (let i = 0; i < 8; i++) {
    const angle = ((i + rng() * 0.33) * tau) / 8
    const branch = f.shift(0, 0, 0, angle)
    const reach = 1.05 + rng() * 0.47
    branch.rod([0, h - 0.71, 0], [reach * 0.74, h + 0.38, 0], 0.059, trunk, 5)
    // Several staggered upright fans per branch, plus a sloping top layer.
    for (let j = 0; j < 7; j++) {
      b.level = j < 4 ? 0 : 1
      const x = j < 2 ? 0.36 : reach * (0.49 + rng() * 0.37)
      const y = h - 0.692 + rng() * 0.585 + (j < 2 ? 0.863 : 0)
      const card = branch.shift(x, y, 0, rng() * Math.PI)
      const r = 0.885 + rng() * 0.422
      const top = 1.13 + rng() * 0.83
      const turn = (rng() - 0.5) * 1.13
      b.quad(
        card.p(-r, 0, 0),
        card.p(r, 0, 0),
        card.p(r + turn, top, 0.615),
        card.p(-r + turn, top, 0.615),
        i % 2 ? 0xb6cda8 : 0xc2c39e,
        print.spray,
        0.57,
      )
    }
    b.level = 0
  }
}

/** A short stretch of the covered pedestrian link towards Stadttor. */
function pergola(b: Block) {
  const f = b.at(1775.2, 8.85).plinth(23.05, 4.14, stone, 0.086)
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 3.65
    for (let j = 0; j < 3; j++) {
      const z = -2.212 - j * 0.3
      const foot = f.floor(x, z)
      const top = (foot * (j + 1)) / 4
      f.box(x, (top + foot - 0.16) / 2, z, 3.646, top - foot + 0.16, 0.299, 0xb7ad9c)
    }
  }
  const green = 0x496360
  for (let j = -3; j <= 3; j++) {
    const x = j * 3.65
    for (const z of [-1.53, 1.53]) {
      f.box(x, 0.169, z, 0.34, 0.338, 0.34, 0x8e8d81)
      f.box(x, 1.61, z, 0.145, 2.89, 0.145, green)
      for (const s of [-1, 1]) f.rod([x, 2.24, z], [x + s * 0.736, 2.93, z], 0.069, green)
    }
    f.box(x, 2.96, 0, 0.146, 0.16, 4.18, green)
    if (j !== 3) {
      const row = f.shift(x + 1.825, 0, 0)
      if (j % 2 === 0) seat(row.shift(0, 0, 1.11, Math.PI), false, j === -2 ? [-0.42, 0.43] : [])
      else bed(row.shift(0, 0, 1.31), 3.12, 0.77, 0.395, true)
      bed(row.shift(0, 0, -1.583), 1.83, 0.641, 0.36)
    }
  }
  for (const z of [-1.53, 1.53]) f.box(0, 3.126, z, 23.18, 0.212, 0.159, green)
  for (let j = -31; j <= 31; j++) f.box(j * 0.365, 3.25, 0, 0.142, 0.135, 4.034, wood)
  // Vines over alternating bays, leaving shafts of light on the walk.
  const rng = seeded(191)
  for (let i = 0; i < 84; i++) {
    const x = rng() * 22 - 11
    if (Math.cos(x * 1.11) < -0.55) continue
    const z = rng() * 3.06 - 1.53
    const v = f.shift(x, 3.336, z, rng() * Math.PI)
    b.quad(
      v.p(-0.865, 0, -0.7),
      v.p(0.865, 0, -0.7),
      v.p(0.832, 0.28, 0.7),
      v.p(-0.832, 0.28, 0.7),
      white,
      print.spray,
    )
    if (z < -0.35) f.panel(x, 3.06, -2.018, 1.09, 0.86, 0xcac580, print.spray, 0.71)
  }
}

function garden(f: Frame) {
  // Continuous low sandstone seating edge and inset bench on the path side.
  const p = f.plinth(8.46, 2.13, 0x998e7a, 0.056)
  bed(p.shift(0, 0, 0.41), 8.358, 1.15, 0.42, true)
  for (const s of [-1, 1]) {
    p.box(2.81 * s, 0.215, -0.605, 2.665, 0.43, 0.741, 0xb6a994)
    p.panel(2.81 * s, 0.22, -0.981, 2.665, 0.394, white, print.stone)
    p.box(2.81 * s, 0.461, -0.605, 2.74, 0.083, 0.814, 0xd3cabb)
  }
  seat(p.shift(0, 0, -0.557, Math.PI))
}

export function park(b: Block) {
  walk(b, 1755, 1794, 5.63)
  walk(b, 1872, 1887, 5.28)
  garden(b.at(1747, 4.85))
  pergola(b)
  stroll(b, 1791, 1758, 3.79, 0.045)
  stand(b.at(1787, 4.96, Math.PI - 1.14).shift(0, 0.045, 0))
  stand(b.at(1785.85, 4.86, Math.PI + 1.74).shift(0, 0.045, 0))
  sign(b.at(1758.4, -4.27, 1.87), print.tower, print.town)
  for (const s of [1783, 1789]) seat(b.at(s, -4.67))
  bin(b.at(1792, -4.41))
  racks(b.at(1815.1, 4.75), [0x9d2933, 0x4c837a, 0, 0x36455d])
  for (const s of [1825, 1840]) planter(b.at(s, -4.45), 3.23, 0.74, true)
  garden(b.at(1854, 4.84))
  for (const s of [1877, 1882])
    seat(b.at(s, 4.74, Math.PI).shift(0, 0.045, 0), false, s === 1882 ? [0.21] : [])
  bin(b.at(1884.5, 4.83))
}

export function avenue(b: Block) {
  walk(b, 1923, 1940, 5.29)
  for (const s of [1892, 1905, 1918, 1931, 1944, 1957]) lime(b.at(s, 6.52), s * 3967)
  garden(b.at(1911.4, 4.31))
  seat(b.at(1926, 4.27, Math.PI).shift(0, 0.045, 0), false, [-0.43, 0.44])
  seat(b.at(1936, 4.27, Math.PI))
}

export function approach(b: Block) {
  walk(b, 2096, 2118, -5.81)
  walk(b, 2147, 2164, 5.41)
  walk(b, 2179, 2225, -5.72)
  garden(b.at(2073, 4.58))
  for (const s of [2085, 2093, 2101]) lime(b.at(s, 5.63), s * 1951)
  sign(b.at(2098, -4.64, 1.96), print.bridge, print.town)
  for (const s of [2104, 2114.4]) seat(b.at(s, -5.24))
  bin(b.at(2106.1, -4.74))
  racks(b.at(2121.4, 4.97), [0x2f5459, 0, 0xb8622a])
  garden(b.at(2136, 4.79))
  for (const s of [2142, 2153, 2164]) lime(b.at(s, -6.84), s * 1951)
  for (const s of [2153, 2158]) seat(b.at(s, 4.71, Math.PI))
  bin(b.at(2162, 4.47))
  sign(b.at(2176, 4.04, 1.29), print.apollo, print.bridge)
  for (const s of [2147, 2159, 2171, 2183]) globe(b.at(s, -5.24))
  posterColumn(b.at(2188, -6.02))
  racks(b.at(2215, -7.41), [0xc97f32, 0x296774, 0])
  for (const s of [2166, 2171]) planter(b.at(s, 4.87), 3.774, 0.91)

  // Keep the planted beds on the ground beyond the underpass, clear of the ramp.
  for (const s of [2241, 2254]) lime(b.at(s, -7.12), s * 1951)
  garden(b.at(2244.7, 6.1))
  seat(b.at(2249, -5.7))
  // Stainless approach posts on the forecourt. Leave the bridge and its piers alone.
  for (const s of [2185, 2189, 2193, 2197, 2201, 2205, 2209, 2213, 2217, 2221]) {
    const f = b.at(s, -4.25)
    f.drum(0, -0.146, 0, 0.107, 0.899, iron, 8)
    f.drum(0, 0.63, 0, 0.11, 0.067, 0xd6d2b9, 8)
    f.drum(0, 0.753, 0, 0.111, 0.044, zinc, 8, 0.084)
  }
}

function globe(f: Frame) {
  const brass = 0xb78a40
  f.drum(0, -0.17, 0, 0.117, 0.538, iron)
  f.drum(0, 0.334, 0, 0.069, 3.546, brass, 8, 0.047)
  f.drum(0, 3.804, 0, 0.076, 0.155, iron, 10, 0.149)
  const r = 0.286
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 6,
      c = ((i + 1) * Math.PI) / 6
    f.drum(
      0,
      4.165 - r * Math.cos(a),
      0,
      Math.max(0.026, r * Math.sin(a)),
      r * (Math.cos(a) - Math.cos(c)),
      0xe6a43b,
      10,
      Math.max(0.026, r * Math.sin(c)),
    )
  }
}

/** Three curved advertising panels. Each image is an original print from the atlas. */
function posterColumn(f: Frame) {
  f.drum(0, -0.22, 0, 0.706, 0.432, iron, 24)
  f.drum(0, 0.21, 0, 0.65, 2.51, 0xe6e1d8, 24)
  f.drum(0, 2.706, 0, 0.718, 0.097, iron, 24)
  f.drum(0, 2.803, 0, 0.757, 0.186, zinc, 24, 0.725)
  const [u, v, w, h] = print.poster
  for (let panel = 0; panel < 3; panel++) {
    const at = (i: number, y: number) => {
      const a = (panel * tau) / 3 - 1.024 + i * 0.17
      return f.p(0.662 * Math.sin(a), y, 0.662 * Math.cos(a))
    }
    for (let i = 0; i < 12; i++) {
      f.block.quad(
        at(i, 0.31),
        at(i + 1, 0.31),
        at(i + 1, 2.6),
        at(i, 2.6),
        [0xffe6bc, white, 0x87e4d3][panel],
        [u + (w * i) / 12, v, w / 12, h],
      )
    }
  }
}
