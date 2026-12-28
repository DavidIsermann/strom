import { clamp, mix, offset, seeded } from '../world/path'
import { type Frame, type Harbour, type Plan, type Point, white } from './geometry'
import { Skin } from './surfaces'

// Eastern approach to the swing bridge, 16.67–16.77 km. Outlines are traced
// from the orthophoto and stored as station and signed offset from the riding
// line. The README lists what is surveyed and what is estimated.
type Knots = readonly (readonly [at: number, value: number])[]
function along(knots: Knots, at: number) {
  const i = knots.findIndex(([a]) => a >= at)
  if (i === 0) return knots[0][1]
  if (i < 0) return knots[knots.length - 1][1]
  const [a, v] = knots[i - 1],
    [b, w] = knots[i]
  return mix(v, w, (at - a) / (b - a))
}
const smooth = (t: number) => {
  const u = clamp(t, 0, 1)
  return u * u * (3 - 2 * u)
}

export const head = { from: 16669.7, kerb: 16706, joint: 16765.1, to: 16770 }
const lane = 2.24

/** South kerb. Real line, drawn in over the last ten metres to meet the narrower deck. */
const kerb: Knots = [
  [head.kerb, -2.3],
  [16710.2, -2.95],
  [16718.8, -4.33],
  [16728.8, -5.65],
  [16737.4, -6.81],
  [16744, -7.2],
  [16751.3, -7.2],
  [16756, -6.6],
  [16761, -5.3],
  [16765, -4.82],
]
/** Back of the pavement: mesh fence, brick house, then the abutment pier. */
export const boundary: Knots = [
  [16669.7, -6.5],
  [16700.5, -6.65],
  [16711, -6.8],
  [16718, -7.7],
  [16724.5, -9],
  [16731, -9.5],
  [16737.4, -10.3],
  [16743.8, -11.1],
  [16749.2, -11.9],
  [16759, -12.6],
  [16763.4, -11.75],
  [16766, -11.7],
]
/** West kerb of Am Hafenkopf as a function of the distance to the right. */
const corner: Knots = [
  [lane, 16749.3],
  [3.4, 16748.4],
  [5.2, 16747.7],
  [10, 16747.4],
  [25.6, 16749.1],
  [45, 16752.1],
]
/** Railing above the harbour slope, continuing beside Am Hafenkopf. */
export const slope: readonly Plan[] = [
  [16764.2, 3.4],
  [16760, 5.2],
  [16756.8, 5.6],
  [16750.4, 6.5],
  [16748.7, 8.2],
  [16748.6, 12],
  [16750.2, 26],
]
// Disused siding, way 1158937044, still let into the carriageway.
const siding: Plan[] = [
  [-7333.7, -12779.1],
  [-7347.3, -12774.6],
  [-7362.9, -12768.8],
  [-7383.5, -12758.1],
  [-7400, -12747.3],
]

