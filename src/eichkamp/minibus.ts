import * as T from 'three'
import { mix } from '../world/path'

/** Low-entry minibus of the ring line 349 in metres right, up and forward of
 * the middle of the wheelbase. Overall 7.367 x 2.02 x 2.92 m on a 4.325 m
 * wheelbase, with the rear overhang of 2.015 m from a published road test. */
export const bus = {
  tyre: 0.356,
  axle: 4.325 / 2,
  track: 0.83,
  // Rear doors. The bumper step stands 45 mm behind them.
  rear: -4.133,
  front: 3.189,
  half: 1.01,
  height: 2.92,
} as const
/** Surfaces that the material treats differently. */
export const finish = { plain: 0, paint: 1, lamp: 2, pane: 3, cabin: 4, tube: 5, shade: 6 } as const

type P = readonly [number, number, number]
type Table = readonly (readonly [number, number])[]
const { tyre, axle, rear, front } = bus
const white = 0xf1f2ee,
  yellow = 0xf6c60e,
  plastic = 0x3d4145,
  trim = 0x15181b,
  rubber = 0x191b1d,
  lining = 0x34383d,
  steel = 0xa4aaac,
  cushion = 0x34458c,
  rail = 0xe9bb1c
const arch = 0.42,
  sill = 0.3,
  waist = 0.95,
  belt = 1.4,
  head = 2.34,
  gutter = 2.42
const door = [-0.28, 1.16] as const

function lookup(table: Table, x: number) {
  if (x <= table[0][0]) return table[0][1]
  for (let i = 1; i < table.length; i++) {
    const [a, u] = table[i - 1],
      [b, v] = table[i]
    if (x <= b) return mix(u, v, (x - a) / (b - a))
  }
  return table[table.length - 1][1]
}
/** Half width of the flanks, tapering above the waist. */
const width = (h: number) =>
  lookup(
    [
      [0.28, 0.955],
      [0.42, 0.995],
      [0.8, 1.01],
      [1.2, 1.003],
      [belt, 0.985],
      [2.2, 0.912],
      [gutter, 0.872],
    ],
    h,
  )
const roof = (r: number) =>
  lookup(
    [
      [0, 2.655],
      [0.4, 2.64],
      [0.7, 2.6],
      [0.8, 2.54],
      [0.872, gutter],
    ],
    Math.abs(r),
  )
const inset = (h: number) =>
  lookup(
    [
      [0.28, 0.1],
      [0.36, 0.03],
      [0.5, 0],
      [0.74, 0.01],
      [0.8, 0.03],
      [0.95, 0.07],
      [1.08, 0.13],
      [1.16, 0.2],
    ],
    h,
  )
const steps = (n: number, a = 0, b = 1) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n))
const corner = 0.14
const tail = rear + corner
const lean = (h: number) => Math.max(0, h - 1.2) * 0.045
const noseEdge = (h: number) => front - 0.36 - inset(h)

class Sheets {
  positions: number[] = []
  colors: number[] = []
  finishes: number[] = []
  indices: number[] = []
  wheels: number[] = []
  /** Index of the sprung wheel, in the order of the suspension travel. */
  wheel = 0
  private tint = new T.Color()

  /** Vertices are shared inside a sheet, so its bends are smooth and its
   * outline is a crease. */
  sheet(color: number, rows: P[][], kind = 0, alpha = 1, keep?: (i: number, j: number) => boolean) {
    const base = this.positions.length / 3,
      n = rows[0].length
    const { r, g, b } = this.tint.setHex(color)
    for (const row of rows)
      for (const [x, h, f] of row) {
        // Spray and dust along the lower edge.
        const k = kind === finish.paint ? mix(0.7, 1, T.MathUtils.smoothstep(h, 0.25, 0.95)) : 1
        this.positions.push(x, h, -f)
        this.colors.push(r * k, g * k, b * k, alpha)
        this.finishes.push(kind)
        this.wheels.push(this.wheel)
      }
    for (let i = 1; i < rows.length; i++)
      for (let j = 1; j < n; j++) {
        if (keep && !keep(i - 1, j - 1)) continue
        const k = base + i * n + j
        this.indices.push(k - n - 1, k - n, k, k, k - 1, k - n - 1)
      }
  }
  quad(color: number, a: P, b: P, c: P, d: P, kind = 0, alpha = 1) {
    this.sheet(
      color,
      [
        [a, b],
        [d, c],
      ],
      kind,
      alpha,
    )
  }
  fan(color: number, center: P, edge: P[], kind = 0) {
    this.sheet(color, [edge.map(() => center), edge], kind)
  }
  box(color: number, r: number, h: number, f: number, w: number, t: number, l: number, kind = 0) {
    const at = (a: number, b: number, c: number): P => [
      r + (a * w) / 2,
      h + (b * t) / 2,
      f + (c * l) / 2,
    ]
    for (const s of [-1, 1]) {
      this.quad(color, at(s, -1, -1), at(s, -1, 1), at(s, 1, 1), at(s, 1, -1), kind)
      this.quad(color, at(-1, s, -1), at(1, s, -1), at(1, s, 1), at(-1, s, 1), kind)
      this.quad(color, at(-1, -1, s), at(1, -1, s), at(1, 1, s), at(-1, 1, s), kind)
    }
  }
  pole(color: number, a: P, b: P, radius: number, kind = 0) {
    const along = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    const u = new T.Vector3(along.z, 0.02, -along.x + (along.y > 0.9 ? 1 : 0)).cross(along).normalize()
    const v = u.clone().cross(along)
    const ring = ([x, y, z]: P) =>
      steps(5, 0, Math.PI * 2).map((t): P => {
        const c = Math.cos(t) * radius,
          d = Math.sin(t) * radius
        return [x + u.x * c + v.x * d, y + u.y * c + v.y * d, z + u.z * c + v.z * d]
      })
    this.sheet(color, [ring(a), ring(b)], kind)
  }
}

