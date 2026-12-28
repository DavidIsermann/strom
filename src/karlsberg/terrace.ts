import { Frame, type Point } from '../am-strom/mesh'
import { course, face, iron, level, pane, quad, quarter, spandrel, type Yard } from './masonry'
import { mix } from '../world/path'
import { lanterns, posts } from './site'

const stone = 0xfff7e9,
  aged = 0xd6c6bf,
  ash = 0xaa999a

/** Real openings in the low perimeter wall. Long uninterrupted capstones
 * preserve its silhouette when the little arches become subpixel. */
function balustrade(yard: Yard, s: Frame, x: number, z: number, length: number) {
  level(yard, 0)
  s.box(x, 3.625, z, length, 0.25, 0.42, aged)
  s.box(x, 4.38, z, length, 0.16, 0.48, stone)
  level(yard, 1)
  const n = Math.round(length / 0.84),
    pitch = length / n
  const o = { bottom: 3.75, r: pitch * 0.28, spring: 4.04, rise: 0.19, steps: 2 }
  for (let i = 0; i < n; i++) {
    const u = x - length / 2 + pitch * (i + 0.5)
    const f = s.shift(u, 0, z + 0.19)
    spandrel(f, o, 4.305, aged)
    f.panel(-pitch * 0.5, 4.023, 0, pitch * 0.45, 0.554, aged, undefined, 0.54)
    quad(f, [-o.r, 3.75, 0], [-o.r, 3.75, -0.38], [-o.r, 4.3, -0.38], [-o.r, 4.3, 0], ash)
    quad(f, [o.r, 3.75, -0.38], [o.r, 3.75, 0], [o.r, 4.3, 0], [o.r, 4.3, -0.38], ash)
    level(yard, 2)
    spandrel(f.shift(0, 0, -0.38), o, 4.305, ash)
    f.panel(-pitch * 0.5, 4.023, -0.38, pitch * 0.45, 0.554, aged)
    level(yard, 1)
  }
}

// z=0 is the foot of the stairs, negative z the top landing. The bottom of
// each flight follows the terrain at its first step, never a floating slab.
function steps(f: Frame, width: number, run: number, n: number, from: number, to: number) {
  for (let i = 0; i < n; i++) {
    const z = (-i * run) / n,
      h = from + ((to - from) * (i + 1)) / n,
      r = width / 2
    const base = from + ((to - from) * i) / n - (i === 0 ? 1 : 0)
    quad(f, [-r, base, z], [r, base, z], [r, h, z], [-r, h, z], aged, 0.53)
    quad(f, [-r, h, z], [r, h, z], [r, h, z - run / n], [-r, h, z - run / n], stone)
    for (const x of [-r, r])
      quad(f, [x, from - 1, z], [x, from - 1, z - run / n], [x, h, z - run / n], [x, h, z], aged, 0.73)
  }
}

/** Shears level profiles onto the pitch of a flight. */
class Ramp extends Frame {
  constructor(
    f: Frame,
    readonly pitch: number,
  ) {
    super(f.block, f.origin, f.angle)
  }
  override p(x: number, y: number, z: number): Point {
    return super.p(x, y + this.pitch * x, z)
  }
}

