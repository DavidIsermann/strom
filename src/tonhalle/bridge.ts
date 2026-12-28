import { type Frame, white } from '../am-strom/mesh'
import { print, type Tile } from '../am-strom/print'
import { bed, bin, iron, zinc } from '../am-strom/street'
import { signs } from './print'
import { basalt, ivory, type Site } from './site'

function quarter(f: Frame) {
  const b = f.block
  const lip = 1.97
  const deck = 3.28
  const curve = (i: number, z: number) => {
    const a = (1.4 * i) / 12
    return f.p(
      (deck * Math.sin(a)) / Math.sin(1.4),
      0.026 + (lip * (1 - Math.cos(a))) / (1 - Math.cos(1.4)),
      z,
    )
  }
  for (let i = 0; i < 12; i++) {
    const [x, y, w, h] = signs.skate
    const stripe: Tile = [x, y + (h * (11 - i)) / 12, w, h / 12]
    b.quad(curve(i, -1.47), curve(i, 1.47), curve(i + 1, 1.47), curve(i + 1, -1.47), white, stripe, 0.94)
    b.level = 1
    for (const z of [-1.46, 1.46]) {
      b.rod(curve(i, z), curve(i + 1, z), 0.029, zinc)
      if (i % 3 === 2) {
        const p = curve(i, z)
        b.rod(p, [p[0], f.origin[1], p[2]], 0.042, iron)
      }
    }
    b.level = 0
  }
  f.rod([deck, lip + 0.022, -1.48], [deck, lip + 0.022, 1.48], 0.052, zinc, 8)
  f.box(deck + 0.614, lip - 0.033, 0, 1.23, 0.11, 2.94, basalt)
  for (const z of [-1.43, 1.43]) {
    for (const x of [deck + 0.06, deck + 1.184]) f.box(x, lip / 2, z, 0.085, lip, 0.085, iron)
    f.rod([deck + 0.06, 0.02, z], [deck + 1.184, lip, z], 0.05, iron)
    f.rod([0.04, 0.015, z], [deck + 1.184, 0.015, z], 0.046, iron)
    f.box(deck + 0.62, lip + 0.98, z, 1.193, 0.064, 0.057, zinc)
    f.box(deck + 0.06, lip + 0.47, z, 0.057, 0.99, 0.057, zinc)
  }
  for (const h of [0.367, 1.01]) f.box(deck + 1.187, lip + h, 0, 0.064, 0.059, 2.92, zinc)
  b.level = 1
  for (let i = -9; i <= 9; i++) f.box(deck + 1.184, lip + 0.51, i * 0.16, 0.033, 1.061, 0.034, zinc)
  b.level = 0
}

export function skatepark(b: Site) {
  const f = b.pavement(499, -5.37)
  quarter(f.shift(0.22, 0, 0, Math.PI))
  quarter(b.pavement(464, -5.37))
  const launch = b.pavement(483, -5.37)
  launch.box(0, 0.875, 0, 1.26, 0.087, 2.91, 0x324466)
  for (const s of [-1, 1]) {
    b.quad(
      launch.p(3 * s, 0.017, -1.451),
      launch.p(3 * s, 0.017, 1.451),
      launch.p(s * 0.63, 0.919, 1.451),
      launch.p(s * 0.63, 0.919, -1.451),
      white,
      signs.skate,
    )
    for (const z of [-1.436, 1.436]) {
      launch.rod([s * 0.63, 0, z], [s * 0.63, 0.881, z], 0.038, zinc)
      launch.rod([s * 3, 0.02, z], [s * 0.63, 0.888, z], 0.043, zinc)
      launch.rod([0, 0.021, z], [s * 3, 0.021, z], 0.036, iron)
    }
  }
  const rail = b.pavement(473, -5.61)
  rail.rod([-1.9, 0.45, 0], [1.9, 0.45, 0], 0.065, zinc, 8)
  for (const x of [-1.6, 0, 1.6]) rail.box(x, 0.217, 0, 0.077, 0.45, 0.077, iron)
  for (let i = 0; i < 12; i++) {
    const f = b.pavement(505 - i * 4, -3.594)
    f.box(0, 0.063, 0, 4, 0.145, 0.16, 0xa69e8f)
  }
  for (const m of [501, 483, 462]) b.contact(b.pavement(m, -5.35), 5.41, 3.54)
  b.contact(rail, 4.6, 0.65)
  const waiting = b.pavement(510, -5.23)
  b.person(waiting, -0.52, 0, 0.89)
  b.person(waiting, 0.61, -0.076, -0.93)
  b.seat(b.pavement(526, -5.3), true)
  b.walk(566, 535, -4.18, false, false)
  b.seat(b.pavement(552, 8.35), true)
  bin(b.pavement(549.32, 8.31))
  b.seat(b.pavement(453, -5.09))
}

function umbrella(b: Site, f: Frame) {
  f.box(0, 0.058, 0, 0.662, 0.125, 0.662, basalt)
  f.drum(0, 0, 0, 0.047, 2.856, 0x906744, 8)
  f.drum(0, 2.79, 0, 0.077, 0.196, ivory, 8, 0.046)
  const point = (i: number, r: number, y: number) => {
    const a = (i * Math.PI) / 4
    const extent = r / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)))
    return f.p(extent * Math.cos(a), y, extent * Math.sin(a))
  }
  for (let i = 0; i < 8; i++) {
    const edge = (j: number) => point(j, 1.669, 2.26 + (j % 2) * 0.054)
    b.quad(
      edge(i),
      edge(i + 1),
      point(i + 1, 0.242, 2.764),
      point(i, 0.242, 2.764),
      i % 2 ? 0xeee7db : 0xf9eedf,
    )
    b.tri(point(i, 0.315, 2.803), point(i + 1, 0.315, 2.803), f.p(0, 2.927, 0), ivory)
    b.level = 1
    b.rod(f.p(0, 2.782, 0), edge(i), 0.021, 0xb88b63)
    b.rod(edge(i), edge(i + 1), 0.027, 0xe1d1b3)
    b.rod(f.p(0, 1.933, 0), point(i, 0.763, 2.52), 0.019, iron)
    b.level = 0
  }
  b.contact(f, 1.41, 1.41)
}