const at = (s: number, f: number, h: number, out = 0): P => [s * (width(h) + out), h, f]
/** The tail follows the lean of the rear doors. */
const flank = (s: number, f: number, h: number, out = 0): P =>
  at(s, f === tail ? f + lean(h) : f, h, out)

/** Point on the rear end. Columns beyond the doors turn through the corner. */
type Column = { r: number; a: number; s: number }
const columns = (near: boolean, flat: number[]): Column[] => {
  const turn = steps(near ? 4 : 2, Math.PI / 2, 0)
  return [
    ...turn.map((a) => ({ r: 0, a, s: -1 })),
    ...flat.map((r) => ({ r, a: 0, s: 0 })),
    ...[...turn].reverse().map((a) => ({ r: 0, a, s: 1 })),
  ]
}
function back({ r, a, s }: Column, h: number, out = 0): P {
  if (!s) return [r, h, rear + lean(h) - out]
  return [
    s * (width(h) - corner + (corner + out) * Math.sin(a)),
    h,
    rear + corner + lean(h) - (corner + out) * Math.cos(a),
  ]
}
function nose({ r, a, s }: Column, h: number, out = 0): P {
  const f = front - inset(h) + out
  if (!s) return [r, h, f]
  return [s * (width(h) - 0.4 + (0.4 + out) * Math.sin(a)), h, f - 0.36 * (1 - Math.cos(a))]
}
const screen = (q: number, t: number, out = 0): P => [
  q * mix(0.985, 0.887, t),
  mix(belt + 0.05 * (1 - q * q), head, t) + out * 0.6,
  mix(2.27, 1.53, t) + 0.11 * (1 - q * q) + out,
]

function wheels(g: Sheets, near: boolean) {
  const n = near ? 20 : 12
  for (const s of [-1, 1])
    for (const end of [1, -1]) {
      g.wheel = end > 0 ? (s < 0 ? 1 : 2) : s < 0 ? 4 : 3
      const ring = (radius: number, r: number) =>
        steps(n, 0, Math.PI * 2).map((t): P => [
          s * r,
          tyre + radius * Math.sin(t),
          end * axle + radius * Math.cos(t),
        ])
      // Single tyres in front, twins on the driven axle.
      for (const r of end > 0 ? [0.885] : [0.695, 0.905]) {
        g.sheet(rubber, [ring(tyre - 0.018, r - 0.1), ring(tyre, r - 0.08), ring(tyre, r + 0.066)])
        g.sheet(0x25282b, [ring(tyre, r + 0.066), ring(tyre - 0.02, r + 0.088), ring(0.225, r + 0.082)])
        g.sheet(0x131517, [ring(tyre - 0.018, r - 0.1), ring(0.1, r - 0.1)])
      }
      const outer = end > 0 ? 0.967 : 0.987
      const dish = end > 0 ? 0.925 : 0.86
      g.sheet(0x7f8688, [ring(0.225, outer), ring(0.2, outer - 0.012), ring(0.168, dish)])
      g.sheet(0x90979a, [ring(0.168, dish), ring(0.075, dish + 0.012), ring(0.066, outer - 0.02)])
      g.fan(0x4d5356, [s * (outer - 0.012), tyre, end * axle], ring(0.066, outer - 0.02))
      if (!near) continue
      for (let i = 0; i < 8; i++) {
        const hole = (da: number, radius: number): P => {
          const t = (i * Math.PI) / 4 + da
          return [s * (dish + 0.006), tyre + radius * Math.sin(t), end * axle + radius * Math.cos(t)]
        }
        g.quad(0x111315, hole(-0.14, 0.121), hole(0.14, 0.121), hole(0.12, 0.158), hole(-0.12, 0.158))
      }
    }
  g.wheel = 0
}

/** Panes of one flank, front to back limits along the vehicle. */
const panes = (s: number): (readonly [number, number])[] =>
  s > 0
    ? [
        [-3.52, -2.24],
        [-2.16, -0.78],
        [-0.7, -0.4],
      ]
    : [
        [-3.52, -2.12],
        [-2.04, -0.5],
        [-0.42, 0.98],
      ]

