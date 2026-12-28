import { afloat, harbour, site } from '../marina/layout'
import type { Circuit } from '../world/course'
import { clamp } from '../world/path'
import { Block, Frame, type Ground, type Point, tau, white } from './mesh'
import { flags, masonry } from './masonry'
import type { Tile } from './print'
import { iron, zinc } from './street'

/** In these frames X follows the wall, +Z faces the basin, Y=0 is the coping. */
function ladder(f: Frame, height: number) {
  const b = f.block
  const paint = 0xc98b44
  b.level = 1
  f.panel(0, -height / 2, 0.02, 0.71, height, 0x403931)
  for (const x of [-0.255, 0.255]) {
    f.rod([x, -height - 0.27, 0.23], [x, 0.43, 0.23], 0.049, paint)
    f.rod([x, 0.43, 0.23], [x, 0.55, 0.09], 0.049, paint)
    f.rod([x, 0.55, 0.09], [x, 0.55, -0.25], 0.049, paint)
    f.rod([x, 0.55, -0.25], [x, 0, -0.32], 0.049, paint)
  }
  for (let y = -0.22; y > -height; y -= 0.31) f.panel(0, y, 0.23, 0.52, 0.043, 0xcdb283)
  b.level = 0
}

function stairs(f: Frame, height: number) {
  const b = f.block
  const n = Math.round((height - 0.76) / 0.19)
  const rise = (height - 0.76) / n
  const pitch = 0.286
  const run = n * pitch
  f.box(-0.67, -0.12, 0.54, 1.34, 0.24, 1.16, iron)
  f.box(run + 0.84, -height + 0.64, 0.54, 1.68, 0.24, 1.16, iron)
  const rail = (y: number, colour: number, r: number) => {
    f.rod([-1.34, y, 1.09], [0, y, 1.09], r, colour)
    f.rod([0, y, 1.09], [run, y - rise * n, 1.09], r, colour)
    f.rod([run, y - rise * n, 1.09], [run + 1.68, y - rise * n, 1.09], r, colour)
  }
  rail(1.03, 0xb9c0c1, 0.05)
  rail(-0.11, iron, 0.147)
  b.level = 1
  rail(0.52, zinc, 0.034)
  for (let i = 0; i <= n; i++) {
    if (i % 5 === 0 || i === n)
      f.rod([i * pitch, -i * rise - 0.13, 1.09], [i * pitch, 1.03 - i * rise, 1.09], 0.039, zinc)
    if (i === n) continue
    const a = i * pitch,
      y = -(i + 1) * rise
    b.quad(f.p(a, y, 0), f.p(a + pitch, y, 0), f.p(a + pitch, y, 1.13), f.p(a, y, 1.13), 0xb6aea1)
    b.quad(f.p(a, y, 0), f.p(a, y + rise, 0), f.p(a, y + rise, 1.13), f.p(a, y, 1.13), 0x696963)
  }
  for (const x of [-1.34, run + 1.68]) {
    const y = x < 0 ? 0 : -rise * n
    f.rod([x, y, 1.09], [x, y + 1.03, 1.09], 0.039, zinc)
    f.rod([x, y - 1.39, 0], [x, y - 0.16, 1.09], 0.086, iron)
  }
  b.level = 0
}

function fittings(f: Frame, height: number) {
  const b = f.block
  b.level = 1
  // Cast bollards on a footing and paired iron straps on the rubbing timber.
  f.drum(0, 0, -0.42, 0.33, 0.11, iron, 6)
  f.drum(0, 0.1, -0.42, 0.205, 0.4, 0x212727, 6, 0.154)
  f.drum(0, 0.48, -0.42, 0.279, 0.139, iron, 6, 0.23)
  f.box(0, -height / 2 - 0.12, 0.098, 0.292, height - 0.23, 0.202, 0x443832)
  b.level = 2
  for (const y of [-0.63, -height * 0.55, -height + 1.18]) f.panel(0, y, 0.206, 0.321, 0.106, 0x777976)
  b.level = 0
}

