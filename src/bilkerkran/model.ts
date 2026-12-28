import { Vector3 } from 'three'
import { mix } from '../world/path'
import { finish, Shape, type Vec } from './shape'

type Plan = [number, number]

const silver = 0xa19d94,
  dull = 0x8f897f,
  black = 0x302e2c,
  sooty = 0x55514c,
  stone = 0x8c877b,
  hemp = 0x2b2622,
  white = 0xffffff

/** Metres above the plinth and from the slewing centre, u along the jib.
 * Heights and reach follow DOM1, outline and direction the aerial image. */
export const size = {
  cab: 2.62,
  seam: -0.9,
  tail: -5.1,
  half: 2.46,
  tank: 5.8,
  apex: 9.75,
  reach: 11,
  tip: 12.15,
}
const { cab, seam, tail, half, tank, apex, reach, tip } = size
const shoulder = -3.3
const front = Math.asin(1.05 / cab)
const back = Math.acos(seam / cab)
const roof = (u: number) => 4.45 + (2.4 - u) * 0.136
const deck = 1.2

const arc = (from: number, to: number, n: number, r = cab): Plan[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = mix(from, to, i / n)
    return [r * Math.cos(a), r * Math.sin(a)]
  })
/** Rounded counterweight tank, from the right-hand seam round to the left. */
const rear = (from: number, to: number, n: number, out = 0): Plan[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = mix(from, to, i / n)
    return [seam - (seam - tail + out) * Math.sin(a), (half + out) * Math.cos(a)]
  })
const bend = Math.asin((seam - shoulder) / (seam - tail))

const foot: Vec = [2.4, 4.62, 1]
const crown: Vec = [0.6, apex, 1.03]
/** Points on the lower boom and the top chord, t from 0 to 1, side ±1. */
export const boom = (t: number, side: number, up = 0): Vec => [
  mix(foot[0], reach, t),
  mix(foot[1], tip, t) + up,
  side * mix(foot[2], 0.27, t),
]
const chord = (t: number, side: number, up = 0): Vec => [
  mix(crown[0], reach - 0.3, t),
  mix(crown[1], tip + 0.1, t) + up,
  side * mix(crown[2], 0.3, t),
]
const chordAt = (u: number) => (u - crown[0]) / (reach - 0.3 - crown[0])
/** Slanted posts between both. Station on the boom and lean at the chord. */
const posts = [
  [0.2, 1.5],
  [0.36, 1.3],
  [0.52, 1.05],
  [0.68, 0.75],
  [0.82, 0.45],
]

const sheave = (s: Shape, centre: Vec, r: number, thick: number, n = 16) =>
  s.turned(
    centre,
    [0, 0, 1],
    [
      [0, -thick / 2],
      [r, -thick / 2],
      [r * 0.87, 0],
      [r, thick / 2],
      [0, thick / 2],
    ],
    n,
    finish.iron,
    0x4b4641,
    [0.7, 1, 0.35, 1, 0.7],
  )

function undercarriage(s: Shape, footing: number) {
  s.turned(
    [0, 0, 0],
    [0, 1, 0],
    [
      [2.8, footing],
      [2.8, 0.08],
      [2.75, 0.12],
      [2.1, 0.12],
    ],
    40,
    finish.concrete,
    stone,
    [1, 1, 1, 0.5],
  )
  s.turned(
    [0, 0, 0],
    [0, 1, 0],
    [
      [2.64, 0.11],
      [2.64, 0.17],
      [2.52, 0.18],
      [2.52, 0.25],
      [2.42, 0.25],
      [2.42, 0.11],
    ],
    40,
    finish.iron,
    sooty,
    [0.8, 1, 1, 1.3, 1.3, 0.4],
  )
  // The dark core between the rollers. Everything inside stays hidden.
  s.turned(
    [0, 0, 0],
    [0, 1, 0],
    [
      [2.2, 0.1],
      [2.2, 0.62],
    ],
    24,
    finish.iron,
    0x171615,
    [0.7, 0.3],
  )
  s.turned(
    [0, 0, 0],
    [0, 1, 0],
    [
      [2.2, 0.6],
      [2.66, 0.6],
      [2.66, 0.65],
      [2.58, 0.66],
    ],
    40,
    finish.steel,
    dull,
    [0.3, 0.6, 1, 0.8],
  )
  s.turned(
    [0, 0, 0],
    [0, 1, 0],
    [
      [2.58, 0.65],
      [2.58, 1.12],
    ],
    40,
    finish.riveted,
    dull,
  )
  s.turned(
    [0, 0, 0],
    [0, 1, 0],
    [
      [2.58, 1.12],
      [2.68, 1.13],
      [2.68, deck],
      [2.4, deck + 0.01],
    ],
    40,
    finish.steel,
    dull,
    [0.5, 0.7, 1, 1],
  )
  for (const v of [-1.3, 1.3])
    s.plate(
      [
        [-2.1, 0.68],
        [-2.1, 1.02],
        [-4.1, 1.02],
      ],
      v,
      0.05,
      finish.steel,
      dull,
    )
}

