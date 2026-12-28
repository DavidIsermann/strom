import {
  type Builder,
  type P,
  accent,
  basalt,
  brick,
  clinker,
  iron,
  lead,
  lime,
  oak,
  pi,
  stone,
} from './fabric'
import { tables } from './houses'
import { paintSign } from './lettering'

type Point = { x: number; y: number; z: number }
export type Options = { route: Point[]; eastBank: Point[] }
export type Ground = (x: number, z: number) => number

const pale = stone(0xb3a99b)
const rust = 0x864533
const cable = 0x717777
const green = 0x36554c
const white = 0xe7e5d7
const signal = 0xba402d

type Edge = { x: number; y: number; z: number; angle: number }

/** Intersect the actual smoothed right-bank track at a given northing. The
 * other half of the lap is across the river and must not get a second wall. */
export function cut(line: Point[], z: number, x: number): Edge | undefined {
  let nearest: Edge | undefined,
    gap = 65
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i]
    if (a.z > z || b.z < z || b.z === a.z) continue
    const t = (z - a.z) / (b.z - a.z)
    const at = a.x + (b.x - a.x) * t
    if (Math.abs(x - at) >= gap) continue
    gap = Math.abs(x - at)
    nearest = { x: at, z, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.z - a.z, b.x - a.x) }
  }
  return nearest
}

export function shift(a: Edge, side: number, dy = 0): P {
  return [a.x - side * Math.sin(a.angle), a.y + dy, a.z + side * Math.cos(a.angle)]
}

function rail(m: Builder, a: P, b: P, paint: number, bars = 4) {
  const count = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 2.16)
  const point = (t: number, y: number): P => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t + y,
    a[2] + (b[2] - a[2]) * t,
  ]
  for (let i = 0; i < count; i++) m.beam(point(i / count, -0.14), point(i / count, 1.08), 0.068, paint)
  m.beam(point(0, 1.1), point(1, 1.1), 0.077, paint)
  m.detail(2, () => {
    for (let i = 1; i <= bars; i++) {
      const h = (i * 1.1) / (bars + 1)
      m.beam(point(0, h), point(1, h), 0.025, paint)
    }
  })
}

function wall(m: Builder, a: Edge, b: Edge, side: number, h1: number, h2: number, paint: number) {
  const p = shift(a, side, h1),
    q = shift(b, side, h2)
  const depth = side > 0 ? 0.48 : -0.56
  const p2 = shift(a, side + depth, h1),
    q2 = shift(b, side + depth, h2)
  const bottom = Math.min(a.y, b.y) - 4.5
  const down = (v: P): P => [v[0], bottom, v[2]]
  for (const [u, v] of [
    [p, q],
    [p2, q2],
    [p, p2],
    [q, q2],
  ])
    m.face(paint, u, v, down(v), down(u))
  m.face(pale, p, q, q2, p2)
  const s = side + depth * 0.5
  m.detail(1, () => {
    m.beam(
      shift(a, s, h1),
      shift(b, s, h2),
      Math.abs(depth) + 0.11,
      side > 0 ? brick(0x875741) : pale,
      0.16,
    )
    m.beam(shift(a, s, h1 - 0.21), shift(b, s, h2 - 0.21), Math.abs(depth) + 0.045, 0x59483c, 0.1)
    if (side > 0)
      m.detail(2, () => {
        // A joint is a painted strip over the coping, with no hidden sides.
        const count = Math.ceil(Math.hypot(p[0] - q[0], p[2] - q[2]) / 0.22)
        const across = (u: P, v: P, t: number, offset: number): P => [
          u[0] + (v[0] - u[0]) * t,
          u[1] + (v[1] - u[1]) * t + offset,
          u[2] + (v[2] - u[2]) * t,
        ]
        for (let j = 0; j < count; j++) {
          const t = j / count,
            end = (j + 0.093) / count
          m.face(
            0x5c4e41,
            across(p, q, t, 0.086),
            across(p, q, end, 0.086),
            across(p2, q2, end, 0.086),
            across(p2, q2, t, 0.086),
          )
        }
      })
  })
}

