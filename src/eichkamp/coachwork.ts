import * as T from 'three'
import { mix } from '../world/path'

// Metres right, up and forward. Keep the three established body envelopes.
export const cars = [
  {
    kind: 'compact',
    rear: -2.06,
    front: 2.08,
    width: 0.875,
    roof: 1.43,
    belt: 0.933,
    back: -1.032,
    brow: 0.315,
    dash: 1.11,
    axle: 1.319,
    track: 0.757,
    tyre: 0.32,
  },
  {
    kind: 'wagon',
    rear: -2.23,
    front: 2.08,
    width: 0.875,
    roof: 1.55,
    belt: 0.956,
    back: -1.678,
    brow: 0.38,
    dash: 1.113,
    axle: 1.366,
    track: 0.757,
    tyre: 0.33,
  },
  {
    kind: 'van',
    rear: -2.41,
    front: 2.36,
    width: 0.94,
    roof: 1.98,
    belt: 1.133,
    back: -2.193,
    brow: 0.948,
    dash: 1.546,
    axle: 1.52,
    track: 0.822,
    tyre: 0.352,
  },
] as const
type Body = (typeof cars)[number]
const paint = -1,
  glass = -2,
  trim = 0x20262c,
  rubber = 0x171a1c,
  recess = 0x0e1114,
  satin = 0xabb7bb
const rearRadius = (body: Body) => (body.kind === 'van' ? 0.138 : 0.3)
const p = (x: number, y: number, f: number) => new T.Vector3(x, y, -f)
const steps = (n: number, from = 0, to = 1) =>
  Array.from({ length: n + 1 }, (_, i) => mix(from, to, i / n))

/** Indexed sheets. Share the normals around each bend and split them at
 * the creases, the wheel lips, and the seals of the glass. */
class Shell {
  private positions: number[] = []
  private colors: number[] = []
  private finish: number[] = []
  indices: number[] = []
  wheel = 0
  private tint = new T.Color()
  sheet(color: number, rows: T.Vector3[][]) {
    const n = rows[0].length
    const id = this.wheel || (color === paint ? 1 : color === glass ? 3 : color < 0 ? 2 : 0)
    const tint = this.tint.setHex(
      color === paint ? 0xffffff : color === glass ? 0x314858 : Math.abs(color),
    )
    for (let i = 0; i < rows.length; i++)
      for (let j = 0; j < n; j++) {
        const { x, y, z } = rows[i][j]
        const k = this.finish.length
        this.positions.push(x, y, z)
        this.finish.push(id)
        const light = color === paint ? mix(0.42, 1, Math.min(1, Math.max(0, (y - 0.18) / 0.59))) : 1
        this.colors.push(tint.r * light, tint.g * light, tint.b * light)
        if (i && j) {
          this.indices.push(k - n - 1, k - n, k, k, k - 1, k - n - 1)
        }
      }
  }
  quad(color: number, a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3) {
    this.sheet(color, [
      [a, b],
      [d, c],
    ])
  }
  fan(color: number, center: T.Vector3, edge: T.Vector3[]) {
    const base = this.finish.length
    const tint = this.tint.setHex(color)
    for (const vertex of [center, ...edge]) {
      this.positions.push(vertex.x, vertex.y, vertex.z)
      this.finish.push(this.wheel)
      this.colors.push(tint.r, tint.g, tint.b)
    }
    for (let i = 1; i < edge.length; i++) this.indices.push(base, base + i, base + i + 1)
  }
  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('finish', new T.Uint8BufferAttribute(this.finish, 1))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}