type Anchor = [u: number, v: number]

function straight(b: Block, start: Anchor, end: Anchor, height: number, flights: number[]) {
  const a = site(...start),
    c = site(...end)
  const span = Math.hypot(c.x - a.x, c.z - a.z)
  const axis = new Frame(b, [a.x, height, a.z], Math.atan2(c.z - a.z, c.x - a.x))
  // A marina can still be afloat after a change of shoreline. Reject a
  // detached wall if the apron would have no dry backing or no wet toe.
  for (let x = 5; x < span - 4; x += 5) {
    if (!(axis.floor(x, -7.3) > -1.65 && axis.floor(x, 1.36) < -height)) return null
  }
  const bays = Math.round(span / 17)
  const w = span / bays
  const [u, v, du, dv] = masonry
  const h = Math.min(dv, (dv * height) / 8.2)
  for (let i = 0; i < bays; i++) {
    const f = axis.shift(i * w, 0, 0)
    const tone = [0xfffdfb, 0xebe6df, 0xf0f0ee, 0xe9e9ef, white][i % 5]
    f.panel(
      w / 2,
      -height / 2 - 0.29,
      0,
      w,
      height + 0.1,
      tone,
      i % 2 ? [u + du, v + dv - h, -du, h] : [u, v + dv - h, du, h],
    )
    // Projecting cut-stone cap with drip course, then a short return into solid ground.
    f.panel(w / 2, -0.142, 0.086, w, 0.284, 0xe7ded4, flags)
    b.paving(f.p(0, 0, 0.086), f.p(w, 0, 0.086), f.p(w, 0, -0.85), f.p(0, 0, -0.85), white, flags)
    b.quad(f.p(0, -0.284, 0.086), f.p(w, -0.284, 0.086), f.p(w, -0.284, 0), f.p(0, -0.284, 0), iron)
    b.quad(f.p(0, 0, -0.85), f.p(w, 0, -0.85), f.p(w, -0.14, -7.3), f.p(0, -0.14, -7.3), 0x9d9385)
    b.quad(
      f.p(0, -0.14, -7.3),
      f.p(w, -0.14, -7.3),
      f.p(w, -height, -7.3),
      f.p(0, -height, -7.3),
      0x817767,
    )
    f.panel(w / 2, -0.319, 0.012, w, 0.102, 0x504d47)
    const flight = flights.includes(i)
    const gap = flight ? 1.94 : 0
    const rail = f.shift(gap, 0, -0.94)
    const length = w - gap
    rail.rod([0, 1.065, 0], [length, 1.065, 0], 0.055, iron)
    rail.panel(length / 2, 0.28, 0, length, 0.057, iron)
    for (let j = 0; j < 8; j++) {
      const x = (j * length) / 8
      rail.panel(x, 0.51, 0, 0.092, 1.12, iron)
    }
    if (flight) stairs(f.shift(1.66, 0, 0), height)
    else if (i % 2 === 0) ladder(f.shift(3.2, 0, 0), height)
    fittings(f.shift(w - 0.96, 0, 0), height)
  }
  for (const x of [0, span]) {
    b.quad(
      axis.p(x, -height, 0),
      axis.p(x, -height, -7.3),
      axis.p(x, -0.14, -7.3),
      axis.p(x, -0.14, 0),
      white,
      masonry,
    )
  }
  return axis
}