function lantern(m: Builder) {
  m.lamp((3.62 + 4.23) / 2)
  m.round(0, 0, -0.55, 0.61, 0.163, 0.15, iron, 8)
  m.round(0, 0, 0.61, 3.54, 0.088, 0.062, green, 8)
  for (const h of [0.52, 0.95, 2.95, 3.46]) m.round(0, 0, h, h + 0.09, 0.15, 0.13, iron, 8)
  m.round(0, 0, 3.45, 3.62, 0.12, 0.26, iron, 6)
  m.round(0, 0, 3.62, 4.23, 0.245, 0.35, accent(0xf5ddb0, 'lantern'), 6)
  m.round(0, 0, 4.23, 4.49, 0.427, 0.08, iron, 6)
  m.round(0, 0, 4.49, 4.68, 0.068, 0, iron, 6)
  m.detail(2, () => {
    for (let i = 0; i < 6; i++) {
      const a = (i * pi) / 3
      m.beam(
        [0.25 * Math.cos(a), 3.61, 0.25 * Math.sin(a)],
        [0.36 * Math.cos(a), 4.25, 0.36 * Math.sin(a)],
        0.031,
        iron,
      )
    }
  })
}

function anchor(m: Builder) {
  m.round(0, 0, -2.62, 0.88, 1.16, 1.09, clinker, 10)
  m.round(0, 0, 0.88, 1.05, 1.18, 1.18, brick(0x8c5141), 10)
  m.box(0, 1.05, 0, 0.67, 0.085, 0.71, iron)
  m.box(0, 1.08, 0, 0.14, 2.33, 0.16, iron)
  m.box(0, 1.11, 0.61, 0.52, 0.06, 0.29, lead)
  for (const s of [-1, 1]) {
    m.beam([0, 1.26, 0], [0.47 * s, 1.42, 0], 0.16, iron)
    m.beam([0.51 * s, 1.42, 0], [0.85 * s, 1.71, 0], 0.14, iron)
    m.face(iron, [s * 0.49, 1.6, 0.01], [s * 0.89, 1.42, 0.01], [s * 1.11, 2.07, 0.01])
    m.beam([0, 3.05, 0], [0, 2.93, 1.25 * s], 0.083, iron)
    m.round(0, 1.25 * s, 2.85, 3.01, 0.094, 0.084, iron, 6)
  }
  m.detail(2, () => {
    const rim = (i: number): P => [
      0.145 * Math.cos((i * pi) / 6),
      3.49 + 0.15 * Math.sin((i * pi) / 6),
      0,
    ]
    for (let i = 0; i < 12; i++) m.beam(rim(i), rim(i + 1), 0.059, iron)
  })
}

function stairs(m: Builder, width: number, steps: number, rise: number) {
  const length = steps * 0.37
  for (let i = 0; i < steps; i++) m.box(0, -1.23, -(i + 0.5) * 0.37, width, 1.23 + i * rise, 0.373, pale)
  for (const s of [-1, 1]) {
    const x = s * (width * 0.5 - 0.09)
    m.beam([x, -0.33, 0], [x, steps * rise - 0.33, -length], 0.25, basalt, 0.51)
    rail(m, [x, 0, 0], [x, steps * rise, -length], iron, 1)
  }
}

function passengerPier(m: Builder, head: Edge, bank: Point[]) {
  // The mapped landing is at -2585,-7978. Extend it only when required by
  // the simulation's smoothed waterline.
  const shore = cut(bank, -7976, -2575)
  const endX = Math.min(-2585.3, (shore?.x ?? -2575) - 7.7)
  const start = shift(head, 3.88)
  const angle = Math.atan2(-7978 - start[2], endX - start[0])
  const length = Math.hypot(-7978 - start[2], endX - start[0])
  m.at(start[0], 0, start[2], angle, () => {
    const y = head.y
    m.box(0.32, y - 1.6, 0, 1.82, 1.6, 3.75, basalt)
    m.beam([0.3, y - 0.1, 0], [length, 0.91, 0], 2.08, lead, 0.24)
    for (const s of [-1, 1]) {
      const z = 1.09 * s
      rail(m, [0.2, y, z], [length, 1.07, z], lead)
      m.beam([0, y - 0.26, z], [length, 0.8, z], 0.17, iron, 0.37)
      m.detail(2, () => {
        for (let i = 0; i < 12; i++) {
          const t = i / 12
          m.beam(
            [length * t, y + (1 - y) * t + 0.06, z],
            [length * (t + 1 / 12), y + (1 - y) * (t + 1 / 12) + 1.08, z],
            0.053,
            cable,
          )
        }
      })
      for (const d of [-5.3, 5.3]) {
        m.round(length + s * 1.34, d, -1.38, 1.14, 0.28, 0.28, iron, 8)
        m.round(length + s * 1.34, d, 1.14, 1.39, 0.19, 0.19, lead, 8)
      }
      m.box(length, 1.1, 4.98 * s, 0.083, 3.52, 0.083, lead)
      m.box(length, 4.5, 4.98 * s, 0.18, 0.13, 1.26, white)
      m.box(length, 0.93, 5.74 * s, 3.74, 0.19, 0.19, white)
    }
    m.box(length, 0.1, 0, 3.38, 0.88, 11.67, iron)
    m.box(length, 1, 0, 3.66, 0.14, 11.71, lead)
    m.box(length + 1.85, 0.54, 0, 0.13, 0.28, 11.45, white)
    m.detail(1, () => {
      for (let i = -4; i <= 4; i++) m.round(length + 1.99, 1.23 * i, 0.23, 1.16, 0.145, 0.145, iron, 6)
      m.box(0.1, y, 1.48, 0.12, 2.8, 0.12, lead)
      m.box(2.84, y + 0.21, -1.09, 4.51, 0.64, 0.123, 0x214766)
      m.at(2.84, y + 0.34, -1.17, pi, () => paintSign(m, 'WEISSE FLOTTE', 4.12, 0.39, white))
      m.box(0.1, y + 1.92, 1.48, 0.12, 0.91, 0.92, 0x1e537e)
      m.box(0.1, y + 2.35, 1.48, 0.14, 0.53, 0.064, white)
      m.box(0.1, y + 2.08, 1.48, 0.14, 0.068, 0.51, white)
    })
  })
}