function wheel(g: Shell, body: Body, s: number, end: number, near: boolean) {
  const { tyre: r, track, axle } = body
  const van = body.kind === 'van',
    wagon = body.kind === 'wagon'
  const n = near ? 20 : 12
  const point = (a: number, radius: number, depth: number) =>
    p(s * (track + depth), r - 0.006 + radius * Math.sin(a), end * axle + radius * Math.cos(a))
  const ring = (radius: number, depth: number) =>
    steps(n, 0, Math.PI * 2).map((a) => point(a, radius, depth))
  // Match the order of the four independent spring displacements.
  g.wheel = end < 0 ? (s < 0 ? 4 : 5) : s < 0 ? 7 : 6
  const rim = van ? 0.202 : wagon ? 0.217 : 0.207
  const tread = ring(r, 0.074)
  g.sheet(rubber, [ring(r, -0.097), tread])
  g.sheet(0x22262a, near ? [tread, ring(r - 0.027, 0.104), ring(rim, 0.096)] : [tread, ring(rim, 0.096)])
  const disc = ring(rim, 0.096)
  const hub = point(0, 0, 0.085)
  // Fans on the inboard face below the sill and in the recessed barrel.
  const inside = ring(r, -0.097)
  g.fan(0x353c40, hub, disc)
  g.fan(rubber, point(0, 0, -0.097), inside.slice(n / 2))
  if (near) {
    g.sheet(0xc1c9ca, [disc, ring(rim - 0.018, 0.105)])
    g.fan(
      0x929fa5,
      point(0, 0, 0.117),
      steps(8, 0, Math.PI * 2).map((a) => point(a, 0.052, 0.113)),
    )
  }
  const spokes = van ? 8 : wagon ? 5 : 6
  for (let i = 0; i < spokes; i++) {
    const a = (2 * Math.PI * i) / spokes
    const spoke = (r: number, angle: number, d: number) => point(a + angle, r, d)
    const w = van ? 0.192 : wagon ? 0.149 : 0.172
    g.quad(
      van ? 0x9ca5a6 : 0xbfc6c9,
      spoke(0.044, -0.37, 0.11),
      spoke(rim - 0.008, -w, 0.101),
      spoke(rim - 0.008, w, 0.101),
      spoke(0.044, 0.36, 0.11),
    )
    if (near && !van)
      g.quad(
        satin,
        spoke(0.106, 0.09, 0.107),
        spoke(rim - 0.015, 0.24, 0.1),
        spoke(rim - 0.015, 0.32, 0.1),
        spoke(0.112, 0.19, 0.107),
      )
  }
  g.wheel = 0
}