/** Iron railing above a sloping or level coping, with a few taller finials. */
function railing(yard: Yard, a: [number, number, number], b: [number, number, number], n: number) {
  const { trim: t } = yard
  for (const h of [0.1, 0.42]) t.rod([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.018, iron)
  for (let i = 0; i <= n; i++) {
    const p = a.map((x, k) => mix(x, b[k], i / n))
    t.rod([p[0], p[1] - 0.05, p[2]], [p[0], p[1] + (i % 2 ? 0.5 : 0.62), p[2]], 0.016, iron, 3)
  }
}

/** Square newel with a weathered, rounded cap. */
function newel(s: Frame, x: number, z: number, top: number) {
  const foot = Math.min(s.floor(x, z), s.floor(x + 0.4, z), s.floor(x, z + 0.4)) - 0.3
  const f = s.shift(x, 0, z)
  course(f, foot, foot + 0.62, 0.39, 0.37, ash, 0.6)
  course(f, foot + 0.62, top, 0.34, 0.325, aged)
  f.box(0, top + 0.06, 0, 0.78, 0.13, 0.78, stone)
  f.drum(0, top + 0.12, 0, 0.36, 0.13, aged, 8, 0.29)
  f.drum(0, top + 0.25, 0, 0.29, 0.1, aged, 8, 0.08)
}

/** Arcaded parapet of a side flight, x=0 at its outer foot. The arches stay
 * upright while the string course and the coping follow the steps. */
function parapet(yard: Yard, f: Frame, run: number, from: number, to: number) {
  const slope = (to - from) / run
  const ramp = new Ramp(f.shift(0, from, 0), slope)
  level(yard, 1)
  ramp.box(run / 2, 0.09, 0, run, 0.34, 0.36, aged)
  ramp.box(run / 2, 1.1, 0, run, 0.27, 0.42, stone)
  level(yard, 2)
  const n = 6,
    pitch = run / n
  const o = { bottom: 0, r: pitch * 0.29, spring: 0.62, rise: 0.21, steps: 2 }
  for (let i = 0; i < n; i++) {
    const x = pitch * (i + 0.5)
    const bay = f.shift(x, from + slope * x, 0)
    for (const z of [0.15, -0.15]) {
      const wall = bay.shift(0, 0, z)
      spandrel(wall, o, 1.1, aged)
      for (const sign of [-1, 1]) {
        const u = sign * (o.r + pitch / 2) * 0.5
        wall.panel(u, 0.55, 0, pitch / 2 - o.r, 1.14, aged, undefined, 0.6)
      }
    }
    for (const sign of [-1, 1]) {
      const x = sign * o.r
      quad(bay, [x, 0, 0.15], [x, 0, -0.15], [x, o.spring, -0.15], [x, o.spring, 0.15], ash, 0.7)
    }
  }
}

function stairs(yard: Yard) {
  const s = yard.stone.shift(0.63, 0, 0)
  level(yard, 0)
  s.box(0, 0.29, 13.49, 5.84, 3.42, 2.58, aged)
  const edge = (x: number, z: number) =>
    Math.min(s.floor(x, z), s.floor(x + 1.1, z), s.floor(x - 1.1, z))
  steps(s.shift(0, 0, 19.32), 5.84, 4.54, 12, edge(0, 19.32), 2)
  steps(s.shift(0, 0, 12.2), 5.84, 2.66, 9, 2, 3.5)
  const start = edge(0, 19.32)
  for (const sign of [-1, 1]) {
    level(yard, 1)
    const low = edge(sign * 7.13, 13.5)
    steps(s.shift(sign * 7.13, 0, 13.5, -sign * quarter), 2.56, 4.21, 12, low, 2)
    const cheek = s.shift(2.98 * sign, 0, 0)
    cheek.box(0, 2.56, 12.12, 0.34, 1.94, 0.37, aged)
    // Four newels, two solid cheeks and the open parapets facing the square.
    newel(s, 2.7 * sign, 19.42, start + 1.95)
    newel(s, 7.42 * sign, 14.95, low + 1.75)
    s.box(2.7 * sign, 2.55, 14.86, 0.6, 1.5, 0.5, aged)
    s.box(2.7 * sign, 3.33, 14.86, 0.7, 0.14, 0.6, stone)
    const pitch = (2 - start) / 4.2
    const wall = new Ramp(s.shift(2.7 * sign, start, 19.2, quarter), -pitch)
    // Local +X points away from the tower here, so the wall rises towards −X.
    wall.box(-2.1, 0.34, 0, 4.2, 1.1, 0.42, aged)
    wall.box(-2.1, 0.95, 0, 4.2, 0.14, 0.52, stone)
    // Outer foot to landing. Mirror the frame for the opposite flight.
    const outer = s.shift(sign * 7.13, 0, 14.95, sign < 0 ? 0 : Math.PI)
    parapet(yard, outer, 4.21, low, 2)
    level(yard, 2)
    const x = (u: number) => 0.63 + sign * u
    railing(yard, [x(6.98), low + 1.24, 14.95], [x(3.02), 3.12, 14.95], 12)
    const rail = yard.trim.shift(0.63 + sign * 2.7, 0, 0)
    level(yard, 1)
    for (const [z, y] of [
      [12.16, 2],
      [9.54, 3.5],
    ])
      rail.rod([0, y, z], [0, y + 0.87, z], 0.032, iron)
    rail.rod([0, 2.87, 12.16], [0, 4.37, 9.54], 0.039, iron, 6)
  }
}

export function terrace(yard: Yard) {
  // The mapped podium is slightly off the axis of the upper tower.
  const s = yard.stone.shift(0.42, 0, 0.12)
  level(yard, 0)
  // Cut out the top flight, including its sunken landing.
  s.box(0, 0.55, -1.34, 24, 5.9, 21.52, aged)
  for (const sign of [-1, 1]) {
    const a = sign < 0 ? -12 : 3.13,
      b = sign < 0 ? -2.71 : 12
    s.box((a + b) / 2, 0.55, 10.76, b - a, 5.9, 2.68, aged)
  }
  for (let i = 0; i < 4; i++) {
    const f = face(s, i),
      d = i % 2 ? 12 : 12.1
    level(yard, 0)
    const post = f.shift(12, 0, d)
    course(post, -2.62, 3.39, 1.01, 0.78, aged, 0.59)
    course(post, 3.39, 5.47, 0.78, 0.49, stone)
    post.drum(0, 5.46, 0, 0.56, 0.47, aged, 8, 0.886)
    post.drum(0, 5.91, 0, 0.91, 0.16, stone, 8, 0.86)
    post.drum(0, 6.065, 0, 0.86, 0.12, aged, 8, 0.54)
    const runs =
      i === 0
        ? [
            [-7.355, 9.29],
            [7.565, 8.87],
          ]
        : [[0, 23.98]]
    for (const [x, length] of runs) {
      level(yard, 0)
      f.box(x, 3.37, d, length, 0.26, 0.38, stone)
      balustrade(yard, f, x, d - 0.11, length)
    }
    level(yard, 1)
    const t = face(yard.trim.shift(0.42, 0, 0.12), i, d + 0.016)
    for (const x of i === 0 ? [-8.9, 9.1] : [-8.63, -4.38, -1.22, 1.22, 4.38, 8.63]) {
      const bay = t.shift(x, 0, 0)
      const o = { bottom: 0.42, r: 0.64, spring: 2.39, rise: 0.24, steps: 3 }
      pane(bay, o, 0x282325)
      pane(
        face(yard.glass.shift(0.42, 0, 0.12), i, d + 0.04).shift(x, 0, 0),
        { ...o, r: 0.49, bottom: 0.59, spring: 2.28 },
        0x494142,
      )
      f.box(x, 0.45, d, 0.1 + o.r * 2, 0.18, 0.38, ash)
      level(yard, 2)
      for (let k = -2; k <= 2; k++)
        bay.rod([k * 0.208, 0.48, 0.054], [k * 0.208, 2.49, 0.054], 0.023, iron)
      for (const y of [1.01, 2.08]) bay.rod([-0.52, y, 0.062], [0.52, y, 0.062], 0.029, iron)
      level(yard, 1)
    }
  }
  stairs(yard)
}

// Contact patches use the underlying sampled terrain, or a known flat terrace.
// A transparent falloff makes the edge independent of the ground colouring.
export function contact(
  f: Frame,
  x: number,
  z: number,
  w: number,
  d: number,
  top?: number,
  lift = 0.033,
) {
  const p = (u: number, v: number) => f.p(u, (top ?? f.floor(u, v)) + lift, v)
  const n = top === undefined ? Math.ceil(Math.max(w, d) / 2) : 1
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = x + w * (i / n - 0.5),
        b = z + d * (j / n - 0.5)
      f.block.quad(p(a, b + d / n), p(a + w / n, b + d / n), p(a + w / n, b), p(a, b), 0x241712, [
        (i * 1024) / n,
        ((n - 1 - j) * 1024) / n,
        1024 / n,
        1024 / n,
      ])
    }
}