function house(s: Shape) {
  const right = arc(front, back, 14),
    left = arc(-back, -front, 14)
  for (const side of [right, left]) s.wall(side, () => deck, roof, finish.planks, white)
  const eaves = (r: number) => [...arc(front - 0.02, back, 14, r), ...arc(-back, -front + 0.02, 14, r)]
  const over = eaves(cab + 0.09)
  s.wall(over.slice(0, 15), (u) => roof(u) - 0.08, roof, finish.iron, black)
  s.wall(over.slice(15), (u) => roof(u) - 0.08, roof, finish.iron, black)
  s.lid(over, (u) => roof(u) - 0.08, false, finish.iron, black, 0.6)
  s.lid(over, roof, true, finish.sheet, 0x77776e)

  const low = () => 1.02
  const near = rear(0, bend, 5),
    round = rear(bend, Math.PI - bend, 22),
    far = rear(Math.PI - bend, Math.PI, 5)
  let run = s.wall(near, low, () => 5.12, finish.tank, dull)
  run = s.wall(round, low, () => tank, finish.tank, dull, run)
  s.wall(far, low, () => 5.12, finish.tank, dull, run)
  s.lid([...near, ...round, ...far], low, false, finish.steel, dull, 0.45)
  s.lid([...near, ...far], () => 5.12, true, finish.sheet, dull)
  s.wall(
    [
      [seam, -half],
      [seam, half],
    ],
    roof,
    () => 5.12,
    finish.steel,
    dull,
  )
  s.wall(
    [
      [shoulder, -2.02],
      [shoulder, 2.02],
    ],
    () => 5.12,
    () => tank,
    finish.sheet,
    0x8a5b3e,
  )
  const rim = rear(bend - 0.03, Math.PI - bend + 0.03, 22, 0.08)
  s.wall(
    rim,
    () => tank - 0.03,
    () => tank + 0.05,
    finish.iron,
    black,
  )
  s.lid(rim, () => tank - 0.03, false, finish.iron, black, 0.6)
  s.lid(rim, () => tank + 0.05, true, finish.sheet, 0x8d7461)

  // Three by four panes in the timber on either side.
  const a = (37 * Math.PI) / 180,
    b = a + 0.9 / (cab + 0.012)
  for (const pane of [arc(a, b, 4, cab + 0.012), arc(-b, -a, 4, cab + 0.012)])
    s.wall(
      pane,
      () => 2.35,
      () => 3.69,
      finish.glass,
      white,
    )
}