type Glaze = (a: P, b: P, c: P, d: P, clear?: number) => void

function flanks(g: Sheets, near: boolean, glaze: Glaze) {
  const lower = [sill, 0.42, 0.6, 0.8, waist]
  for (const s of [-1, 1]) {
    const band = (color: number, a: number, b: number, rows: number[], kind = 0, out = 0) =>
      g.sheet(
        color,
        rows.map((h) => [flank(s, a, h, out), flank(s, b, h, out)]),
        kind,
      )
    const stretches: [number, number][] = [
      [tail, -axle - arch],
      ...(s > 0
        ? ([
            [-axle + arch, door[0]],
            [door[1], axle - arch],
          ] as [number, number][])
        : ([[-axle + arch, axle - arch]] as [number, number][])),
    ]
    for (const [a, b] of stretches) {
      band(white, a, b, lower, finish.paint)
      band(plastic, a, b, [0.61, 0.63, 0.78, 0.8], 0, 0.014)
    }
    // Yellow wing up to the bumper, whose joint runs through the wheel arch.
    const wing = (color: number, rows: number[], kind = 0) =>
      g.sheet(
        color,
        rows.map((h) => [at(s, axle + arch, h), at(s, noseEdge(h), h)]),
        kind,
      )
    wing(plastic, [sill, 0.42, 0.6, 0.76])
    wing(yellow, [0.76, 0.8, waist], finish.paint)
    for (const end of [1, -1]) {
      const c = end * axle
      const arc = steps(near ? 12 : 6, Math.PI, 0).map((t): [number, number] => [
        c + arch * Math.cos(t),
        tyre + arch * Math.sin(t),
      ])
      const cut: [number, number][] = [[c - arch, sill], ...arc, [c + arch, sill]]
      g.sheet(
        end > 0 ? yellow : white,
        [arc.map(([f, h]) => at(s, f, h)), arc.map(([f]) => at(s, f, waist))],
        finish.paint,
      )
      const liner = cut.map(([f, h]): P => [s * 0.56, h, f])
      g.sheet(0x0d0f10, [cut.map(([f, h]) => at(s, f, h)), liner])
      g.fan(0x0d0f10, [s * 0.56, sill, c], liner)
      if (near)
        g.sheet(plastic, [
          arc.map(([f, h]) => at(s, f, h, 0.012)),
          arc.map(([f, h]) => at(s, c + (f - c) * 1.1, tyre + (h - tyre) * 1.1, 0.01)),
        ])
    }
    // Saloon side with a black bonded band around the panes.
    const openings = panes(s)
    const start = openings[0][0] - 0.07,
      end = openings[2][1] + 0.05
    const last = s > 0 ? door[0] : door[1]
    const fs = [tail, start, ...openings.flat(), end, last]
    const hs = [waist, 1.2, 1.36, 1.42, 2.15, 2.21, gutter]
    const grid = hs.map((h) => fs.map((f) => flank(s, f, h)))
    const glazed = (i: number, j: number) => i > 1 && i < 5 && j > 0 && j < fs.length - 2
    const open = (i: number, j: number) => i === 3 && (j === 2 || j === 4 || j === 6)
    g.sheet(white, grid, finish.paint, 1, (i, j) => !glazed(i, j))
    g.sheet(trim, grid, 0, 1, (i, j) => glazed(i, j) && !open(i, j))
    for (const [a, b] of openings) {
      const rim: [number, number][] = [
        [a, 1.42],
        [b, 1.42],
        [b, 2.15],
        [a, 2.15],
        [a, 1.42],
      ]
      if (near)
        g.sheet(lining, [
          rim.map(([f, h]) => at(s, f, h, -0.001)),
          rim.map(([f, h]) => at(s, f, h, -0.062)),
        ])
      glaze(
        at(s, a, 1.42, -0.006),
        at(s, b, 1.42, -0.006),
        at(s, b, 2.15, -0.006),
        at(s, a, 2.15, -0.006),
      )
    }
    // Cab door, front wing and the sloping screen pillar.
    const wave = (h: number) => 1.95 + 0.12 * ((h - waist) / (belt - waist)) ** 2
    const cab = [waist, 1.2, belt]
    g.sheet(
      white,
      cab.map((h) => [at(s, door[1], h), at(s, wave(h), h)]),
      finish.paint,
    )
    g.sheet(
      yellow,
      cab.map((h) => [at(s, wave(h), h), at(s, 2.27, h)]),
      finish.paint,
    )
    g.sheet(
      yellow,
      [0, 0.5, 1].map((u) =>
        [0, 0.5, 1].map((v) => {
          const h = mix(waist, mix(belt, 1.16, v), u)
          return at(s, mix(2.27, noseEdge(h), v), h)
        }),
      ),
      finish.paint,
    )
    const pillar = (color: number, a: P, b: P, kind = 0, lo = 0, hi = 1, out = 0) =>
      g.sheet(
        color,
        [lo, hi].map((t) => {
          const h = mix(belt, head, t)
          return [at(s, mix(a[0], a[1], t), h, out), at(s, mix(b[0], b[1], t), h, out)]
        }),
        kind,
      )
    const b: P = [door[1], door[1], 0],
      c: P = [1.24, 1.24, 0],
      d: P = [2.05, 1.46, 0],
      e: P = [2.27, 1.53, 0]
    pillar(white, b, c, finish.paint)
    pillar(white, d, e, finish.paint)
    pillar(trim, c, d, 0, 0, 0.07)
    pillar(trim, c, d, 0, 0.9, 1)
    const cabPane = (t: number, f: P) => at(s, mix(f[0], f[1], t), mix(belt, head, t), -0.006)
    glaze(cabPane(0.07, c), cabPane(0.07, d), cabPane(0.9, d), cabPane(0.9, c), 0.12)
    band(white, door[1], 1.5, [head, gutter], finish.paint)
    if (s > 0) band(white, door[0], door[1], [head, gutter], finish.paint)
    // Mirrors with a short wide-angle glass below.
    const shell = (u: number, h: number, f: number): P => [s * (1.0 + u), h, f]
    for (const [lo, hi] of [
      [1.43, 1.56],
      [1.575, 1.79],
    ]) {
      const loop = (u: number, k: number) =>
        [
          [lo, 1.86],
          [hi, 1.86],
          [hi, 1.95],
          [(lo + hi) / 2, 1.995],
          [lo, 1.95],
          [lo, 1.86],
        ].map(([h, f]) => shell(u, mix((lo + hi) / 2, h, k), f))
      g.sheet(trim, [loop(0.035, 0.94), loop(0.175, 1), loop(0.198, 0.6)])
      g.quad(
        0x5d6c74,
        shell(0.045, lo + 0.015, 1.856),
        shell(0.183, lo + 0.025, 1.856),
        shell(0.183, hi - 0.025, 1.856),
        shell(0.045, hi - 0.015, 1.856),
      )
    }
    g.box(trim, s * 1.0, 1.48, 1.93, 0.12, 0.07, 0.07)
    if (!near) continue
    // Shut lines, side markers and the two door handles.
    const line = (f: number, lo: number, hi: number) =>
      g.sheet(
        0x6d7274,
        [lo, mix(lo, hi, 0.5), hi].map((h) => [at(s, f - 0.004, h, 0.002), at(s, f + 0.004, h, 0.002)]),
      )
    line(1.21, waist, belt)
    line(1.93, 0.98, belt)
    line(-3.62, waist, 2.4)
    if (s < 0) line(0.98, 0.84, 1.34)
    for (const f of [-3.3, -1.25, ...(s < 0 ? [0.4] : [])])
      g.quad(
        0xe58a22,
        at(s, f, 0.675, 0.018),
        at(s, f + 0.11, 0.675, 0.018),
        at(s, f + 0.11, 0.72, 0.018),
        at(s, f, 0.72, 0.018),
      )
    g.box(trim, s * 1.012, 1.2, 1.36, 0.03, 0.035, 0.17)
    if (s < 0) g.box(0x2a2d30, s * 1.004, 1.12, -3.86, 0.02, 0.17, 0.1)
  }
}