function deckChair(b: Site, f: Frame) {
  const pine = 0xbd905e
  for (const x of [-0.333, 0.333]) {
    f.rod([x, 0.01, -0.52], [x, 0.439, 0.49], 0.036, pine)
    f.rod([x, 0.01, 0.46], [x, 1.023, -0.54], 0.035, pine)
    f.rod([x, 0.01, -0.52], [x, 0.639, -0.174], 0.031, pine)
  }
  for (const [h, z] of [
    [0.031, -0.51],
    [0.437, 0.49],
    [1.023, -0.54],
  ])
    f.box(0, h, z, 0.683, 0.048, 0.045, pine)
  for (let i = 0; i < 7; i++) {
    const x = (i - 3.5) * 0.084
    const cloth = i % 2 ? 0xe8dbc4 : ivory
    b.quad(
      f.p(x, 0.439, 0.49),
      f.p(x + 0.084, 0.439, 0.49),
      f.p(x + 0.084, 0.253, -0.02),
      f.p(x, 0.253, -0.02),
      cloth,
    )
    b.quad(
      f.p(x, 0.253, -0.02),
      f.p(x + 0.084, 0.253, -0.02),
      f.p(x + 0.084, 1.036, -0.54),
      f.p(x, 1.036, -0.54),
      cloth,
    )
  }
  b.contact(f, 1.44, 1.82)
}

/** A few clusters of the seasonal deckchairs immediately south of the bridge. */
export function strand(b: Site) {
  for (const [i, m] of [437, 429, 420, 394, 386, 360].entries()) {
    const f = b.pavement(m, i === 2 ? 9.26 : 10.43, i % 2 ? -0.135 : 0.076)
    umbrella(b, f)
    if (i === 1 || i === 4) {
      deckChair(b, f.shift(-1.03, 0, 0.57, 0.26))
      deckChair(b, f.shift(1.19, 0, 0.21, -0.35))
    } else {
      b.seat(f.shift(0.19, 0, -1.19), true)
      for (const x of [-1.38, 1.47]) {
        const seat = f.shift(x, 0, 0.38, x > 0 ? -0.95 : 0.96)
        deckChair(b, seat)
      }
    }
    const box = f.shift(-2.528, 0, -1.18, 0.075)
    bed(box, 1.17, 0.77, 0.641, i % 2 === 0)
    b.contact(box, 2.28, 1.37)
    const table = f.shift(0.039, 0, 0.866)
    for (const x of [-0.27, 0.27]) table.box(x, 0.19, 0, 0.097, 0.402, 0.684, 0x8c603f)
    table.box(0, 0.423, 0, 0.784, 0.074, 0.729, 0xa6754d)
    b.level = 2
    for (const x of [-0.23, 0.161]) {
      table.drum(x, 0.46, 0.045, 0.041, 0.134, ivory, 7, 0.055)
      table.drum(x, 0.594, 0.045, 0.05, 0.009, 0x814722, 7)
    }
    b.contact(table, 1.6, 1.33)
    b.level = 0
  }
  const visitors = b.pavement(410, 7.83)
  b.person(visitors, -0.47, 0.07, 1.39)
  b.person(visitors, 0.72, 0.258, -1.81)
  b.walk(447, 368, 5.16)
  b.seat(b.pavement(414, -4.94), true)
  bin(b.pavement(411.84, -5.02))
}

/** A sloped facing on the exposed DGM bank at the foot of the existing wall.
 * No material is added where the replacement terrain is flat. */
export function revetment(b: Site) {
  const row = (m: number) => {
    const f = b.pavement(m, -4.88)
    let h = 0
    // Envelope the bank between the toe and the old wall, including the
    // intermediate samples where the edge of the height map turns sharply.
    for (let i = 1; i <= 16; i++) h = Math.max(h, ((f.floor(0, -i * 0.16) + 0.058) * 16) / i)
    return { f, h: Math.min(2.84, h) }
  }
  let a = row(406)
  for (let m = 405; m >= 284; m--) {
    const c = row(m)
    if (a.h > 0 || c.h > 0) {
      const base = (p: typeof a) => p.f.p(0, 0.026, 0)
      const peak = (p: typeof a) => p.f.p(0, p.h, -2.56)
      const inner = (p: typeof a) => p.f.p(0, p.h, -2.81)
      const [x, y, w, h] = print.stone
      const tile: Tile = [x + ((3 - (m % 4)) * w) / 4, y, w / 4, h]
      b.quad(base(a), base(c), peak(c), peak(a), 0x6a829c, tile, 0.76)
      b.quad(peak(a), peak(c), inner(c), inner(a), 0x878174)
      b.level = 1
      b.rod(peak(a), peak(c), 0.046, 0x948f82)
      b.rod(base(a), base(c), 0.057, 0x666762)
      b.level = 0
    }
    a = c
  }
}