/** Glazed front between the two posts, seen on the whole approach. */
function facade(s: Shape) {
  for (const v of [-1, 1])
    s.beam([2.28, deck, v], [2.28, 4.52, v], 0.34, 0.17, finish.riveted, silver, [0, 0, v])
  s.box([2.12, 4.24, -0.92], [2.46, 4.52, 0.92], finish.steel, silver)
  s.box([2.05, deck, -0.92], [2.56, 1.3, 0.92], finish.steel, dull)
  const sheet = (y0: number, y1: number, kind: 0 | 5, color: number, w = 0.9, u = 2.14) =>
    s.quad(
      new Vector3(u, y0, w),
      new Vector3(u, y0, -w),
      new Vector3(u, y1, -w),
      new Vector3(u, y1, w),
      kind,
      color,
    )
  sheet(1.3, 1.95, finish.steel, dull)
  sheet(1.95, 3.625, finish.glass, white)
  sheet(3.625, 4.24, finish.steel, dull)
  s.beam([2.42, 1.4, -0.86], [2.42, 4.16, 0.86], 0.12, 0.05, finish.steel, sooty, [1, 0, 0])
  s.beam([2.48, 1.4, 0.86], [2.48, 4.16, -0.86], 0.12, 0.05, finish.steel, silver, [1, 0, 0])
  const gusset = (points: Plan[]) => {
    const [a, b, c, d] = points.map(([v, y]) => new Vector3(2.462, y, v))
    s.quad(a, b, c, d, finish.gusset, silver)
  }
  gusset([
    [1.06, 1.3],
    [0.5, 1.3],
    [0.74, 1.58],
    [1.06, 1.9],
  ])
  gusset([
    [-0.5, 1.3],
    [-1.06, 1.3],
    [-1.06, 1.9],
    [-0.74, 1.58],
  ])
  gusset([
    [1.06, 3.7],
    [0.74, 3.98],
    [0.5, 4.26],
    [1.06, 4.26],
  ])
  gusset([
    [-0.74, 3.98],
    [-1.06, 3.7],
    [-1.06, 4.26],
    [-0.5, 4.26],
  ])
}

function frame(s: Shape) {
  for (const k of [-1, 1]) {
    const v = 1.05 * k
    s.beam([-2, 5.02, v], [2.4, 4.6, v], 0.15, 0.32, finish.riveted, silver)
    s.plate(
      [
        [-1.95, 4.9],
        [-0.35, 4.85],
        [-0.35, 5.35],
        [-0.92, 6.2],
        [-1.42, 6.1],
        [-1.95, 5.45],
      ],
      v,
      0.22,
      finish.gusset,
      silver,
    )
    s.beam([-1.3, 5.45, v], [0.42, apex, v], 0.17, 0.44, finish.riveted, silver)
    s.beam([0.66, apex, v], [2.34, 4.75, v], 0.16, 0.3, finish.riveted, silver)
    s.plate(
      Array.from({ length: 12 }, (_, i): Plan => {
        const a = (i * Math.PI) / 6
        return [0.55 + 0.44 * Math.cos(a), apex + 0.02 + (Math.sin(a) < 0 ? 0.68 : 0.4) * Math.sin(a)]
      }),
      v,
      0.23,
      finish.steel,
      silver,
    )
    s.beam([0.6, apex - 0.5, v], [0.85, 4.75, v], 0.07, 0.11, finish.steel, dull)
    s.beam([-0.42, 7.55, v], [2.25, 4.8, v], 0.05, 0.12, finish.steel, dull)
    s.beam([0, 8.6, v * 0.9], [1.35, 4.65, v * 0.9], 0.1, 0.17, finish.steel, dull)
    s.beam(boom(0, k), boom(1, k), 0.14, 0.42, finish.riveted, silver)
    s.beam(chord(0, k), chord(1, k), 0.11, 0.29, finish.steel, silver)
    // Spliced and doubled plates, mostly on the outer side.
    for (const t of [0.42, 0.93])
      s.beam(
        chord(t - 0.025, k, 0.01),
        chord(t + 0.025, k, 0.01),
        0.14,
        0.25,
        finish.gusset,
        dull,
        [0, 1, 0],
        true,
      )
    for (const t of [0.3, 0.64])
      s.beam(boom(t - 0.03, k), boom(t + 0.03, k), 0.17, 0.43, finish.gusset, silver, [0, 1, 0], true)
    for (const [t, lean] of posts) {
      const base = boom(t, k, 0.15)
      s.beam(base, chord(chordAt(base[0] - lean), k, -0.1), 0.07, 0.09, finish.steel, dull)
    }
  }
  const across = (a: Vec, b: Vec, w: number, d: number) => s.beam(a, b, w, d, finish.steel, dull)
  across([0.5, apex - 0.35, -1], [0.5, apex - 0.35, 1], 0.12, 0.2)
  across([-0.42, 7.55, -1], [-0.42, 7.55, 1], 0.1, 0.16)
  across([1.55, 7.1, -1], [1.55, 7.1, 1], 0.1, 0.14)
  across(boom(0.02, -1), boom(0.02, 1), 0.16, 0.36)
  // End plate that closes the head of the boom.
  s.beam(
    [reach + 0.05, tip + 0.02, -0.38],
    [reach + 0.05, tip + 0.02, 0.38],
    0.07,
    0.5,
    finish.steel,
    dull,
    [0, 1, 0],
    true,
  )
}