function flanks(g: Shell, body: Body, near: boolean) {
  const { rear, front, axle, width: w, tyre: r, belt, dash } = body
  const van = body.kind === 'van'
  const sill = 0.175,
    arch = r + 0.048
  const seam = (f: number) => belt - 0.017 * f - 0.112 * Math.max(0, f - dash)
  const first = rear + rearRadius(body),
    last = front - 0.3
  for (const s of [-1, 1]) {
    const at = (f: number, y: number, x = 0) => p(s * (w + x), y, f)
    const edge = (f: number) => at(f, seam(f) - 0.085)
    // Lower sill and door skins stop at the two pressed arch returns.
    for (const [a, b] of [
      [first, -axle - arch],
      [-axle + arch, axle - arch],
      [axle + arch, last],
    ]) {
      const section = (f: number) => {
        const bumper = f === first || f === last
        return [
          at(f, sill, -0.056),
          at(f, 0.245, -0.022),
          at(f, 0.44, bumper ? 0.008 : -0.008),
          bumper ? at(f, 0.488, -0.008) : at(f, seam(f) - 0.178, 0.004),
          edge(f),
        ]
      }
      g.sheet(paint, [section(a), section(b)])
      if (a < 0 && b > 0) {
        g.quad(
          trim,
          at(a, sill, -0.054),
          at(b, sill, -0.054),
          at(b, 0.224, -0.025),
          at(a, 0.224, -0.025),
        )
        if (near) {
          const post = van ? 0.194 : -0.145
          for (const [f, lo] of [
            [post, 0.24],
            [dash - 0.214, 0.44],
            [-axle + 0.2, r * 2 + 0.057],
          ]) {
            g.sheet(
              0x343a3e,
              [f - 0.005, f + 0.005].map((v) => [
                at(v, lo, lo < 0.4 ? -0.016 : 0.005),
                at(v, seam(v) - 0.178, 0.011),
                at(v, seam(v) - 0.082, 0.006),
                at(v, seam(v) - 0.043, -0.008),
              ]),
            )
          }
          // Catch light along the crease above the handles, then turn in
          // below the doors instead of ending in a square rocker panel.
          g.sheet(
            paint,
            [a, b].map((u) => [at(u, 0.253, -0.017), at(u, 0.307, -0.004), at(u, 0.347, -0.012)]),
          )
          for (const f of [post + 0.179, van ? -0.126 : -1.036]) {
            const h = seam(f) - 0.147
            g.quad(
              trim,
              at(f - 0.093, h - 0.022, 0.01),
              at(f + 0.092, h - 0.022, 0.01),
              at(f + 0.112, h + 0.008, 0.011),
              at(f - 0.11, h + 0.008, 0.011),
            )
            g.quad(
              satin,
              at(f - 0.095, h, 0.016),
              at(f + 0.094, h, 0.016),
              at(f + 0.077, h + 0.027, 0.016),
              at(f - 0.074, h + 0.027, 0.016),
            )
          }
        }
      }
    }
    for (const end of [-1, 1]) {
      const f = end * axle
      const angles = steps(near ? 12 : 6, Math.PI, 0)
      const cut = angles.map((a) => [f + arch * Math.cos(a), r + (arch + 0.014) * Math.sin(a)])
      cut.unshift([f - arch, sill])
      cut.push([f + arch, sill])
      const lip = cut.map(([u, h]) => at(u, h, h === sill ? -0.056 : 0.009))
      const inner = cut.map(([u, h]) => at(u, h, -0.232))
      g.sheet(recess, [lip, inner])
      g.sheet(recess, [inner.slice(1, -1), cut.slice(1, -1).map(([u]) => at(u, sill, -0.232))])
      const outside = angles.map((a, i) =>
        at(cut[i + 1][0], cut[i + 1][1] + 0.034 * Math.sin(a), -0.003 - 0.004 * Math.sin(a)),
      )
      if (near) g.sheet(van ? trim : paint, [lip.slice(1, -1), outside])
      g.sheet(paint, [near ? outside : lip.slice(1, -1), cut.slice(1, -1).map(([u]) => edge(u))])
      wheel(g, body, s, end, near)
    }
    g.sheet(
      paint,
      [first, dash, last].map((f) => [edge(f), at(f, seam(f) - 0.038, -0.014), at(f, seam(f), -0.067)]),
    )
  }
  g.quad(
    recess,
    p(-w + 0.226, sill, first),
    p(w - 0.226, sill, first),
    p(w - 0.226, sill, last),
    p(-w + 0.226, sill, last),
  )
}