// Return the iron rail and the stone apron around both re-entrant corners.
// The floating jetties remain independent and have no artificial landings.
function corner(wall: Frame, s: number, rail: number, end: Frame) {
  const b = wall.block
  const side = Math.sign(rail)
  const f = b.at(s, rail)
  const rim = f.p(0, 0.061, side * 0.17)
  const lip = f.p(0, 0.061, side * 0.81)
  b.paving(rim, wall.p(0, 0, -0.85), wall.p(0, -0.085, -5.3), end.p(0, 0.045, 0), 0xdcd8d0, [
    flags[0],
    flags[1],
    flags[2] * 0.36,
    flags[3],
  ])
  b.paving(rim, wall.p(0, 0, -0.85), wall.p(0, 0, 0.086), lip, 0xb7af9f)
  b.quad(
    f.p(0, -8.52, side * (9.37 - Math.abs(rail))),
    wall.p(0, -8.52, 0),
    wall.p(0, 0, 0.086),
    lip,
    white,
    [8, 124, 170, 888],
  )
  for (const [low, high, r] of [
    [1.127, 1.065, 0.049],
    [0.232, 0.28, 0.032],
  ])
    b.rod(f.p(0, low, 0), wall.p(0, high, -0.94), r, iron)
  const a = f.p(0, 0, 0),
    c = wall.p(0, 0, -0.94)
  const span = Math.hypot(c[0] - a[0], c[2] - a[2])
  const bars = new Frame(b, a, Math.atan2(c[2] - a[2], c[0] - a[0]))
  const n = Math.ceil(span / 0.19)
  b.level = 1
  for (let j = 1; j < n; j++) {
    const t = j / n
    bars.panel(span * t, 0.68 + t * (c[1] - a[1]), 0, 0.03, 0.9 - t * 0.105, iron)
  }
  b.level = 0
}

function lifebuoy(f: Frame) {
  const b = f.block
  b.level = 1
  f.box(0, 0.73, 0.055, 0.13, 0.69, 0.079, zinc)
  // Reflective tape at the quarters and a thin grab line outside the float.
  const point = (i: number, radius: number): Point => [
    radius * Math.cos((i * tau) / 20),
    0.729 + radius * Math.sin((i * tau) / 20),
    0.141,
  ]
  const radius = (i: number) => (i % 5 === 0 ? 0.325 : 0.396)
  for (let i = 0; i < 20; i++) {
    f.rod(point(i, 0.292), point(i + 1, 0.292), 0.074, i % 5 ? 0xf25720 : 0xf8f2d8, 5)
    b.level = 2
    f.rod(point(i, radius(i)), point(i + 1, radius(i + 1)), 0.012, 0xf2daac, 3)
    b.level = 1
  }
  b.level = 0
}

// Turn the first coping along the branch path. The bank flares towards
// the west here, so the foot of the wall sits beyond the narrow sill.
function entrance(b: Block) {
  const f = b.at(1547, 4.9)
  const n = 7
  const edge = (i: number, x: number, y: number) => f.p(x + i * 0.175, y, i * 2.12)
  for (let i = 0; i < n; i++) {
    const a = (x: number, y: number) => edge(i, x, y)
    const c = (x: number, y: number) => edge(i + 1, x, y)
    b.paving(a(-0.25, 0.07), c(-0.25, 0.07), c(0.52, 0.07), a(0.52, 0.07), 0xddd8d0, [
      flags[0] + (i % 5) * 176,
      flags[1],
      176,
      flags[3],
    ])
    b.quad(a(-0.25, -0.32), c(-0.25, -0.32), c(-0.25, 0.07), a(-0.25, 0.07), 0x88796b)
    b.quad(a(0.73, -0.22), c(0.73, -0.22), c(0.52, 0.07), a(0.52, 0.07), 0xada597)
    b.quad(a(3.1, -8.6), c(3.1, -8.6), c(0.73, -0.22), a(0.73, -0.22), white, [
      masonry[0] + i * 126,
      masonry[1],
      126,
      masonry[3],
    ])
    for (const y of [0.232, 1.127]) b.rod(a(0, y), c(0, y), y > 1 ? 0.049 : 0.027, iron)
    b.rod(c(0, 0.07), c(0, 1.16), 0.056, iron)
    b.level = 1
    for (let j = 1; j < 11; j++) {
      const k = i + j / 11
      b.quad(
        edge(k - 0.006, 0, 0.23),
        edge(k + 0.006, 0, 0.23),
        edge(k + 0.006, 0, 1.13),
        edge(k - 0.006, 0, 1.13),
        iron,
      )
    }
    b.level = 0
  }
}