/** Head sheaves, four falls, bottom block and the forged hook. */
function tackle(s: Shape) {
  const u = reach - 0.42
  for (const v of [-0.13, 0, 0.13]) sheave(s, [u, tip - 0.18, v], 0.38, 0.1)
  const y = 9.15
  for (const v of [-0.12, 0, 0.12]) sheave(s, [u, y, v], 0.33, 0.1, 14)
  for (const [du, v] of [
    [-0.33, -0.07],
    [-0.33, 0.07],
    [0.33, -0.07],
    [0.33, 0.07],
  ])
    s.bar(
      [
        [u + du, y, v],
        [u + du * 1.08, tip - 0.18, v],
      ],
      0.018,
      finish.rope,
      hemp,
      4,
    )
  for (const v of [-0.2, 0.2])
    s.plate(
      [
        [-0.13, -0.68],
        [0.13, -0.68],
        [0.38, -0.12],
        [0.35, 0.14],
        [0.2, 0.34],
        [-0.2, 0.34],
        [-0.35, 0.14],
        [-0.38, -0.12],
      ].map(([a, b]): Plan => [u + a, y + b]),
      v,
      0.035,
      finish.steel,
      sooty,
    )
  for (const k of [-1, 1])
    s.box(
      [u + k * 0.38 - 0.03, y - 0.2, -0.27],
      [u + k * 0.38 + 0.03, y + 0.08, 0.27],
      finish.gusset,
      sooty,
    )
  s.box([u - 0.12, y - 0.7, -0.2], [u + 0.12, y - 0.52, 0.2], finish.iron, black)
  s.bar(
    [
      [0, -0.66],
      [0, -0.88],
      [-0.15, -1.0],
      [-0.21, -1.16],
      [-0.14, -1.33],
      [0.03, -1.4],
      [0.18, -1.32],
      [0.23, -1.16],
      [0.2, -1.04],
    ].map(([a, b]): Vec => [u + a, y + b, 0]),
    0.062,
    finish.iron,
    black,
    6,
  )
}

/** Everything that carries the silhouette and the colours from afar. */
export function structure(footing: number) {
  const s = new Shape()
  undercarriage(s, footing)
  house(s)
  facade(s)
  frame(s)
  tackle(s)
  return s.build()
}

// Capacity plate, a factual marking of the real crane. Strokes on a 2 x 4 grid.
const glyphs: Record<string, number[][]> = {
  T: [
    [0, 4, 2, 4],
    [1, 4, 1, 0],
  ],
  R: [
    [0, 0, 0, 4],
    [0, 4, 2, 4],
    [2, 4, 2, 2],
    [2, 2, 0, 2],
    [1, 2, 2, 0],
  ],
  A: [
    [0, 0, 1, 4],
    [1, 4, 2, 0],
    [0.5, 1.6, 1.5, 1.6],
  ],
  G: [
    [2, 4, 0, 4],
    [0, 4, 0, 0],
    [0, 0, 2, 0],
    [2, 0, 2, 2],
    [2, 2, 1, 2],
  ],
  K: [
    [0, 0, 0, 4],
    [0, 1.6, 2, 4],
    [0.7, 2.4, 2, 0],
  ],
  '3': [
    [0, 4, 2, 4],
    [2, 4, 2, 0],
    [2, 0, 0, 0],
    [0.5, 2, 2, 2],
  ],
  '0': [
    [0, 0, 0, 4],
    [0, 4, 2, 4],
    [2, 4, 2, 0],
    [2, 0, 0, 0],
  ],
}