function cabin(g: Shell, body: Body, near: boolean) {
  const { rear, back, brow, dash, roof, width: w, belt } = body
  const van = body.kind === 'van',
    wagon = body.kind === 'wagon'
  const foot = rear + rearRadius(body),
    top = roof - 0.093
  const side = (s: number, f: number, t: number, out = 0) =>
    p(
      s * (w - 0.067 - t * (van ? 0.058 : 0.155) + 0.037 * Math.sin(t * Math.PI) + out),
      mix(belt - 0.017 * f, top, t),
      f,
    )
  // Curved screen edges are shared by roof, windscreen and boot/bonnet.
  const wind = (end: number, t: number, u: number, out = 0) => {
    const f = end < 0 ? mix(foot, back, t) : mix(dash, brow, t)
    const v = side(u, f, t)
    v.z -= end * ((end > 0 ? 0.079 : 0.046) * (1 - u * u) + out)
    v.y += (1 - u * u) * mix(0.018, 0.072, t)
    return v
  }
  const span = near ? [-1, -0.905, -0.67, 0, 0.67, 0.905, 1] : [-1, -0.905, 0, 0.905, 1]
  for (const end of [-1, 1]) {
    const across = (t: number) => span.map((u) => wind(end, t, u))
    const panel = (c: number, l: number, r: number, b: number, h: number, out = 0) => {
      const us = [l, ...span.filter((u) => u > l && u < r), r]
      g.sheet(
        c,
        (near && h - b > 0.25 ? [b, (b + h) / 2, h] : [b, h]).map((t) =>
          us.map((u) => wind(end, t, u, out)),
        ),
      )
    }
    const split = van && end < 0
    const base = split ? 0.155 : 0.064,
      high = split ? 0.884 : 0.927
    const edge = span[span.length - 2]
    panel(split ? paint : trim, -1, 1, 0, base)
    panel(split ? paint : trim, -1, 1, high, 1)
    for (const s of [-1, 1]) {
      panel(paint, s < 0 ? -1 : edge, s < 0 ? -edge : 1, base, high)
      if (split) panel(glass, s < 0 ? -edge : 0.083, s < 0 ? -0.083 : edge, base, high)
    }
    if (split) {
      panel(paint, -0.083, 0.083, base, high)
      panel(trim, -0.012, 0.012, 0, 1, 0.011)
    } else panel(glass, -edge, edge, base, high)
    if (end < 0) {
      if (near && !van) {
        panel(trim, -0.42, 0.24, 0.135, 0.164, 0.015)
        panel(trim, 0.132, 0.262, 0.111, 0.156, 0.024)
      }
      // Tapered spoiler with an unlit high brake strip on the trailing edge.
      const tip = across(1).map((v) => p(v.x * 0.98, v.y - 0.006, -v.z - (van ? 0.036 : 0.105)))
      const lower = tip.map((v) => p(v.x, v.y - 0.043, -v.z))
      g.sheet(paint, [across(1), tip])
      g.sheet(trim, [lower, tip])
      g.sheet(trim, [lower, across(0.91)])
      panel(0xa31922, -0.31, 0.31, 0.944, 0.997, van ? 0.049 : 0.117)
    }
  }
  const head = span.map((u) => wind(1, 1, u)),
    tail = span.map((u) => wind(-1, 1, u))
  const bow = (t: number) =>
    tail.map((v, i) => {
      const q = v.clone().lerp(head[i], t)
      q.y += 0.024 * (1 - span[i] ** 2) * Math.sin(Math.PI * t)
      return q
    })
  g.sheet(paint, near ? [tail, bow(0.28), bow(0.67), head] : [tail, head])
  for (const s of [-1, 1]) {
    // Flush panes and posts, including the fixed quarter light of the estate.
    const band = (
      color: number,
      a: number,
      b: number,
      c: number,
      d: number,
      lo: number,
      hi: number,
      out = 0,
    ) => {
      g.sheet(
        color,
        (near && hi - lo > 0.25 ? [lo, (lo + hi) * 0.5, hi] : [lo, hi]).map((t) => [
          side(s, mix(a, c, t), t, out),
          side(s, mix(b, d, t), t, out),
        ]),
      )
    }
    const post = van ? 0.17 : -0.205
    const sections: [number, number, number][] = [
      [foot, back, paint],
      [foot + (van ? 0.16 : 0.23), back + 0.154, van ? paint : glass],
    ]
    if (wagon) sections.push([-1.26, -1.38, trim], [-1.184, -1.294, glass])
    sections.push(
      [post, post - 0.051, van ? paint : trim],
      [post + 0.105, post + 0.069, glass],
      [dash - 0.125, brow - 0.104, paint],
      [dash, brow, paint],
    )
    for (let i = 1; i < sections.length; i++) {
      const [a, c, color] = sections[i - 1],
        [b, d] = sections[i]
      band(color, a, b, c, d, 0.062, 0.91)
    }
    band(trim, foot, dash, back, brow, 0, 0.062)
    band(paint, foot, dash, back, brow, 0.91, 1)
    if (near) {
      // Slim inner rubber seals frame the panes on the A and D pillars.
      band(trim, dash - 0.148, dash - 0.116, brow - 0.125, brow - 0.097, 0.054, 0.918, 0.005)
      if (!van) band(trim, foot + 0.22, foot + 0.26, back + 0.149, back + 0.189, 0.053, 0.915, 0.005)
      band(trim, foot + 0.185, dash - 0.113, back + 0.153, brow - 0.106, 0.879, 0.917, 0.007)
    }
    if (near && !van)
      band(satin, foot + 0.16, dash - 0.067, back + 0.128, brow - 0.067, 0.005, 0.028, 0.004)
    if (van && near) {
      // Integral emboss in the blank sliding panel, with its roller channel.
      band(0x51585a, foot + 0.124, post - 0.12, back + 0.147, post - 0.15, 0.095, 0.115, 0.014)
      band(trim, post - 0.041, post - 0.023, post - 0.091, post - 0.073, 0.02, 0.95, 0.018)
    }
    if (wagon) {
      const rail = (f: number, h: number) => [
        p(s * 0.529, h - 0.032, f),
        p(s * 0.557, h, f),
        p(s * 0.585, h - 0.032, f),
      ]
      g.sheet(trim, [
        rail(back + 0.033, roof - 0.083),
        rail(back + 0.23, roof + 0.023),
        rail(brow - 0.235, roof + 0.023),
        rail(brow - 0.045, roof - 0.083),
      ])
    }
    const mirror = dash - 0.285,
      h = belt + 0.079
    const cap = (u: number, y: number, d: number) => p(s * (w + u), h + y, mirror + d)
    const profile = (u: number, k: number) => [
      cap(u, -0.055 * k, -0.073 * k),
      cap(u, 0.042 * k, -0.069 * k),
      cap(u, 0.059 * k, 0.024 * k),
      cap(u, 0.017 * k, 0.079 * k),
      cap(u, -0.058 * k, 0.055 * k),
      cap(u, -0.055 * k, -0.073 * k),
    ]
    g.sheet(
      trim,
      near
        ? [
            profile(-0.133, 0.51),
            profile(-0.016, 1),
            profile(0.094, 1),
            profile(0.133, 0.51),
            profile(0.134, 0.02),
          ]
        : [profile(-0.133, 0.7), profile(0.103, 1), profile(0.134, 0.02)],
    )
    if (near) {
      g.sheet(
        paint,
        [-0.021, 0.086, 0.127].map((u) => [
          cap(u, 0.045, -0.066),
          cap(u, 0.064, 0.021),
          cap(u, 0.025, 0.079),
        ]),
      )
      g.quad(
        glass,
        cap(-0.025, -0.04, -0.076),
        cap(0.098, -0.039, -0.076),
        cap(0.091, 0.035, -0.075),
        cap(-0.023, 0.032, -0.075),
      )
    }
  }
  return wind
}

