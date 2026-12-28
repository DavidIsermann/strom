import { Frame, type Point, white } from '../am-strom/mesh'
import { print } from '../am-strom/print'
import { bin, iron, racks, sign, zinc } from '../am-strom/street'
import { riverEast } from '../world/course'
import { clamp, mix, offset } from '../world/path'
import { signs } from './print'
import { basalt, type Site } from './site'

export function bank(b: Site, m: number) {
  const p = b.route.at(-m)
  const q = riverEast.at(riverEast.project(p).distance)
  return new Frame(b, [q.x, p.y - 0.022, q.z], Math.atan2(q.dz, q.dx))
}

/** The bank and the road are sampled independently. Bridge the varying gap
 * without pushing the edge onto the existing cycle path or the lower Werft. */
export function coping(b: Site, from: number, to: number) {
  function row(m: number) {
    const p = b.route.at(-m)
    const outer = bank(b, m)
    const inner = offset(p, m > 1130 ? 8.21 : 6.59, -0.022)
    const dry = (h: number, r = 0): Point => [inner.x - p.dz * r, inner.y + h, inner.z + p.dx * r]
    const wet = (h: number, r = 0) => outer.p(0, h, r)
    return { dry, wet }
  }
  let a = row(from)
  for (let m = from - 2; m >= to; m -= 2) {
    const c = row(m)
    const stone = [0xa8a197, 0xb7afa4, 0xa39e92, 0xb3ada1, 0xaca89e][(m / 2) % 5]
    b.level = 0
    // Keep upward normals even on the double-sided material. The sun's
    // normal bias would otherwise put the receiving plane inside its own shadow.
    b.quad(c.dry(-0.84), a.dry(-0.84), a.dry(0), c.dry(0), basalt)
    b.quad(a.dry(0, 0.27), c.dry(0, 0.27), c.dry(0), a.dry(0), basalt)
    b.quad(a.dry(0, 0.27), a.wet(0, -0.59), c.wet(0, -0.59), c.dry(0, 0.27), 0xb8b4af, print.stone)
    b.quad(a.wet(-5.9), c.wet(-5.9), c.wet(0), a.wet(0), 0x726f68, print.stone, 0.38)
    b.quad(c.wet(0, -0.59), a.wet(0, -0.59), a.wet(0.061, -0.59), c.wet(0.061, -0.59), basalt)
    b.quad(a.wet(0.061, 0.08), c.wet(0.061, 0.08), c.wet(0.061, -0.59), a.wet(0.061, -0.59), stone)
    b.quad(a.wet(-0.19, 0.08), c.wet(-0.19, 0.08), c.wet(0.061, 0.08), a.wet(0.061, 0.08), stone)
    b.level = 1
    b.rod(a.wet(0.06, -0.59), a.wet(0.06, 0.08), 0.016, basalt)
    b.rod(a.dry(0.001, 0.12), c.dry(0.001, 0.12), 0.018, 0x373837)
    a = c
  }
  b.level = 0
}

export function ladder(f: Frame) {
  const b = f.block
  b.level = 1
  for (const s of [-1, 1]) {
    const x = s * 0.31
    f.rod([x, -5.7, 0.35], [x, 0.71, 0.35], 0.044, zinc, 6)
    f.rod([x, 0.061, -0.21], [x, 0.71, -0.21], 0.046, zinc, 6)
    f.rod([x, 0.71, -0.21], [x, 0.71, 0.35], 0.046, 0xe9a637, 6)
    f.box(x, 0.082, -0.21, 0.153, 0.045, 0.153, iron)
  }
  b.level = 2
  for (let i = 0; i < 17; i++) f.box(0, -0.17 - i * 0.32, 0.35, 0.64, 0.04, 0.102, zinc)
  b.level = 0
}

export function park(b: Site) {
  coping(b, 1294, 1050)
  ladder(bank(b, 1228))
  b.walk(1285, 1218, 9.12, true, false)
  b.walk(1204, 1153, 8.94)
  const fore = bank(b, 1269).shift(0, 0, -3.96)
  b.seat(fore, true)
  b.person(bank(b, 1265), 0, -1.47, 0.27)
  b.person(bank(b, 1263.84), 0, -1.27, -0.53)
  b.seat(bank(b, 1187).shift(0, 0, -3.06), true)
  sign(b.at(-1242, -4.87, 1.21), signs.park)
  b.seat(b.pavement(1098, -5.08))
  bin(b.pavement(1095.7, -5.15))
  b.walk(1059, 1113, 3.44)
}

/** Recessed, bayed retaining edge behind the plane trees. The top follows
 * the rise to the Ehrenhof, and tapers down towards each entrance. */
