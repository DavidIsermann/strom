import { iron, stone, type Builder, type P } from '../kaiserswerth/fabric'
import { basket, bench, gate, villageLight } from '../landwege/furniture'
import { marker, street } from '../landwege/signs'
import type { Clearing } from '../landwege/tracks'
import type { Lane } from '../landwege/sites'
import { label } from '../landwege/surfaces'
import { horizontal, offset } from '../world/path'
import { junction } from './signs'
import type { Places } from './places'

// © OpenStreetMap contributors, ODbL 1.0. See README for the survey.
// Only new mouths. A positive reach always leaves the outer edge of the
// nearest lane, so landward exits on the common road use outbound metres.
const turns: Lane[] = [
  [29035, 65, -1.7, 1.92, 'gravel', 135221660, 0.54],
  [31299, 20, 43, 2.64, 'gravel', 444281603, -1.72],
  [31875, 16, -53, 2.47, 'gravel', 154346156, 4.2],
  [4049, 14.4, -17.9, 3.35, 'bound', 941890149, 1.55],
  [4012, 18, 8.5, 3.4, 'bound', 941890149],
  [3709, 39, -0.8, 3.09, 'bound', 5134513, 1.75],
  [32368, 24, -42, 2.52, 'earth', 689644129, -3.02],
  [3310, 44, -2, 2.64, 'earth', 444281580, 0.91],
  [3073, 32, -4.5, 2.91, 'gravel', 444281572, 0.95],
  [33103, 26, 1, 1.29, 'earth', 831973238, -0.5],
]
const seats = [
  [29879, -4.11, 9966309168],
  [31003, -4.06, 7726507651],
  [31319, -4.17, 7726507656],
  [31799, -7.16, 7726624678],
  [32151, -7.19, 7726640585],
  [32283, -7.3, 7726624676],
  [32475, -7.18, 7726624679],
  [32595, -7.14, 7726624667],
  [32695, -7.18, 7726640586],
  [32883, -7.23, 7726624682],
  [33311, -7.34, 7726640587],
]

// Full kilometres, hectometres and half-kilometre cross. The printed face
// is turned towards shipping. Thin zinc rails are visible from the path.
const river = [
  [32363, -4240.37, -4117.65],
  [32507, -4135.51, -3982.87],
  [32579, -4076.64, -3921.62],
  [32659, -4016.61, -3861.93],
  [32739, -3953.92, -3803.3],
  [32823, -3886.47, -3748.15],
  [32911, -3813.68, -3693.51],
  [33007, -3736.09, -3636.77],
  [33095, -3664.16, -3576.2],
  [33191, -3582.29, -3523.32],
]
function seamark(m: Builder, id: number) {
  const km = id === 0 || id === 9
  const w = km ? 4.03 : id === 4 ? 1.38 : 0.84,
    h = km ? 2.16 : id === 4 ? 1.38 : 1.04
  const bottom = km ? 1.26 : 1.02
  m.box(0, bottom, 0, w, h, 0.064, 0x939997)
  m.panel(0, bottom + 0.01, 0.034, w - 0.024, h - 0.024, label(id))
  for (const x of km ? [-1.28, 1.28] : [0]) {
    m.box(x, -0.48, -0.114, 0.12, bottom + h + 0.37, 0.116, 0x566468)
    m.box(x, -0.24, -0.114, 0.32, 0.49, 0.32, 0x958f7f)
  }
  m.detail(1, () => {
    for (const y of [bottom + 0.108, bottom + h - 0.108])
      m.box(0, y, -0.066, w - 0.06, 0.062, 0.047, iron)
    if (km)
      for (const d of [-1, 1])
        m.beam([1.28 * d, -0.28, -1.04], [1.28 * d, 2.94, -0.145], 0.075, 0x6e7775)
  })
}