function lettering(s: Shape) {
  const flat = (
    v0: number,
    y0: number,
    v1: number,
    y1: number,
    half: number,
    u: number,
    color: number,
  ) => {
    const length = Math.hypot(v1 - v0, y1 - y0)
    const dv = ((v1 - v0) / length) * half,
      dy = ((y1 - y0) / length) * half
    const at = (v: number, y: number) => new Vector3(u, y, v)
    // Reading direction is -v, so the winding is mirrored.
    s.quad(
      at(v0 - dv - dy, y0 - dy + dv),
      at(v0 - dv + dy, y0 - dy - dv),
      at(v1 + dv + dy, y1 + dy - dv),
      at(v1 + dv - dy, y1 + dy + dv),
      finish.enamel,
      color,
    )
  }
  flat(0.36, 3.94, -0.36, 3.94, 0.17, 2.165, 0x24211f)
  flat(0.355, 3.94, -0.355, 3.94, 0.152, 2.175, 0xd9d0b8)
  const write = (text: string, y: number, scale: number) => {
    const step = 2.9 * scale
    let v = ((text.length - 1) * step + 2 * scale) / 2
    for (const letter of text) {
      for (const [a, b, c, d] of glyphs[letter] ?? [])
        flat(v - a * scale, y + b * scale, v - c * scale, y + d * scale, 0.0085, 2.185, 0x1d1a18)
      v -= step
    }
  }
  write('TRAGKR', 3.965, 0.024)
  write('30000 KG', 3.825, 0.024)
}

function rollers(s: Shape) {
  const n = 16
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / n
    const c = Math.cos(a),
      d = Math.sin(a)
    s.turned(
      [2.5 * c, 0.42, 2.5 * d],
      [c, 0, d],
      [
        [0.17, -0.09],
        [0.17, 0.06],
        [0.125, 0.065],
        [0.12, 0.02],
        [0, 0.02],
      ],
      10,
      finish.iron,
      0x4a4642,
      [1, 1, 1.2, 0.35, 0.35],
    )
    s.turned(
      [2.5 * c, 0.42, 2.5 * d],
      [c, 0, d],
      [
        [0.05, 0.02],
        [0.05, 0.17],
        [0, 0.17],
      ],
      6,
      finish.iron,
      sooty,
    )
  }
  // Flat ring that keeps the rollers apart.
  s.turned(
    [0, 0, 0],
    [0, 1, 0],
    [
      [2.61, 0.375],
      [2.62, 0.375],
      [2.62, 0.465],
      [2.59, 0.465],
    ],
    40,
    finish.iron,
    0x3b3835,
  )
}

function railings(s: Shape) {
  const rail = (points: Vec[], r = 0.021) => s.bar(points, r, finish.steel, dull)
  const post = (a: Vec, b: Vec) => s.beam(a, b, 0.035, 0.035, finish.steel, dull, [1, 0, 0])
  // Two tall loops on the counterweight tank.
  for (const v of [-0.65, 0.55]) {
    const y = tank + 0.03
    rail([
      [-4.7, y, v],
      [-4.7, y + 0.95, v],
      [-3.5, y + 0.95, v],
      [-3.36, y, v],
    ])
    rail([
      [-4.7, y + 0.48, v],
      [-3.44, y + 0.48, v],
    ])
  }
  // Walkway on top, with a rail on the river side only.
  const side = -1
  const stations = Array.from({ length: 10 }, (_, i) => 0.03 + (i * 0.9) / 9)
  for (const t of stations) post(chord(t, side, 0.1), chord(t, side, 0.98 - 0.25 * t))
  rail([...stations.map((t) => chord(t, side, 0.98 - 0.25 * t)), chord(0.985, side, 0.1)])
  rail(
    stations.map((t) => chord(t, side, 0.55 - 0.13 * t)),
    0.015,
  )
  const plank = (t: number, x: number): Vec => {
    const [u, y, v] = chord(t, 1, -0.11)
    return [u, y, x * v]
  }
  for (const x of [-0.72, -0.36, 0, 0.36, 0.72])
    s.beam(plank(0.01, x), plank(0.86, x), 0.02, 0.035, finish.steel, dull)
  for (let i = 0; i <= 26; i++) {
    const t = 0.01 + (0.85 * i) / 26
    s.beam(plank(t, -0.96), plank(t, 0.96), 0.03, 0.03, finish.steel, dull)
  }
  // Steep steps from the tank up to the apex.
  const step = (t: number, v: number, up = 0): Vec => [
    mix(-1.95, 0.3, t),
    mix(5.15, apex - 0.05, t) + up,
    v,
  ]
  for (const v of [-0.55, 0.05]) {
    s.beam(step(0, v), step(1, v), 0.04, 0.12, finish.steel, dull)
    rail([step(0.03, v), step(0.07, v, 0.75), step(0.97, v, 0.9), step(1.25, v, -0.2)])
    post(step(0.5, v), step(0.5, v, 0.85))
  }
  for (let i = 1; i < 15; i++)
    s.beam(step(i / 15, -0.55), step(i / 15, 0.05), 0.13, 0.025, finish.steel, dull)
}