/** Double-leaf outward swinging door, shut during the layover. */
function entrance(g: Sheets, near: boolean, glaze: Glaze) {
  const [a, b] = door
  const middle = (a + b) / 2
  for (const [lo, hi] of [
    [a, middle],
    [middle, b],
  ]) {
    const fs = [lo, lo + 0.06, hi - 0.06, hi]
    const hs = [0.27, 0.4, 1.24, 1.33, 2.24, head]
    const hole = (i: number, j: number) => j === 1 && (i === 1 || i === 3)
    g.sheet(
      trim,
      hs.map((h) => fs.map((f) => at(1, f, h, 0.005))),
      0,
      1,
      (i, j) => !hole(i, j),
    )
    for (const [l, h] of [
      [0.4, 1.24],
      [1.33, 2.24],
    ])
      glaze(at(1, fs[1], l), at(1, fs[2], l), at(1, fs[2], h), at(1, fs[1], h), 0.1)
    if (near) {
      g.pole(rail, [0.9, 0.75, lo + 0.13], [0.84, 1.75, hi - 0.13], 0.016, finish.cabin)
      const seam = lo === a ? hi : lo
      g.quad(
        0x050607,
        at(1, seam - 0.007, 0.28, 0.009),
        at(1, seam + 0.007, 0.28, 0.009),
        at(1, seam + 0.007, head, 0.009),
        at(1, seam - 0.007, head, 0.009),
      )
    }
  }
  g.quad(
    rail,
    at(1, a, 0.272, 0.012),
    at(1, b, 0.272, 0.012),
    at(1, b, 0.295, 0.012),
    at(1, a, 0.295, 0.012),
  )
}