function steps(site: Places) {
  // Fanned artificial dike slope. The bottom of the real flight flattens
  // out into Elbinger Weg. Sample every tread, including on fallback terrain.
  const s = 30291,
    m = site.builder(s)
  let a = site.at(s, -3.61)
  // OSM 5104684 records 16 treads and a bicycle channel. A wider top
  // landing reaches the first drop in the app's smoothed dike profile.
  for (let i = 0; i <= 16; i++) {
    const b = site.at(s, -5 - 0.576 * i)
    const w = horizontal(a, b),
      dy = b.y - a.y
    m.at(a.x, a.y, a.z, a.angle, () => {
      m.box(
        0,
        Math.min(-0.24, dy - 0.22),
        -w * 0.5,
        1.75,
        Math.max(0.24, 0.22 - dy) + 0.074,
        w + 0.003,
        0xa69e8c,
      )
      m.beam([0.72, 0.135, 0], [0.72, dy + 0.135, -w], 0.185, 0x92979a, 0.075)
      for (const x of [-0.946, 0.946]) {
        m.beam([x, 0.11, 0], [x, dy + 0.11, -w], 0.142, 0x827d70, 0.29)
        m.beam([x, 0.99, 0], [x, dy + 0.99, -w], 0.063, 0x667572)
        if (i % 3 === 1 || i === 0) m.round(x, 0, -0.17, 0.99, 0.029, 0.029, 0x586360, 6)
        if (i === 16) m.round(x, -w, dy - 0.17, dy + 0.99, 0.029, 0.029, 0x586360, 6)
      }
    })
    a = b
  }
  site.place(s - 2.22, -4.61, 1.26, (m) => street(m, 6))

  // The head of the T is visible from above. Its axis follows the mapped
  // residential street (5104683) between the existing Nordstadt houses.
  const axis = site.course.at(s)
  const point = (d: number, side: number, rise: number): P => {
    const p = offset(axis, -d, 0, side)
    return [p.x, site.ground(p.x, p.z) + rise, p.z]
  }
  function row(d: number) {
    const w = d < 20 ? 6.73 : d < 24 ? 6.73 - (d - 20) * 0.96 : 2.89
    // Tuck the kerb in at the mature hedge and sink the last few
    // sections into the terrain beyond the visible front gardens.
    const kerb = 0.86 - 0.62 * Math.max(0, 1 - Math.abs(d - 48) / 9)
    const h = 0.07 - Math.max(0, d - 111) * 0.026
    return [
      point(d, -w - 0.86, h + 0.08),
      point(d, -w, h + 0.08),
      point(d, -w, h),
      point(d, 0, h + 0.016),
      point(d, w, h),
      point(d, w, h + 0.08),
      point(d, w + kerb, h + 0.08),
    ]
  }
  let prev = row(14.2)
  for (let d = 15; d <= 119; d += d < 53 ? 1 : 2) {
    const next = row(d)
    for (let i = 0; i < 6; i++)
      m.face(stone(i === 2 || i === 3 ? 0x797775 : 0xaba699), prev[i], prev[i + 1], next[i + 1], next[i])
    prev = next
  }
  // Facing the road, inland of the unlit dike.
  const lamp = site.at(s - 7.9, -17.5)
  m.at(lamp.x, lamp.y, lamp.z, lamp.angle - Math.PI / 2, () => villageLight(m))
  return { x: lamp.x + 0.805 * axis.dx, y: lamp.y + 4.553, z: lamp.z + 0.805 * axis.dz }
}
export function access(site: Places) {
  const clear: Clearing[] = []
  for (const lane of turns) {
    const s = lane[0]
    site.tracks(s < 5000 ? 36076 - s : s).append(site.course, site.ground, lane, clear)
  }
  for (const [s, right] of seats) {
    const p = site.at(s, right)
    site.tracks(s).contact(site.ground, p, p.angle, 3.04, 1.83, true)
    site.tracks(s).contact(site.ground, p, p.angle, 2.38, 1.13)
    site.place(s, right, 0, (m) => bench(m, false))
  }
  for (const [i, [s, x, z]] of river.entries()) {
    const m = site.builder(s)
    m.at(x, site.ground(x, z), z, 0.617, () => seamark(m, i))
  }
  const lamp = steps(site)
  for (const d of [-3.61, -6.5, -9.5, -12.5]) {
    const { x, z } = site.at(30291, d)
    clear.push({ x, z, radius: 0.1 })
  }
  site.place(31031, -4.73, 1.23, (m) => street(m, 5))
  site.place(31275, -4.08, 0, (m) => {
    // OSM 10902621057 specifies a permanent bicycle counter without display.
    m.box(0, -0.22, 0, 0.25, 1.48, 0.21, 0x67513a)
    m.box(0, 1.255, 0, 0.26, 0.046, 0.218, 0x443c32)
    m.box(0, 0.92, 0.109, 0.177, 0.083, 0.012, iron)
    m.panel(0, 0.63, 0.11, 0.119, 0.162, 0xe6e1d5)
  })
  site.place(31419, 5.29, 0, (m) => junction(m, true))
  site.place(31479, 4.41, 0, (m) => junction(m, false))
  site.place(32363, -7.29, 0, basket)
  site.place(32361, -7.23, 1.22, (m) => marker(m, false))
  site.place(32383, 4.02, -1.27, (m) => marker(m, false))
  site.place(33010, -7.42, -1.24, (m) => street(m, 4))
  const a = site.at(33001, -10.9),
    b = site.at(33005, -10.9)
  const m = site.builder(33003)
  m.at(a.x, a.y, a.z, Math.atan2(b.z - a.z, b.x - a.x), () =>
    gate(m, horizontal(a, b), b.y - a.y, false),
  )
  // Small riverside service hut (OSM 444281511), shifted back for the orbit.
  site.place(33119, 5.3, Math.PI, (m) => {
    m.box(0, -0.46, 0, 2.32, 2.64, 1.78, 0x777e70)
    m.box(0, 2.17, 0, 2.49, 0.136, 1.93, 0x475551)
    m.box(0, 0.033, 0.907, 1.8, 1.98, 0.061, 0x46584e)
    for (const x of [-0.434, 0.434]) {
      m.panel(x, 0.09, 0.942, 0.83, 1.85, 0x65746c)
      m.detail(1, () => {
        for (let i = 0; i < 5; i++) m.panel(x, 1.56 + i * 0.054, 0.952, 0.51, 0.025, iron)
        m.box(x * 0.19, 0.92, 0.951, 0.047, 0.154, 0.022, iron)
      })
    }
  })
  return { vergeExclusions: clear, lamps: [lamp] }
}