// On the artificial causeway the road is only ~9 m from the waterline.
// Dress the bank in place. A vertical extension of the road apron up to
// the waterline here would cut off the view down to the hulls.
function bend(b: Block, from: number, to: number, edge: number) {
  const side = Math.sign(edge)
  const n = Math.ceil((to - from) / 2.3)
  function section(i: number) {
    const s = from + ((to - from) * i) / n
    const f = b.at(s, 0)
    const rim = Math.abs(edge)
    const y = f.floor(0, edge)
    // The DGM1 shore straightens out north of the last bench.
    const extra = clamp((s - 1697) * 0.084, 0, 2.1)
    // Keep the coping inset around both seating bays. The moving chase
    // camera looks beyond the first one as it returns from the basin.
    const inset =
      side === 1 ? 1 - clamp((s - 1560) / 8, 0, 1) : clamp(Math.min(s - 1638, 1689 - s) / 6, 0, 1)
    const p = (r: number, drop: number) => f.p(0, y + 0.061 - drop, side * r)
    return [
      p(rim, 0),
      p(6.26 + extra - 0.37 * inset, 0.042 * inset),
      p(6.69 + extra - 0.2 * inset, 0.14 + 0.13 * inset),
      p(7.43 + extra, 1.12),
      p(8.43 + extra, 4.27),
      p(9.37 + extra, f.origin[1] + y + 0.38),
    ]
  }
  const [u, v, du, dv] = masonry
  const stops = [0, 0, 0, 0.12, 0.51, 1]
  let a = section(0)
  for (let i = 0; i < n; i++) {
    const c = section(i + 1)
    const strip = (j: number, tone: number, tile?: Tile) =>
      b.quad(a[j + 1], c[j + 1], c[j], a[j], tone, tile)
    strip(0, 0xcecace, [flags[0] + (i % 5) * 176, flags[1], 176, flags[3]])
    strip(1, i % 3 ? 0xa59c8d : 0xaea698)
    for (let j = 2; j < stops.length - 1; j++)
      strip(j, white, [
        u + ((i % 8) * du) / 8,
        v + stops[j] * dv,
        du / 8,
        (stops[j + 1] - stops[j]) * dv,
      ])
    a = c
  }
}

/** Separate pieces as in Marina. A dry or missing basin never gets a quay. */
export function quays(course: Circuit, ground: Ground) {
  const [west, office, east] = harbour()
  const blocks: [string, Block][] = []
  if (afloat(west, ground)) {
    const b = new Block(course, ground)
    const wall = straight(b, [66.12, -0.41], [-196, -0.41], 8.27, [1, 6, 12])
    if (wall) {
      corner(wall, 1614, 4.9, b.at(1618.6, 5.22))
      entrance(b)
      bend(b, 1547, 1614, 5.07)
      lifebuoy(b.at(1598.36, 4.9, Math.PI))
      blocks.push(['Kaimauer · Zollhof', b])
    }
  }
  if (afloat(office, ground) && afloat(east, ground)) {
    const b = new Block(course, ground)
    const head: Anchor = [251.7, 45.55]
    const wall = straight(b, [58.32, 64.6], head, 8.23, [3, 8])
    if (wall && straight(b, head, [249.35, -1.02], 4.01, [1])) {
      corner(wall, 1547, -5.45, b.at(1542.5, -5.54))
      bend(b, 1547, 1614, -5.62)
      bend(b, 1614, 1721, -5.62)
      lifebuoy(b.at(1553.7, -5.45))
      lifebuoy(b.at(1705.06, -5.45))
      blocks.push(['Kaimauer · Binnenbecken', b])
    }
  }
  return blocks
}