function shell(g: Sheets, near: boolean, glaze: Glaze) {
  // Roof skin, one smooth sheet from gutter to gutter.
  const across = near
    ? [-0.872, -0.8, -0.7, -0.4, 0, 0.4, 0.7, 0.8, 0.872]
    : [-0.872, -0.8, -0.4, 0.4, 0.8, 0.872]
  const cross = (f: number) => across.map((r): P => [r, roof(r), f])
  g.sheet(white, [tail + lean(gutter), -2, 0, 1.5].map(cross), finish.paint)

  const flat = [-0.71, -0.66, -0.11, -0.05, 0.05, 0.11, 0.66, 0.71]
  const col = columns(near, flat)
  const first = col.findIndex((c) => c.r === flat[0])
  const hs = [sill, 0.6, waist, 1.36, 1.42, 2.08, 2.14, gutter]
  const rows = hs.map((h) => col.map((c) => back(c, h)))
  const frame = (i: number, j: number) =>
    i > 2 && i < 6 && ((j >= first && j < first + 3) || (j >= first + 4 && j < first + 7))
  const opening = (i: number, j: number) => i === 4 && (j === first + 1 || j === first + 5)
  g.sheet(white, rows, finish.paint, 1, (i, j) => !frame(i, j))
  g.sheet(trim, rows, 0, 1, (i, j) => frame(i, j) && !opening(i, j))
  const rearAt = (r: number, h: number, out = 0): P => back({ r, a: 0, s: 0 }, h, out)
  for (const s of [-1, 1]) {
    glaze(
      rearAt(s * 0.11, 1.42, -0.006),
      rearAt(s * 0.66, 1.42, -0.006),
      rearAt(s * 0.66, 2.08, -0.006),
      rearAt(s * 0.11, 2.08, -0.006),
    )
    if (!near) continue
    const rim = [
      [0.11, 1.42],
      [0.66, 1.42],
      [0.66, 2.08],
      [0.11, 2.08],
      [0.11, 1.42],
    ]
    g.sheet(lining, [
      rim.map(([r, h]) => rearAt(s * r, h, -0.001)),
      rim.map(([r, h]) => rearAt(s * r, h, -0.055)),
    ])
  }
  // Rolled edge from the rear doors into the roof.
  const brow = col.map((c) => back(c, gutter))
  g.sheet(
    white,
    [
      brow,
      brow.map(([r, h, f]): P => [r * 0.99, mix(h, roof(r), 0.72), f + 0.03]),
      brow.map(([r]): P => [r, roof(r), tail + lean(gutter)]),
    ],
    finish.paint,
  )
  // Bumper with step, upright lamp clusters in the corners.
  g.sheet(
    plastic,
    [
      [sill - 0.02, 0.015],
      [0.34, 0.045],
      [0.55, 0.045],
      [0.59, 0.004],
    ].map(([h, out]) => col.map((c) => back(c, h, out))),
  )
  for (const s of [-1, 1]) {
    const turn = steps(near ? 5 : 2, 0.06, Math.PI / 2).map((a) => ({ r: 0, a, s }))
    const lens = (color: number, lo: number, hi: number, out: number, kind = 0) =>
      g.sheet(
        color,
        [lo, hi].map((h) => turn.map((c) => back(c, h, out))),
        kind,
      )
    lens(0x4c1015, 0.76, 1.42, 0.008)
    lens(0xc4161c, 1.13, 1.4, 0.014, finish.lamp)
    lens(0xd9811f, 1.02, 1.12, 0.014)
    lens(0xdfe1dc, 0.93, 1.01, 0.014)
    lens(0xa8141b, 0.78, 0.92, 0.014, finish.lamp)
  }
  g.quad(
    0x9c1a1f,
    rearAt(-0.16, 2.3, 0.02),
    rearAt(0.16, 2.3, 0.02),
    rearAt(0.16, 2.335, 0.02),
    rearAt(-0.16, 2.335, 0.02),
  )
  // Plate without a registration.
  g.quad(
    0xe6e6de,
    rearAt(-0.62, 0.79, 0.016),
    rearAt(-0.1, 0.79, 0.016),
    rearAt(-0.1, 0.9, 0.016),
    rearAt(-0.62, 0.9, 0.016),
  )
  if (near) {
    const slot = (color: number, a: number, b: number, lo: number, hi: number, out: number) =>
      g.sheet(
        color,
        [lo, mix(lo, hi, 0.5), hi].map((h) => [rearAt(a, h, out), rearAt(b, h, out)]),
      )
    slot(0x4a4e50, -0.006, 0.006, 0.6, 2.38, 0.003)
    slot(0x20304a, -0.62, -0.583, 0.79, 0.9, 0.019)
    slot(trim, -0.54, -0.18, 0.93, 0.965, 0.022)
    slot(trim, 0.09, 0.24, 1.17, 1.21, 0.024)
    slot(0xb7bcba, -0.55, 0.55, 0.515, 0.535, 0.049)
    for (const s of [-1, 1]) {
      slot(0x6d7274, s * 0.728 - 0.004, s * 0.728 + 0.004, 0.6, 2.36, 0.003)
      for (const h of [0.72, 1.5, 2.2])
        g.box(0xd9dbd6, s * 0.752, h, rear + lean(h) + 0.002, 0.06, 0.09, 0.035)
      slot(0x8f1519, s * 0.66 - 0.05, s * 0.66 + 0.05, 0.42, 0.455, 0.049)
    }
  }

  // Nose below, bonnet above.
  const plan = [-0.55, -0.3, 0, 0.3, 0.55]
  const bow = columns(near, plan)
  const loop = (h: number, out = 0) => bow.map((c) => nose(c, h, out))
  g.sheet(
    plastic,
    [sill - 0.02, 0.36, 0.5, 0.74, 0.76].map((h) => loop(h)),
  )
  g.sheet(
    yellow,
    [0.76, 0.8, waist, 1.055, 1.16].map((h) => loop(h)),
    finish.paint,
  )
  const lip = loop(1.16)
  const side = width(1.16)
  const bonnet = [0, 0.3, 0.68, 1].map((u) =>
    lip.map(([r, h, f]): P => {
      const q = r / side
      const [x, y, z] = screen(q, 0)
      const crown = 0.055 * Math.sin(Math.PI * u) * (1 - q ** 4)
      return [mix(x, r, u), mix(y, h, u) + crown, mix(z, f, u)]
    }),
  )
  g.sheet(yellow, bonnet, finish.paint)
  const insert = (color: number, l: number, r: number, lo: number, hi: number, out: number, kind = 0) =>
    g.sheet(
      color,
      [lo, mix(lo, hi, 0.5), hi].map((h) =>
        [l, (l + r) / 2, r].map((x) => nose({ r: x, a: 0, s: 0 }, h, out)),
      ),
      kind,
    )
  insert(0x0c0e0f, -0.5, 0.5, 0.79, 1.07, 0.012)
  insert(0x101213, -0.42, 0.42, 0.62, 0.72, 0.008)
  insert(0xe6e6de, -0.26, 0.26, 0.47, 0.58, 0.02)
  for (const h of near ? [0.84, 0.905, 0.97, 1.035] : [0.905])
    insert(0x767d80, -0.47, 0.47, h, h + 0.016, 0.022)
  for (const s of [-1, 1]) {
    const lens = (color: number, a: number, b: number, lo: number, hi: number, out: number, kind = 0) =>
      g.sheet(
        color,
        [0, 1].map((t) =>
          steps(near ? 4 : 2, a, b).map((q) =>
            nose({ r: 0, a: q, s }, mix(lo + 0.03 * q, hi + 0.035 * q, t), out),
          ),
        ),
        kind,
      )
    lens(0x2c3236, 0, 1.1, 0.855, 1.055, 0.01)
    lens(0xb9c4ca, 0.08, 1.02, 0.875, 1.03, 0.015)
    lens(0xf4f6f4, 0.08, 0.96, 1.005, 1.035, 0.019, finish.lamp)
    lens(0xc5cbcb, 0.1, 0.42, 0.44, 0.56, 0.012)
    lens(0x24282b, 0.16, 0.37, 0.46, 0.53, 0.016)
  }
  if (near) insert(0x20304a, 0.223, 0.26, 0.47, 0.58, 0.023)

  // Raked screen, then the destination box over the cab.
  const qs = near ? [-1, -0.94, -0.6, -0.2, 0.2, 0.6, 0.94, 1] : [-1, -0.94, 0, 0.94, 1]
  const ts = [0, 0.07, 0.5, 0.94, 1]
  const clear = (i: number, j: number) => i > 0 && i < 3 && j > 0 && j < qs.length - 2
  g.sheet(
    trim,
    ts.map((t) => qs.map((q) => screen(q, t))),
    0,
    1,
    (i, j) => !clear(i, j),
  )
  for (let j = 1; j < qs.length - 2; j++)
    for (const i of [1, 2])
      glaze(
        screen(qs[j], ts[i], -0.004),
        screen(qs[j + 1], ts[i], -0.004),
        screen(qs[j + 1], ts[i + 1], -0.004),
        screen(qs[j], ts[i + 1], -0.004),
        0.2,
      )
  const visor = (r: number, h: number, f: number) => qs.map((q): P => [q * r, h, f + 0.03 * (1 - q * q)])
  const crown = qs.map((q): P => [q * 0.8, roof(q * 0.8), 1.5])
  const eaves = [qs.map((q) => screen(q, 1)), visor(0.875, 2.355, 1.63), visor(0.8, 2.61, 1.6), crown]
  g.sheet(white, eaves, finish.paint)
  for (const s of [0, qs.length - 1]) {
    const x = Math.sign(qs[s])
    g.sheet(
      white,
      [
        [eaves[0][s], eaves[1][s], eaves[2][s]],
        [at(x, 1.5, head), at(x, 1.5, gutter), eaves[3][s]],
      ],
      finish.paint,
    )
  }
  g.quad(
    0x07090a,
    [-0.71, 2.375, 1.664],
    [0.71, 2.375, 1.664],
    [0.7, 2.595, 1.638],
    [-0.7, 2.595, 1.638],
  )

  // Air conditioning towards the tail.
  const pod = (f: number, k: number) =>
    [
      [-0.66, 0],
      [-0.6, 0.72],
      [-0.5, 1],
      [0.5, 1],
      [0.6, 0.72],
      [0.66, 0],
    ].map(([r, t]): P => [r, mix(roof(r) - 0.01, bus.height, t * k), f])
  const lid = [
    pod(-2.72, 0.05),
    pod(-2.6, 0.82),
    pod(-2.4, 1),
    pod(-1.2, 1),
    pod(-0.72, 0.62),
    pod(-0.52, 0.04),
  ]
  g.sheet(0x596066, lid)
  if (near)
    for (const f of [-2.2, -1.62])
      for (let i = 0; i < 5; i++) g.box(0x22272a, 0, bus.height - 0.006, f + i * 0.07, 0.78, 0.012, 0.03)
}