function ends(g: Shell, body: Body, near: boolean, wind: ReturnType<typeof cabin>) {
  const { rear, front, width: w, belt, dash } = body
  const van = body.kind === 'van',
    wagon = body.kind === 'wagon'
  for (const end of [-1, 1]) {
    const tail = end < 0
    const f = tail ? rear : front,
      radius = tail ? rearRadius(body) : 0.3,
      joint = f - end * radius,
      outer = w - 0.213
    const seam = belt - 0.017 * joint - 0.112 * Math.max(0, joint - dash)
    const top = tail ? seam - (van ? 0.018 : 0.049) : seam - 0.077
    const arc = steps(near ? 4 : 2, 0, Math.PI / 2)
    const face = (x: number, y: number, d = 0) => p(x, y, f + end * d)
    const insert = (c: number, l: number, r: number, y: number, h: number, d = 0.009, taper = 0) => {
      g.quad(c, face(l, y, d), face(r, y, d), face(r - taper, y + h, d), face(l + taper, y + h, d))
    }
    for (const s of [-1, 1]) {
      // One wraparound perimeter for the bumper, shoulder and lamp optics.
      const round = (a: number, h: number, d = 0) =>
        p(s * (outer + (0.213 + d) * Math.sin(a)), h, joint + end * (radius + d) * Math.cos(a))
      const row = (y: number, offset: number, rise = 0) => [
        face(0, y, offset),
        ...arc.map((a) => round(a, y + rise * Math.sin(a), offset)),
      ]
      const bumper = row(0.406, 0.008, 0.034)
      const shoulderStart = row(top - 0.085, 0, seam - top)
      const chine = row(0.464, -0.008, 0.024)
      g.sheet(paint, [row(0.219, -0.056, -0.044), row(0.262, -0.022, -0.017), bumper])
      g.sheet(paint, [bumper, chine, shoulderStart])
      if (near) {
        g.sheet(trim, [row(0.434, 0.004, 0.03), row(0.446, 0.002, 0.025)])
        g.sheet(trim, [row(0.214, -0.054, -0.038), row(0.262, -0.019, -0.015)])
      }
      const shoulder = row(top, -0.067, seam - top)
      g.sheet(paint, [shoulderStart, row(top - 0.038, -0.014, seam - top), shoulder])
      const screen = shoulder.map((v) => wind(end, 0, v.x / (w - 0.067)))
      const crease = screen.map((v, i) =>
        v
          .clone()
          .lerp(shoulder[i], tail ? 0.63 : 0.54)
          .add(p(0, i === screen.length - 1 ? 0 : 0.016, 0)),
      )
      g.sheet(paint, [screen, crease, shoulder])
      if (tail && van) {
        // Vertical lamp towers alongside the van's split doors.
        const tower = (c: number, l: number, r: number, y: number, h: number, d: number) =>
          insert(c, s * l, s * r, y, h, d)
        tower(trim, 0.561, 0.719, 0.484, 0.544, 0.005)
        tower(-0x981324, 0.58, 0.705, 0.509, 0.489, 0.011)
        tower(-0xe53e38, 0.605, 0.688, 0.778, 0.204, 0.014)
        tower(0xffc798, 0.58, 0.701, 0.71, 0.056, 0.014)
        const sideStrip = (angle: number) => [round(angle, 0.53, 0.007), round(angle, 0.996, 0.007)]
        g.sheet(-0x8c1722, arc.slice(0, -1).map(sideStrip))
        continue
      }
      const h = top - (tail ? (wagon ? 0.211 : 0.221) : 0.21)
      const inner = tail ? (wagon ? 0.267 : 0.38) : 0.339
      const light = (color: number, lo: number, hi: number, inset: number, d: number) => {
        const lens = (t: number) => [
          face(
            s * (inner + inset + (wagon ? 0.021 : 0.051) * (1 - t)),
            h + t * (tail && wagon ? 0.087 : 0.108),
            d,
          ),
          ...arc.map((a) => round(a, h + t * 0.148 + (0.073 - 0.049 * t) * Math.sin(a), d)),
          p(s * (w + d), h + 0.104 + t * 0.043, joint - end * (van ? 0.022 : wagon ? 0.142 : 0.084)),
        ]
        g.sheet(color, [lens(lo), lens(hi)])
      }
      light(tail ? 0x510f1b : 0x303b43, -0.068, 1.055, 0, 0.006)
      light(tail ? -0x941121 : -0x90a7b5, 0.045, 0.944, 0.019, 0.011)
      if (near) {
        light(tail ? -0xd9272b : -0xfdf6e3, 0.627, 0.865, 0.026, 0.015)
        insert(tail ? 0xe8c5a1 : -0xfff8ed, s * 0.484, s * 0.608, h + 0.032, 0.022, 0.017)
        if (tail) {
          insert(0xa41f2a, s * 0.499, s * 0.645, 0.312, 0.032, 0.011)
          insert(trim, s * 0.524, s * 0.536, h - 0.012, 0.166, 0.019)
          insert(-0xc42a2b, s * 0.617, s * 0.661, h + 0.018, 0.101, 0.017)
          if (!wagon) insert(-0x901322, s * 0.615, s * 0.659, h - 0.079, 0.094, 0.011)
        } else {
          insert(0xf6a039, s * 0.627, s * 0.655, h + 0.032, 0.056, 0.018)
          insert(trim, s * 0.577, s * 0.657, 0.31, 0.095, 0.013)
          insert(satin, s * 0.587, s * 0.643, 0.331, 0.016, 0.018)
        }
      }
    }
    if (tail) {
      insert(trim, -0.654, 0.654, 0.25, 0.068, 0.013, -0.024)
      insert(0x292f33, -0.28, 0.28, 0.468, 0.165, 0.009, 0.016)
      insert(satin, -0.26, 0.26, 0.631, 0.018, 0.012)
      if (near) {
        insert(0x535e66, -0.469, 0.469, 0.358, 0.019, 0.012, 0.025)
        for (const s of [-1, 1]) {
          const line = (u: number) => [
            face(s * (0.446 + u), 0.451, 0.007),
            face(s * (0.524 + u), 0.526, 0.007),
            face(s * (0.524 + u), top - 0.096, 0.007),
          ]
          g.sheet(0x42494e, [line(0), line(0.009)])
        }
        if (wagon) insert(0x4f5659, -0.282, 0.282, top - 0.148, 0.02, 0.009)
      }
      if (van) insert(trim, -0.01, 0.01, 0.65, top - 0.69)
    } else {
      insert(recess, -0.581, 0.581, 0.294, 0.164, 0.012, 0.08)
      insert(trim, -0.326, 0.326, 0.48, top - 0.581, 0.012, -0.025)
      insert(satin, -0.34, 0.34, top - 0.137, 0.021, 0.015)
      if (near) {
        for (const y of [0.324, 0.384, 0.428]) insert(0x515b61, -0.479, 0.479, y, 0.012, 0.016)
        insert(satin, -0.26, 0.26, 0.506, 0.012, 0.017)
      }
    }
    // Neutral plate and registration marks, no real text or badge.
    const y = tail ? 0.481 : 0.337
    insert(0xe4e4da, -0.247, 0.247, y, 0.115, 0.019)
    insert(0x295190, end * 0.201, end * 0.246, y, 0.115, 0.024)
    if (near)
      for (const [i, x] of [-0.182, -0.104, -0.056, 0.018, 0.067, 0.109, 0.158].entries()) {
        const mark = (i + (van ? 1 : wagon ? 2 : 0)) % 3
        insert(0x52565a, end * x, end * (x + (mark === 2 ? 0.027 : 0.017)), y + 0.025, 0.064, 0.025)
        insert(0x666a6c, end * x, end * (x + 0.034), y + 0.024 + 0.022 * mark, 0.017, 0.026)
      }
  }
}