/** Local runs are short and monotone in z, unlike the complete lap. */
export function waterfront(m: Builder, options: Options, area: 'landing' | 'quay' | 'burghof') {
  const [from, to] = { landing: [-8150, -7967], quay: [-7967, -7773], burghof: [-7693, -7658] }[area]
  const line = options.route.filter(
    (p) => p.x > -2810 && p.x < -2380 && p.z > from - 18 && p.z < to + 18,
  )
  const station = (z: number) => cut(line, z, -2565 - (z + 7964) * 0.49)
  const quay = (from: number, to: number, section: (a: Edge, b: Edge) => void) => {
    let a = station(from)
    const count = Math.ceil((to - from) / 4)
    for (let i = 1; i <= count; i++) {
      const b = station(from + ((to - from) * i) / count)
      if (a && b) section(a, b)
      a = b
    }
  }
  if (area === 'landing') {
    quay(-8146, -8034, (a, b) => wall(m, a, b, -3.66, 3.53, 3.53, brick(0x8a523e)))
    quay(-8034, -7973, (a, b) => wall(m, a, b, -2.95, 2.79, 2.79, clinker))
    quay(-8043, -7971, (a, b) => rail(m, shift(a, 3.19), shift(b, 3.19), iron, 5))
    const head = station(-7969)
    if (head) passengerPier(m, head, options.eastBank)
  } else if (area === 'quay') {
    quay(-7967, -7949, (a, b) => rail(m, shift(a, 3.23), shift(b, 3.23), iron, 5))
    quay(-7949, -7831, (a, b) => wall(m, a, b, 3.28, 0.79, 0.79, brick(0x8e5842)))
    quay(-7945, -7832, (a, b) => wall(m, a, b, -3.27, 1.22, 1.22, clinker))
    // DOM1 shows an open grass slope from here to the Klever Turm. No wall.
    const start = station(-7827)
    if (start) {
      const p = shift(start, -3.07, 0.07)
      m.at(...p, start.angle, () => stairs(m, 3.04, 13, 0.157))
      const q = shift(start, 4.23)
      m.at(...q, start.angle, () => anchor(m))
    }
    for (const z of [-7957, -7914, -7873, -7834, -7789]) {
      const p = station(z)
      if (p) m.detail(1, () => m.at(...shift(p, z === -7957 ? -3.24 : -3.14), p.angle, () => lantern(m)))
    }
  } else {
    quay(-7693, -7688.53, (a, b) => wall(m, a, b, -4.49, 3.34, 3.34, brick(0x854938)))
    quay(-7685.47, -7658, (a, b) => wall(m, a, b, -4.49, 3.34, 3.34, brick(0x854938)))
    const p = station(-7687)
    if (p) m.at(...shift(p, -3), p.angle, () => stairs(m, 2.47, 20, 0.17))
  }
}