function interior(g: Sheets) {
  const { cabin, tube } = finish
  const step = -0.34,
    deck = 0.62
  const floor = (color: number, a: number, b: number, h: number, w = 0.93) =>
    g.quad(color, [-w, h, a], [w, h, a], [w, h, b], [-w, h, b], cabin)
  floor(0x5b5048, tail + 0.06, step, deck)
  floor(0x5b5048, step, 1.22, 0.31)
  floor(0x2c2f32, 1.22, 2.3, 0.56)
  g.quad(
    0x5b5048,
    [-0.93, 0.31, step],
    [0.93, 0.31, step],
    [0.93, deck, step],
    [-0.93, deck, step],
    cabin,
  )
  g.quad(
    rail,
    [-0.93, deck - 0.03, step + 0.004],
    [0.93, deck - 0.03, step + 0.004],
    [0.93, deck + 0.004, step + 0.004],
    [-0.93, deck + 0.004, step + 0.004],
    cabin,
  )
  for (const s of [-1, 1]) {
    const wall = (a: number, b: number, lo: number, hi: number, c = lining) =>
      g.quad(
        c,
        at(s, a, lo, -0.07),
        at(s, b, lo, -0.07),
        at(s, b, hi, -0.07),
        at(s, a, hi, -0.07),
        cabin,
      )
    wall(tail + 0.05, step, deck - 0.1, 1.41)
    if (s < 0) wall(step, 1.2, 0.3, 1.41)
    wall(1.2, 2.24, 0.5, belt)
    // Cove and light strip along each side of the ceiling.
    const cove = (f: number): P[] => [
      [s * 0.86, 2.17, f],
      [s * 0.7, 2.36, f],
      [s * 0.44, 2.41, f],
      [0, 2.42, f],
    ]
    g.sheet(0xb9bdbc, [cove(tail + 0.12), cove(-1), cove(1.46)], cabin)
    g.quad(
      0xfff3df,
      [s * 0.5, 2.392, -3.7],
      [s * 0.42, 2.404, -3.7],
      [s * 0.42, 2.404, 1.1],
      [s * 0.5, 2.392, 1.1],
      tube,
    )
  }
  g.quad(
    lining,
    [-0.86, deck, rear + 0.08],
    [0.86, deck, rear + 0.08],
    [0.84, 1.41, rear + 0.09],
    [-0.84, 1.41, rear + 0.09],
    cabin,
  )

  // Thirteen seats on the raised floor: three rows two plus one, four across.
  const seat = (r: number, f: number, base: number, color = cushion) => {
    g.box(color, r, base + 0.43, f + 0.02, 0.41, 0.07, 0.4, cabin)
    const shape = (out: number) =>
      [
        [0.4, -0.16, 0.2],
        [0.62, -0.2, 0.205],
        [0.92, -0.25, 0.19],
        [1.03, -0.28, 0.15],
      ].map(([h, d, w]): P[] => [
        [r - w, base + h, f + d + out + 0.02],
        [r, base + h, f + d + out],
        [r + w, base + h, f + d + out + 0.02],
      ])
    g.sheet(color, shape(0), cabin)
    g.sheet(0x7d8386, shape(-0.045), cabin)
    g.pole(0x8d9496, [r - 0.15, base + 1.06, f - 0.3], [r + 0.15, base + 1.06, f - 0.3], 0.014, cabin)
    g.box(0x2a2d30, r, base + 0.2, f, 0.09, 0.4, 0.22, cabin)
  }
  for (const f of [-0.86, -1.62, -2.38]) for (const r of [-0.68, -0.25, 0.67]) seat(r, f, deck)
  for (const r of [-0.65, -0.22, 0.22, 0.65]) seat(r, -3.42, deck)
  // Folded seats and the backrest at the wheelchair space.
  for (const f of [-0.02, 0.44, 0.9]) {
    g.box(0x8b9193, -0.88, 0.86, f, 0.07, 0.44, 0.41, cabin)
    g.box(cushion, -0.9, 1.18, f, 0.06, 0.2, 0.4, cabin)
  }
  for (const [r, f, lo] of [
    [0.46, step + 0.05, 0.31],
    [-0.43, step + 0.05, 0.31],
    [0.42, 1.2, 0.31],
    [0.42, -2.02, deck],
  ])
    g.pole(rail, [r, lo, f], [r, 2.4, f], 0.017, cabin)
  for (const s of [-1, 1]) g.pole(rail, [s * 0.4, 2.02, -3.1], [s * 0.4, 2.02, 1.1], 0.015, cabin)
  g.pole(rail, [0.46, 1.1, step + 0.05], [0.9, 1.1, step + 0.05], 0.016, cabin)
  // Driver's place on the left with a half-height screen behind it.
  g.box(lining, -0.5, 0.94, 1.12, 0.84, 0.86, 0.03, cabin)
  seat(-0.47, 1.52, 0.62, 0x2b3038)
  const dash = [
    [0.72, 2.16],
    [1.12, 1.98],
    [1.3, 2.02],
    [1.38, 2.2],
    [1.39, 2.34],
  ]
  g.sheet(
    0x2f3337,
    dash.map(([h, f]) => [-0.92, -0.3, 0.3, 0.92].map((r): P => [r, h, f - 0.03 * Math.abs(r)])),
    cabin,
  )
  g.box(0x4a6b86, 0.02, 1.27, 1.975, 0.26, 0.13, 0.02, tube)
  const rim = steps(12, 0, Math.PI * 2).map((t): P => [
    -0.47 + 0.2 * Math.cos(t),
    1.2 + 0.17 * Math.sin(t),
    1.86 + 0.1 * Math.sin(t),
  ])
  g.sheet(
    0x15181a,
    [rim, rim.map(([r, h, f]): P => [mix(r, -0.47, 0.14), mix(h, 1.2, 0.14), mix(f, 1.86, 0.14)])],
    cabin,
  )
  g.pole(0x15181a, [-0.47, 1.2, 1.86], [-0.47, 1.02, 2.06], 0.03, cabin)
}