function lattice(s: Shape) {
  const n = 7
  for (let i = 0; i < n; i++) {
    const a = 0.05 + (0.87 * i) / n,
      b = 0.05 + (0.87 * (i + 1)) / n
    s.beam(boom(a, -1), boom(b, 1), 0.07, 0.035, finish.steel, dull)
    s.beam(boom(a, 1, 0.04), boom(b, -1, 0.04), 0.07, 0.035, finish.steel, dull)
  }
  for (const [t, lean] of posts) {
    const u = boom(t, 1)[0] - lean
    const at = chordAt(u)
    s.beam(chord(at, -1, -0.13), chord(at, 1, -0.13), 0.06, 0.07, finish.steel, dull)
  }
}

/** Rope sheave halfway up the boom and the hoist rope over it. */
function hoist(s: Shape) {
  const [u, y] = boom(0.25, 1)
  const centre: Vec = [u, y + 0.42, 0]
  sheave(s, centre, 0.3, 0.08, 14)
  s.beam(boom(0.25, -1, 0.16), boom(0.25, 1, 0.16), 0.14, 0.1, finish.steel, dull)
  for (const v of [-0.09, 0.09])
    s.plate(
      [
        [u - 0.24, y + 0.2],
        [u + 0.24, y + 0.2],
        [u + 0.07, y + 0.5],
        [u - 0.07, y + 0.5],
      ],
      v,
      0.02,
      finish.steel,
      dull,
    )
  s.bar(
    [
      [1.75, 4.5, 0],
      [u - 0.12, y + 0.7, 0],
      [u + 0.1, y + 0.72, 0],
      [reach - 0.55, tip + 0.18, 0],
    ],
    0.02,
    finish.rope,
    hemp,
    4,
  )
  // Hood over the opening for the rope in the roof.
  s.box([1.3, 4.5, -0.45], [2.05, 4.92, 0.45], finish.sheet, dull)
  for (const k of [-1, 1]) {
    s.turned(
      [foot[0], foot[1], 1.02 * k],
      [0, 0, k],
      [
        [0.15, 0],
        [0.15, 0.13],
        [0, 0.13],
      ],
      10,
      finish.iron,
      sooty,
    )
    for (const [a, b] of [
      [0.42, 0.02],
      [0.72, 0.16],
    ])
      s.turned(
        [a, apex + b, 1.05 * k],
        [0, 0, k],
        [
          [0.075, 0.1],
          [0.075, 0.18],
          [0, 0.18],
        ],
        8,
        finish.iron,
        sooty,
      )
  }
}

function sashes(s: Shape) {
  const a = (37 * Math.PI) / 180,
    b = a + 0.9 / cab
  for (const k of [-1, 1]) {
    const at = (t: number, y: number): Vec => [2.645 * Math.cos(t), y, k * 2.645 * Math.sin(t)]
    const c = (a + b) / 2
    for (const y of [2.33, 3.71])
      for (const [p, q] of [
        [a, c],
        [c, b],
      ])
        s.beam(at(p, y), at(q, y), 0.06, 0.055, finish.steel, sooty)
    for (const t of [a, b]) s.beam(at(t, 2.3), at(t, 3.74), 0.055, 0.055, finish.steel, sooty, at(t, 0))
  }
}

/** Thin parts, complete from 178 m to the camera. */
export function fittings() {
  const s = new Shape(true)
  rollers(s)
  railings(s)
  lattice(s)
  hoist(s)
  sashes(s)
  lettering(s)
  return s.build()
}