export function coachwork(body: Body) {
  const g = new Shell()
  const draw = (near: boolean) => {
    flanks(g, body, near)
    const wind = cabin(g, body, near)
    ends(g, body, near, wind)
  }
  draw(false)
  const distantCount = g.indices.length
  draw(true)
  const shadowStart = g.indices.length
  // Only this closed 44-triangle hull goes into the directional shadow map.
  const { rear, front, roof, belt, back, brow, dash, width } = body
  const stations = [
    [rear + 0.08, belt - 0.088],
    [rear + rearRadius(body), belt - 0.014],
    [back, roof - 0.057],
    [brow, roof - 0.057],
    [dash, belt - 0.048],
    [front - 0.085, belt - 0.25],
  ]
  const rows = stations.map(([f, h]) => {
    const w = width - (h > belt ? 0.188 : 0.086)
    const a = width - 0.071
    return [p(-a, 0.183, f), p(-w, h, f), p(w, h, f), p(a, 0.183, f), p(-a, 0.183, f)]
  })
  g.sheet(trim, rows)
  for (const row of [rows[0], rows.at(-1)!]) g.quad(trim, row[0], row[1], row[2], row[3])
  const geometry = g.geometry()
  geometry.userData.distantCount = distantCount
  geometry.userData.shadowStart = shadowStart
  return geometry
}