/** Boards for the line display, corner points in reading order. */
export const displays: { label: 'Ziel' | 'Linie'; corners: [P, P, P, P] }[] = [
  {
    label: 'Ziel',
    corners: [
      [0.5, 2.374, 1.674],
      [-0.5, 2.374, 1.674],
      [-0.5, 2.594, 1.648],
      [0.5, 2.594, 1.648],
    ],
  },
  {
    label: 'Ziel',
    corners: [
      at(1, -1.86, 1.985, 0.004),
      at(1, -1.18, 1.985, 0.004),
      at(1, -1.18, 2.14, 0.002),
      at(1, -1.86, 2.14, 0.002),
    ],
  },
  {
    label: 'Linie',
    corners: [
      [-0.56, 1.86, rear + lean(1.86) - 0.004],
      [-0.36, 1.86, rear + lean(1.86) - 0.004],
      [-0.36, 2.06, rear + lean(2.06) - 0.004],
      [-0.56, 2.06, rear + lean(2.06) - 0.004],
    ],
  },
]

/** Coarse and detailed bodywork and a closed hull for the shadow map share
 * one index. Real panes for the close range come as a separate sheet. */
export function minibus() {
  const body = new Sheets(),
    glass = new Sheets()
  const draw = (near: boolean) => {
    const glaze: Glaze = near
      ? (a, b, c, d, clear = 0) => glass.quad(0x1b2529, a, b, c, d, finish.pane, 0.52 - clear)
      : (a, b, c, d) => body.quad(0x20292d, a, b, c, d, finish.pane)
    wheels(body, near)
    flanks(body, near, glaze)
    entrance(body, near, glaze)
    shell(body, near, glaze)
    body.quad(0x0c0e0f, [-0.93, 0.27, tail], [0.93, 0.27, tail], [0.93, 0.27, 2.8], [-0.93, 0.27, 2.8])
    if (near) interior(body)
  }
  draw(false)
  const distantCount = body.indices.length
  draw(true)
  const shadowStart = body.indices.length
  const hull = (
    [
      [rear + 0.02, 2.4, 0.86],
      [-3.9, 2.6, 0.8],
      [1.55, 2.6, 0.8],
      [2.3, 1.42, 0.95],
      [3.1, 0.98, 0.72],
    ] as const
  ).map(([f, h, w]): P[] => [
    [-0.93, 0.32, f],
    [-w, h, f],
    [w, h, f],
    [0.93, 0.32, f],
    [-0.93, 0.32, f],
  ])
  body.sheet(trim, hull)
  for (const row of [hull[0], hull[4]]) body.quad(trim, row[0], row[1], row[2], row[3])
  return { body, glass, distantCount, shadowStart }
}