export function forecourt(yard: Yard) {
  const { stone: s, trim: t, bulbs, shade } = yard
  level(yard, 2)
  contact(shade, 0.4, 0.1, 33, 33, undefined, 0.05)
  contact(shade, 0.6, 15, 12, 14, undefined, 0.05)
  contact(shade, 0, 0, 16, 16, 3.5)
  for (let i = 0; i < posts.length; i++) {
    const [x, z] = posts[i],
      y = t.floor(x, z)
    s.drum(x, y - 0.22, z, 0.215, 0.96, 0xe68e78, 6, 0.193)
    s.drum(x, y + 0.73, z, 0.21, 0.08, aged, 6, 0.155)
    if (i === 0) continue
    const [u, v] = posts[i - 1]
    if (Math.hypot(u - x, v - z) > 4.4) continue // open passage opposite the steps
    const h = t.floor(u, v)
    for (let k = 0; k < 4; k++) {
      const chain = (a: number): [number, number, number] => [
        x + (u - x) * a,
        y + (h - y) * a + 0.64 - 1.16 * a * (1 - a),
        z + (v - z) * a,
      ]
      t.rod(chain(k / 4), chain((k + 1) / 4), 0.022, iron, 3)
    }
  }
  level(yard, 1)
  return lanterns.map(([x, z]) => {
    const y = t.floor(x, z)
    t.drum(x, y - 0.2, z, 0.135, 0.65, iron, 6, 0.1)
    t.drum(x, y + 0.4, z, 0.084, 3.22, 0x525352, 6, 0.05)
    t.drum(x, y + 3.58, z, 0.09, 0.16, iron, 8, 0.21)
    bulbs.drum(x, y + 3.71, z, 0.14, 0.21, 0xffedcf, 8, 0.294)
    bulbs.drum(x, y + 3.92, z, 0.294, 0.209, 0xffedcf, 8, 0.217)
    bulbs.drum(x, y + 4.124, z, 0.218, 0.088, 0xffedcf, 8, 0.07)
    shade.block.level = 2
    contact(shade, x, z, 1.1, 1.1, undefined, 0.05)
    return t.p(x, y + 3.94, z)
  })
}