export function bridgehead(site: Harbour) {
  const random = seeded(1905)
  const { ground, course } = site
  const place = (s: number, r: number) => {
    const p = course.at(s)
    const { x, z } = offset(p, r)
    return { x, z, ride: p.y, floor: ground(x, z) }
  }
  // Settle from the approach onto the deck, 15 cm below the cycleway.
  const settle = (s: number) => smooth((s - 16761.5) / 4)
  function road(s: number, r: number): Point {
    const { x, z, ride, floor } = place(s, r)
    const d = settle(s)
    const fall = 0.2 * Math.max(0, r - 7)
    return [x, Math.max(floor + mix(0.1, 0.015, d), ride - 0.02 - 0.165 * d - fall), z]
  }
  function pavement(s: number, r: number): Point {
    const step = r < 0 ? smooth((s - head.kerb) / 6) : smooth((r - 2.4) / 1.2)
    const [x, y, z] = road(s, r)
    return [x, y + 0.105 * step, z]
  }
  const raise = ([x, y, z]: Point, h: number): Point => [x, y + h, z]
  const batch = (s: number, level: 0 | 1 | 2 = 0) => {
    const b = site.batch(s)
    b.level = level
    return b
  }

  /** Terrain-following mesh from left to right. Mirrored cells keep the texture seamless. */
  function sheet(
    stations: number[],
    columns: (s: number) => number[],
    at: (s: number, r: number, i: number) => Point,
    paint: (s: number, r: number) => number,
    skin: Skin,
    shade: (s: number, r: number, j: number, n: number) => number,
    level: 0 | 1 = 0,
  ) {
    // Clean asphalt between the wheel tracks and markings of the road tile.
    const plain = skin === Skin.Road
    for (let i = 1; i < stations.length; i++) {
      const b = batch((stations[i - 1] + stations[i]) / 2, level)
      let first = -1
      for (const k of [i - 1, i]) {
        const s = stations[k],
          rs = columns(s)
        rs.forEach((r, j) => {
          const u = j % 2,
            v = k % 2
          const id = b.vertex(
            at(s, r, j),
            paint(s, r),
            skin,
            plain ? 0.07 + 0.39 * u : u,
            plain ? 0.08 + 0.42 * v : v,
            shade(s, r, j, rs.length),
          )
          if (first < 0) first = id
          if (k === i && j) b.link(id - rs.length - 1, id - rs.length, id, id - 1)
        })
      }
    }
  }
  const range = (from: number, to: number, step: number) => {
    const n = Math.max(1, Math.ceil((to - from) / step - 1e-6))
    return Array.from({ length: n + 1 }, (_, i) => mix(from, to, i / n))
  }
  // Rows on every bend of an outline, so that chords of adjoining parts agree.
  const rows = (knots: Knots, from: number, to: number, step: number) => {
    const inside = knots.map(([s]) => s).filter((s) => s > from + 0.2 && s < to - 0.2)
    const bends = [...new Set([from, ...inside, to])]
    return bends.flatMap((s, i) => (i ? range(bends[i - 1], s, step).slice(1) : [s]))
  }
  const patchy = () => 0.86 + random() * 0.14
  const asphalt = 0xcfcec9,
    path = 0xd2cbbd,
    buff = 0xddc6a6

  function surfaces() {
    // Wheel tracks run darker, both edges collect dust from the terminal.
    const wear = (s: number, r: number, j: number, n: number) =>
      patchy() * (j === 0 || j === n - 1 ? 0.88 : 1) * (0.93 + 0.07 * Math.cos(r * 2.6 + s * 0.02))
    const tone = () => asphalt
    sheet(
      [...rows(kerb, head.kerb, 16761, 2.8), ...rows(kerb, 16761, head.to, 1.2).slice(1)],
      (s) => {
        const edge = along(kerb, s) - 0.05
        return Array.from({ length: 4 }, (_, j) => mix(edge, -lane, j / 3))
      },
      (s, r) => raise(road(s, r), s === head.to ? -0.03 : 0),
      tone,
      Skin.Road,
      wear,
    )
    const wide = range(lane, 21, 2.7)
    sheet(range(head.from, 16735, 3.2), () => wide, road, tone, Skin.Road, wear)
    // Junction with the harbour road. Its west edge bends with the kerb.
    const mouth = [...range(lane, 12, 2.4), ...range(12, 45, 5.5).slice(1)]
    sheet(
      range(0, 1, 1 / 5).map((t) => 16735 + t),
      () => mouth,
      (t, r) => road(mix(16735, along(corner, r), t - 16735), r),
      tone,
      Skin.Road,
      wear,
    )

    // Cycle and foot path behind the kerb, brick paving on the abutment.
    const foot = (s: number, r: number, j: number, n: number) =>
      patchy() * (j === 0 ? 0.68 : j === n - 1 ? 0.92 : 1)
    const back = (s: number) => {
      const edge = s < head.kerb ? -lane - 0.02 : along(kerb, s) - 0.12
      return Array.from({ length: 4 }, (_, j) => mix(along(boundary, s) + 0.02, edge, j / 3))
    }
    sheet(
      rows(
        [...kerb, ...boundary].sort((a, b) => a[0] - b[0]),
        head.from,
        16749.2,
        3,
      ),
      back,
      pavement,
      () => path,
      Skin.Road,
      foot,
    )
    sheet(
      rows(
        [...kerb, ...boundary].sort((a, b) => a[0] - b[0]),
        16749.2,
        16765.3,
        1.9,
      ),
      back,
      pavement,
      () => buff,
      Skin.Concrete,
      foot,
    )
    const apron = range(lane, 6.5, 1.42)
    sheet(
      range(0, 1, 1 / 6).map((t) => 16750 + t),
      () => apron,
      (t, r) => {
        // Kerb at one end, railing at the other.
        // The first kerbstone starts clear of the lane. Close the wedge in front of it.
        const near = along(corner, r) + (r < 3 ? -0.06 : 0.15)
        const outer = [...slope].reverse().filter(([, q]) => q <= 6.5)
        const far = along(
          [[lane, 16764.8], ...outer.map(([s, q]) => [q, s] as const).sort((a, b) => a[0] - b[0])],
          r,
        )
        return pavement(mix(near, Math.max(far, near + 0.4), t - 16750), r)
      },
      () => buff,
      Skin.Concrete,
      () => patchy(),
    )

    // Side faces wherever the pavement stands above the harbour slope.
    const curtain = (line: Plan[], lift: number) => {
      for (let i = 1; i < line.length; i++) {
        const [a, c] = [line[i - 1], line[i]].map(([s, r]) => raise(pavement(s, r), lift))
        const foot = (p: Point): Point => [p[0], Math.min(ground(p[0], p[2]) - 0.35, p[1] - 0.2), p[2]]
        batch(line[i][0]).face(foot(a), foot(c), c, a, 0x8b8172, Skin.Concrete, 0.6)
      }
    }
    curtain(
      rows(boundary, head.from, 16765.3, 3).map((s): Plan => [s, along(boundary, s) + 0.02]),
      0,
    )
    curtain(
      slope.slice(0, 4).map(([s, r]): Plan => [s, r + 0.04]),
      0,
    )
  }

  /** Granite kerb in short stones, with the carriageway to the right of the line. */
  function kerbstones(line: Plan[]) {
    const points: Plan[] = []
    for (let i = 1; i < line.length; i++) {
      const [s, r] = line[i - 1],
        [t, q] = line[i]
      const n = Math.max(1, Math.round(Math.hypot(t - s, q - r) / 1.25))
      for (let k = i > 1 ? 1 : 0; k <= n; k++) points.push([mix(s, t, k / n), mix(r, q, k / n)])
    }
    const profile = points.map(([s, r], i) => {
      const [a, c] = points[Math.max(0, i - 1)],
        [d, e] = points[Math.min(points.length - 1, i + 1)]
      const len = Math.hypot(d - a, e - c) || 1
      const back: Plan = [s + ((e - c) / len) * 0.17, r - ((d - a) / len) * 0.17]
      const low = raise(road(s, r), -0.03)
      const top = raise(pavement(...back), 0.006)
      return { low, front: [low[0], Math.max(top[1], low[1] + 0.034), low[2]] as Point, top }
    })
    for (let i = 1; i < profile.length; i++) {
      const a = profile[i - 1],
        d = profile[i],
        b = batch(points[i][0], 1)
      const tint = [0xaaa69c, 0xb8b3a7, 0x9d998f][Math.floor(random() * 3)]
      b.face(a.low, d.low, d.front, a.front, tint, Skin.Solid, 0.55)
      b.face(a.front, d.front, d.top, a.top, tint, Skin.Solid, 0.9)
    }
  }

  /** Flat mark on the asphalt from station s to t, offsets r to q. */
  function mark(s: number, t: number, r: number, q: number, paint: number, lift = 0.012, skew = 0) {
    const n = Math.ceil(Math.max(t - s, q - r) / 2.4)
    const wideMark = q - r > t - s
    for (let i = 0; i < n; i++) {
      const [a, c, d, e] = wideMark
        ? [s, t, mix(r, q, i / n), mix(r, q, (i + 1) / n)]
        : [mix(s, t, i / n), mix(s, t, (i + 1) / n), r, q]
      const lean = (at: number) => ((at - s) / (t - s || 1)) * skew
      batch((s + t) / 2, 1).face(
        raise(road(a, d + lean(a)), lift),
        raise(road(a, e + lean(a)), lift),
        raise(road(c, e + lean(c)), lift),
        raise(road(c, d + lean(c)), lift),
        paint,
      )
    }
  }

  function markings() {
    // Later trench repairs, visible as darker rectangles in the photograph.
    for (const [s, t, r, q] of [
      [16733.6, 16741.2, -5.7, -2.7],
      [16721, 16724.4, 4.6, 7.2],
      [16706.5, 16716, 5.1, 5.75],
      [16743.2, 16746.4, 2.7, 5.1],
    ])
      mark(s, t, r, q, 0x595b5c, 0.007)
    // Give-way line across the harbour road, stop line ahead of the barrier.
    for (let i = 0; i < 6; i++) {
      const s = 16735.9 + i * 2.05
      mark(
        s,
        s + 1.05,
        5.3 - 0.115 * (s - 16735.2),
        5.42 - 0.115 * (s - 16735.2),
        0xd9d6ca,
        0.012,
        -0.12,
      )
    }
    mark(16754.9, 16755.32, along(kerb, 16755) + 0.18, -lane - 0.14, 0xe0ddd1)
    // Steel movement joint in the carriageway and on the south pavement.
    for (const [r, q, y] of [
      [-4.72, -2.32, road],
      [-11.2, -5.02, pavement],
    ] as const)
      for (const [w, tint, h] of [
        [0.24, 0x6d706e, 0.012],
        [0.045, 0x1e2020, 0.02],
      ]) {
        const n = q - r > 3 ? 4 : 2
        for (let i = 0; i < n; i++) {
          const a = mix(r, q, i / n),
            c = mix(r, q, (i + 1) / n)
          const at = (s: number, e: number) => raise(y(s, e), h)
          const s = head.joint
          batch(s, 1).face(at(s - w, a), at(s - w, c), at(s + w, c), at(s + w, a), tint)
        }
      }
    // Inlets beside the kerb and two manhole covers.
    for (const s of [16717, 16733, 16751]) {
      const r = along(kerb, s) + 0.06
      const at = (t: number, q: number) => raise(road(t, q), 0.014)
      batch(s, 2).face(
        at(s, r),
        at(s, r + 0.4),
        at(s + 0.5, r + 0.4),
        at(s + 0.5, r),
        white,
        Skin.Gutter,
      )
    }
    for (const [s, r] of [
      [16748.6, -3.5],
      [16729.4, 3.7],
    ]) {
      const b = batch(s, 2)
      const mid = b.vertex(raise(road(s, r), 0.013), 0x5c5d5a, Skin.Solid, 0.5, 0.5)
      for (let i = 0; i <= 10; i++) {
        const a = (i * Math.PI) / 5
        const id = b.vertex(
          raise(road(s + 0.33 * Math.cos(a), r + 0.33 * Math.sin(a)), 0.013),
          0x474845,
          Skin.Solid,
          0.5,
          0.5,
        )
        if (i) b.triangle(mid, id - 1, id)
      }
    }
  }

  /** Two grooved rails, cut off where the fence and the cycle lane cover them. */
  function rails() {
    for (const gauge of [-0.752, 0.752]) {
      let last: { s: number; pair: (from: number, to: number, h: number) => [Point, Point] } | undefined
      for (let i = 1; i < siding.length; i++) {
        const [x, z] = siding[i - 1],
          [u, v] = siding[i]
        const len = Math.hypot(u - x, v - z),
          dx = (u - x) / len,
          dz = (v - z) / len
        const n = Math.ceil(len / 1.2)
        for (let k = i > 1 ? 1 : 0; k <= n; k++) {
          const px = x + (dx * len * k) / n - dz * gauge,
            pz = z + (dz * len * k) / n + dx * gauge
          const { distance: s } = course.project({ x: px, z: pz })
          const p = course.at(s)
          const r = (pz - p.z) * p.dx - (px - p.x) * p.dz
          if (r < 2.42 || r > 5.95 || s < head.from + 2) {
            last = undefined
            continue
          }
          const pair = (from: number, to: number, h: number): [Point, Point] => {
            const at = (e: number): Point => [px - dz * e, road(s, r)[1] + h, pz + dx * e]
            return [at(from), at(to)]
          }
          if (last)
            for (const [from, to, h, tint] of [
              [-0.1, 0.1, 0.008, 0x2c2a27],
              [-0.036, 0.036, 0.016, 0x8a8175],
            ]) {
              const [a, c] = last.pair(from, to, h),
                [d, e] = pair(from, to, h)
              batch(s, 1).face(a, c, e, d, tint)
            }
          last = { s, pair }
        }
      }
    }
  }

  function stand(s: number, r: number, surface = pavement) {
    const f = site.at(s, r)
    f.y = surface(s, r)[1]
    return f
  }

  /** Square bar between two points in a local frame. */
  function bar(f: Frame, a: Point, c: Point, w: number, paint: number) {
    const d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const len = Math.hypot(...d)
    const [x, y, z] = d.map((v) => v / len)
    const flat = Math.hypot(x, z)
    const side = flat > 0.01 ? [-z / flat, 0, x / flat] : [0, 0, 1]
    const up = [y * side[2] - z * side[1], z * side[0] - x * side[2], x * side[1] - y * side[0]]
    const at = (p: Point, u: number, v: number): Point => [
      p[0] + (side[0] * u + up[0] * v) * w,
      p[1] + (side[1] * u + up[1] * v) * w,
      p[2] + (side[2] * u + up[2] * v) * w,
    ]
    const ring = [
      [-0.5, -0.5],
      [0.5, -0.5],
      [0.5, 0.5],
      [-0.5, 0.5],
    ]
    ring.forEach(([u, v], i) => {
      const [p, q] = ring[(i + 1) % 4]
      f.face(at(a, u, v), at(a, p, q), at(c, p, q), at(c, u, v), paint, Skin.Solid, v < 0 ? 0.7 : 1)
    })
  }

  /** Steel posts and rails at mid range, thin vertical infill only close by.
   * Without a pitch it is an open tubular railing that keeps the harbour in view. */
  function railing(line: Plan[], height: number, paint: number, pitch = 0, inset = 0) {
    for (let i = 1; i < line.length; i++) {
      const [s, r] = line[i - 1],
        [t, q] = line[i]
      const n = Math.max(1, Math.round(Math.hypot(t - s, q - r) / 2.5))
      for (let k = 0; k < n; k++) {
        const a = pavement(mix(s, t, k / n), mix(r, q, k / n) + inset),
          c = pavement(mix(s, t, (k + 1) / n), mix(r, q, (k + 1) / n) + inset)
        const b = batch(mix(s, t, k / n), 1)
        const len = Math.hypot(c[0] - a[0], c[2] - a[2])
        const nx = -(c[2] - a[2]) / len,
          nz = (c[0] - a[0]) / len
        const at = (e: number, h: number, w = 0): Point => [
          mix(a[0], c[0], e / len) + nx * w,
          mix(a[1], c[1], e / len) + h,
          mix(a[2], c[2], e / len) + nz * w,
        ]
        // Both faces of a flat bar. The atlas material is single sided.
        const strip = (e: number, d: number, lo: number, hi: number, w: number, tint = paint) => {
          b.face(at(e, lo, w), at(d, lo, w), at(d, hi, w), at(e, hi, w), tint)
          b.face(at(d, lo, -w), at(e, lo, -w), at(e, hi, -w), at(d, hi, -w), tint, Skin.Solid, 0.8)
        }
        const cap = (h: number, w: number) =>
          b.face(at(0, h, w), at(len, h, w), at(len, h, -w), at(0, h, -w), paint)
        for (const e of i === line.length - 1 && k === n - 1 ? [0, len] : [0]) {
          strip(e - 0.035, e + 0.035, -0.12, height + 0.05, 0.035)
          for (const d of [-0.035, 0.035]) {
            const o = d < 0 ? -0.035 : 0.035
            b.face(
              at(e + d, -0.12, -o),
              at(e + d, -0.12, o),
              at(e + d, height + 0.05, o),
              at(e + d, height + 0.05, -o),
              paint,
            )
          }
        }
        for (const h of [pitch ? 0.12 : height * 0.5, height - 0.05]) {
          strip(0, len, h - 0.02, h + 0.02, 0.02)
          cap(h + 0.02, 0.02)
        }
        if (!pitch) continue
        b.level = 2
        const bars = Math.floor((len - 0.1) / pitch)
        for (let j = 1; j <= bars; j++) {
          const e = (len * j) / (bars + 1)
          strip(e - 0.009, e + 0.009, 0.12, height - 0.05, 0.004)
        }
      }
    }
  }

  /** Rusticated abutment pier with coping and shallow pyramid, as on the west bank. */
  function pier(s: number, r: number) {
    const f = stand(s, r)
    const deep = Math.max(0.5, -f.floor(0, 0) + 0.8)
    f.box(0, (0.36 - deep) / 2, 0, 1.12, 0.36 + deep, 1.12, 0x958a79, Skin.Concrete)
    f.box(0, 0.86, 0, 0.94, 1, 0.94, 0xb0a490, Skin.Concrete)
    f.box(0, 1.44, 0, 1.18, 0.18, 1.18, 0xb5a994)
    f.box(0, 1.62, 0, 0.92, 0.2, 0.92, 0xb0a490)
    const c = 0.46,
      ring: Point[] = [
        [-c, 1.72, c],
        [c, 1.72, c],
        [c, 1.72, -c],
        [-c, 1.72, -c],
      ]
    ring.forEach((p, i) => {
      const [a, b, d] = [p, ring[(i + 1) % 4], [0, 2, 0] as Point].map((v) =>
        f.b.vertex(f.point(...v), 0xaea28d, Skin.Solid, 0.5, 0.5),
      )
      f.b.triangle(a, b, d)
    })
  }

  /** Raised barrier. The boom leans away from the lane; nothing overhangs the road. */
  function barrier(s: number, r: number) {
    const f = stand(s, r),
      out = Math.sign(r)
    f.box(0, 0.04, 0, 0.62, 0.2, 0.62, 0x9d978a, Skin.Concrete)
    f.box(0, 0.62, 0, 0.36, 1.08, 0.36, 0xd8d8d1)
    f.box(0, 1.19, 0, 0.42, 0.07, 0.42, 0x747b7a)
    const foot: Point = [-0.27, 0.72, out * 0.02],
      tip: Point = [-0.27, 6.9, out * 0.38]
    const at = (t: number): Point => [foot[0], mix(foot[1], tip[1], t), mix(foot[2], tip[2], t)]
    // Red and white sheeting on both faces, 0.62 m per field.
    for (let i = 0; i < 10; i++) bar(f, at(i / 10), at((i + 1) / 10), 0.115, i % 2 ? 0xf0eee6 : 0xb92b22)
    f.b.level = 1
    f.box(-0.27, 0.36, 0, 0.13, 0.62, 0.3, 0x4c5353)
    f.box(-0.2, 1, 0, 0.12, 0.22, 0.22, 0x3b4142)
    f.b.level = 2
    f.box(0.185, 0.72, 0, 0.012, 0.6, 0.26, 0xb9bab4)
  }

  /** Signal for the single lane over the bridge, showing green to the rider. */
  function signal(s: number, r: number) {
    const f = stand(s, r)
    f.post(0, 0, -0.15, 3.34, 0.057, 0x8f9795)
    f.b.level = 1
    f.box(-0.02, 2.79, 0, 0.23, 0.96, 0.31, 0x252a2b)
    ;[0x4b1a17, 0x55401a, 0x46f0a0].forEach((paint, i) => {
      const y = 3.09 - i * 0.3
      const ring = Array.from({ length: 10 }, (_, k): Point => {
        const a = (k * Math.PI) / 5
        return [-0.142, y + 0.1 * Math.cos(a), 0.1 * Math.sin(a)]
      })
      const ids = ring.map((p) => f.b.vertex(f.point(...p), paint, Skin.Solid, 0.5, 0.5))
      for (let k = 2; k < ids.length; k++) f.b.triangle(ids[0], ids[k], ids[k - 1])
      f.box(-0.21, y + 0.118, 0, 0.16, 0.014, 0.23, 0x1d2122)
    })
    f.b.level = 2
    f.box(0, 1.05, 0.08, 0.13, 0.2, 0.09, 0xd8ad3c)
  }

  /** Whip-shaped street lamp, arm over the carriageway. */
  function lamp(s: number, r: number) {
    const f = stand(s, r),
      grey = 0xa9b0ae
    f.post(0, 0, -0.2, 1, 0.085, grey)
    f.post(0, 0, 1, 5.4, 0.062, grey, 0.05)
    const curve: Point[] = [
      [0, 5.38, 0],
      [0, 5.92, 0.14],
      [0, 6.2, 0.56],
      [0, 6.3, 1.16],
      [0, 6.32, 1.72],
    ]
    for (let i = 1; i < curve.length; i++) bar(f, curve[i - 1], curve[i], 0.075, grey)
    f.box(0, 6.31, 2, 0.24, 0.12, 0.72, 0xb9bfbc)
    f.box(0, 6.235, 2.02, 0.18, 0.035, 0.54, 0xece6d2)
    const [x, y, z] = f.point(0, 6.18, 2.02)
    site.lamps.push({ x, y, z })
    f.b.level = 2
    f.box(-0.085, 0.72, 0, 0.02, 0.42, 0.1, 0x7e8684)
  }

  /** Rough grass behind the fence and on the crest of the slope. */
  function rough() {
    const straw = [0xa1997a, 0x8f8b66, 0x7b8259, 0xaea388]
    const skin = (s: number, r: number, at: number) => {
      const { x, z, floor } = place(s, r)
      return [x, floor + at, z] as Point
    }
    const cover = (stations: number[], columns: (s: number) => number[]) => {
      sheet(
        stations,
        columns,
        // Tuck the outline into the terrain rather than leaving a hard step.
        (s, r, j) => skin(s, r, j === 0 || j === columns(s).length - 1 ? -0.03 : 0.045),
        () => straw[Math.floor(random() * straw.length)],
        Skin.Solid,
        () => 0.62 + 0.2 * random(),
        1,
      )
    }
    cover(range(16700.5, 16748.6, 1.7), (s) => {
      const edge = along(boundary, s)
      return [edge - 10, edge - 7.6, edge - 5.4, edge - 3.4, edge - 1.6, edge + 0.01]
    })
    cover(range(16749.4, 16760.6, 1.4), (s) => {
      const inner = along(
        [
          [16749.4, 8.6],
          [16750.4, 6.56],
          [16756.8, 5.66],
          [16760, 5.26],
          [16764.2, 3.45],
        ],
        s,
      )
      return range(inner, 19, (19 - inner) / 6)
    })
    const tuft = (s: number, r: number, h: number) => {
      const b = batch(s, 2)
      const paint = straw[Math.floor(random() * straw.length)]
      for (let i = 0; i < 3; i++) {
        const a = random() * Math.PI * 2,
          e = 0.05 + random() * 0.05,
          lean = 0.12 + 0.2 * random()
        const [x, y, z] = skin(s, r, -0.03)
        const c = Math.cos(a),
          d = Math.sin(a)
        const base = [
          [x - c * e, y, z - d * e],
          [x + c * e, y, z + d * e],
          [x - d * lean, y + h * (0.7 + 0.5 * random()), z + c * lean],
        ] as Point[]
        // Separate corners per side. Shared ones would cancel their normals.
        for (const order of [
          [0, 1, 2],
          [1, 0, 2],
        ]) {
          const [k, l, m] = order.map((k) =>
            b.vertex(base[k], paint, Skin.Solid, 0.5, 0.5, k === 2 ? 1 : 0.5),
          )
          b.triangle(k, l, m)
        }
      }
    }
    for (let i = 0; i < 95; i++) {
      const s = 16701 + random() * 47
      tuft(s, along(boundary, s) - 0.12 - random() ** 2 * 5, 0.25 + random() * 0.4)
    }
    for (let i = 0; i < 45; i++) {
      const s = 16751 + random() * 8.6
      tuft(s, 6.9 + random() ** 1.5 * 9, 0.2 + random() * 0.32)
    }
  }

  surfaces()
  kerbstones(kerb.map(([s, r]): Plan => [s, r]))
  kerbstones(range(3.4, 34, 2.4).map((r): Plan => [along(corner, r), r]))
  markings()
  rails()
  rough()
  const fence = 0x56625f
  railing(
    boundary.filter(([s]) => s >= 16700.5 && s <= 16749.2).map(([s, r]): Plan => [s, r]),
    1.85,
    fence,
    0.15,
    0.1,
  )
  railing(
    [
      [16759.3, -12.35],
      [16763.4, -11.75],
    ],
    1.5,
    fence,
    0.15,
  )
  railing([...slope], 1.1, 0x8b9b9a)
  pier(16764, -11.96)
  pier(16764.7, 2.95)
  barrier(16761.7, -7.35)
  barrier(16758, 3.4)
  signal(16757, -7.25)
  signal(16754.4, 3.15)
  lamp(16711, -6.35)
  lamp(16735.2, -9.6)
}