export function dyke(m: Builder, route: Point[], x: number, z: number, length: number, wood = false) {
  const line = route.filter((p) => Math.abs(p.x - x) < 72 && Math.abs(p.z - z) < length + 48)
  let a = cut(line, z - length / 2, x)
  for (let i = 1; i <= length / 4; i++) {
    const b = cut(line, z - length / 2 + 4 * i, x)
    if (a && b) {
      // Small reflectors on the approach side of existing railing posts.
      if ((i - 1) % (wood ? 4 : 2) === 0) {
        const facing = a.angle + pi / 2
        for (const side of wood ? [-3.72] : [-3.18, 3.18]) {
          const point = shift(a, side)
          m.detail(1, () =>
            m.at(...point, facing, () => {
              m.panel(0, 0.76, 0.051, 0.114, 0.206, iron)
              m.panel(0, 0.78, 0.055, 0.087, 0.166, accent(side < 0 ? 0xf0af45 : white, 'reflector'))
            }),
          )
        }
      }
      if (wood) rail(m, shift(a, -3.72), shift(b, -3.72), oak, 1)
      else
        for (const s of [-1, 1]) {
          rail(m, shift(a, 3.18 * s), shift(b, 3.18 * s), green, 2)
          m.beam(shift(a, 3.14 * s, -0.22), shift(b, 3.14 * s, -0.22), 0.48, pale, 0.61)
        }
    }
    a = b
  }
}

/** Fixed slipway, including the submerged end. No boat or river kilometre markers. */
export function slipway(m: Builder, options: Options, ground: Ground) {
  const shore = cut(options.eastBank, -7455, -2892)
  const front: P = [(shore?.x ?? -2892) - 4.4, -0.23, -7462]
  const points: P[] = [
    front,
    [-2882, Math.max(1.11, ground(-2882, -7427)) + 0.13, -7427],
    [-2869, ground(-2869, -7398) + 0.12, -7398],
    [-2842, ground(-2842, -7332) + 0.07, -7332],
  ]
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    m.beam(a, b, 9.28, stone(0x847f76), 0.35)
    for (const s of [-1, 1]) {
      const p: P = [a[0] + 4.16 * s, a[1] + 0.31, a[2] - 1.8 * s]
      const q: P = [b[0] + 4.16 * s, b[1] + 0.31, b[2] - 1.8 * s]
      m.beam(p, q, 0.42, pale, 0.37)
      m.detail(1, () => {
        for (let j = 0; j < 4; j++) {
          const x = p[0] + ((q[0] - p[0]) * j) / 4,
            y = p[1] + ((q[1] - p[1]) * j) / 4,
            z = p[2] + ((q[2] - p[2]) * j) / 4
          m.round(x, z, y, y + 0.82, 0.087, 0.082, iron, 6)
          m.round(x, z, y + 0.62, y + 0.77, 0.089, 0.089, white, 6)
        }
      })
    }
  }
  for (const s of [-1, 1]) {
    const x = front[0] + s * 6.86,
      z = front[2] - s * 3.17
    m.round(x, z, -1.3, 3.67, 0.43, 0.43, rust, 10)
    m.round(x, z, 3.64, 4.33, 0.44, 0.44, white, 10)
    m.round(x, z, 4.31, 4.82, 0.44, 0.44, signal, 10)
  }
  const h = ground(-2885, -7418)
  m.round(-2885, -7418, h - 1, h + 6.5, 0.12, 0.1, lead, 8)
  m.box(-2885, h + 5.23, -7418, 0.91, 1.21, 0.35, iron)
  for (const s of [0, 1])
    m.box(-2885, h + 5.32 + s * 0.61, -7417.78, 0.42, 0.42, 0.12, s ? signal : green)
  m.box(-2883, h - 2, -7413, 2.34, 4.94, 3.34, white)
  m.box(-2883, h + 2.87, -7413, 2.77, 0.27, 3.83, 0x456377)
}

export function terrace(m: Builder) {
  m.box(0, -5, 0, 22.4, 5.04, 10.44, brick(0x844c3b))
  m.box(0, 0.01, 0, 22.73, 0.19, 10.71, stone(0xb5a282))
  m.at(0, 0.23, 2.13, 0, () => tables(m, 5, 4.14, 0xe6d7aa))
  m.at(0, 0.23, -2.04, 0, () => tables(m, 5, 4.14, 0x996547))
  m.detail(1, () => {
    m.box(0, -1.06, 5.31, 5.63, 1.03, 0.22, green)
    m.at(0, -0.84, 5.442, 0, () => paintSign(m, 'BURGHOF', 4.38, 0.55, lime))
    rail(m, [-11, 0.18, 5.21], [11, 0.18, 5.21], iron, 3)
    for (const s of [-1, 1]) m.at(s * 10.91, 0, 4.81, 0, () => lantern(m))
  })
}