function retaining(b: Site, from: number, to: number) {
  const row = (m: number) => {
    const p = b.route.at(-m)
    const rise = clamp(Math.min((997 - m) / 47, (m - 617) / 65), 0, 1)
    const r = 10.4 + 3.1 * clamp((944 - m) / 37, 0, 1) + 2.82 * clamp((842 - m) / 70, 0, 1)
    const y = mix(p.y + 0.74, 8.35, rise)
    const q = offset(p, -r, y - p.y)
    return new Frame(b, [q.x, q.y, q.z], Math.atan2(p.dz, p.dx))
  }
  let a = row(from)
  for (let m = from - 4; m >= to; m -= 4) {
    const c = row(m)
    const band = (
      l: number,
      h: number,
      z: number,
      r: number,
      color: number,
      tile?: typeof print.stone | typeof print.brick,
    ) => {
      b.quad(a.p(0, l, z), c.p(0, l, z), c.p(0, h, r), a.p(0, h, r), color, tile, 0.76)
    }
    band(-4.82, -0.79, 0.27, 0, 0x89857e, print.stone)
    band(-0.79, -0.12, 0, 0, white, print.brick)
    band(-0.12, 0, 0.086, 0.086, 0x968d7e)
    band(0, 0, 0.086, -0.93, 0xb7aa95)
    band(-0.12, -0.12, 0, 0.086, 0x685f54)
    band(0, -4.74, -0.93, -0.93, 0x675e55)
    if ((from - m) % 16 === 0) {
      b.level = 1
      c.box(0, -1.96, 0.102, 0.62, 3.96, 0.41, 0x817a6f)
      c.box(0, 0.027, -0.03, 0.717, 0.162, 0.838, 0xb2a58f)
      b.level = 0
    }
    a = c
  }
  for (const end of [from, to])
    if (end !== 823) row(end).box(0, -2.14, -0.342, 0.17, 4.28, 1.204, 0x8c8275)
}

function flight(b: Site) {
  const f = b.at(-883, -9.6)
  const rise = (8.35 - f.origin[1]) / 19
  for (let i = 1; i <= 19; i++) {
    f.box(0, (i * rise) / 2 - 0.353, -i * 0.322, 5.56, i * rise + 0.706, 0.331, 0x8f8c87)
    b.level = 1
    f.box(0, i * rise - 0.024, -i * 0.322 + 0.155, 5.62, 0.052, 0.054, 0xc0baac)
    b.level = 0
  }
  f.box(0, 19 * rise - 1.6, -7.77, 5.56, 3.2, 3.02, 0x968e7c)
  for (const x of [-2.69, 0, 2.69]) {
    for (let i = 1; i <= 19; i += 3)
      f.rod([x, i * rise - 0.12, -i * 0.322], [x, i * rise + 0.96, -i * 0.322], 0.039, iron, 6)
    for (const h of [0.46, 0.976])
      f.rod([x, rise + h, -0.322], [x, 19 * rise + h, -6.12], 0.041, iron, 7)
  }
  b.contact(f, 7.3, 1.47)
}

export function ehrenhof(b: Site) {
  coping(b, 1050, 824)
  // A round pavilion in city/rhine.json at (32, -668) projects into the bank.
  retaining(b, 995, 971)
  retaining(b, 955, 887)
  retaining(b, 879, 823)
  flight(b)
  sign(b.pavement(907, -4.35, 1.28), signs.quay)
  b.walk(1041, 978, 3.38)
  b.walk(883, 938, 3.57, true)
  b.walk(875, 816, 3.38)
  b.seat(b.pavement(922, -5.07), true)
  b.seat(b.pavement(866, -5.17))
  ladder(bank(b, 849))
  const f = bank(b, 887).shift(0, 0, -1.33)
  b.person(f, -0.68, 0, 0.28)
  b.person(f, 0.48, 0.075, -0.65)
  const racksAt = b.at(-838, -9.43)
  racks(racksAt, [0x485857, 0, 0x802d35])
}

export function tonhalle(b: Site) {
  const c = b.route
  const seam = c.length - c.distances[c.distances.findIndex((d) => d > c.length - 578)]
  coping(b, 824, 578)
  const f = bank(b, 578),
    g = bank(b, seam)
  // Small final joint at the non-integer transition to the existing quay.
  const a = b.pavement(578, 6.6),
    d = b.pavement(seam, 6.6)
  b.quad(f.origin, g.p(0, 0.022, 0), d.origin, a.p(0, -0.022, 0), 0xa39e91)
  b.quad(f.p(0, -5.8, 0), g.p(0, -5.8, 0), g.p(0, 0.022, 0), f.origin, basalt)
  retaining(b, 823, 619)
  b.walk(747, 805, 3.52)
  b.walk(594, 635, 3.46, true, false)
  ladder(bank(b, 757))
  ladder(bank(b, 612))
  b.seat(b.pavement(784, -5.23))
  b.seat(b.pavement(623, -5.13), true)
  const friends = bank(b, 711).shift(0, 0, -1.7)
  b.person(friends, -0.58, 0, 0.77)
  b.person(friends, 0.56, -0.1, -0.28)
  const group = bank(b, 641).shift(0, 0, -3.9)
  b.seat(group, true)
  // Complete the visible end of the high promenade with gradual stone steps.
  const top = b.pavement(seam, -7.63)
  const rise = (8.9 - top.origin[1]) / 24
  for (let i = 0; i < 24; i++) {
    const h = (24 - i) * rise
    top.box(-0.17 - i * 0.334, h / 2 - 0.28, -2.07, 0.338, h + 0.56, 4.08, 0x928e84)
    b.level = 1
    top.box(-0.31 - i * 0.334, h - 0.035, -2.07, 0.07, 0.07, 4.08, 0xb6b0a1)
    b.level = 0
  }
  for (const z of [-0.132, -3.99]) {
    for (let i = 0; i < 24; i += 3)
      top.rod(
        [-0.17 - i * 0.334, (24 - i) * rise - 0.05, z],
        [-0.17 - i * 0.334, (24 - i) * rise + 1, z],
        0.04,
        iron,
      )
    for (const h of [0.55, 1.02]) top.rod([0, 24 * rise + h, z], [-8.1, h, z], 0.044, iron)
  }
}
