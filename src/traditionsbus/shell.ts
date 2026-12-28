import { axles, bus, nose, tail } from './dimensions'
import { Fabric, finish, v, type Coat, type Node } from './fabric'
import {
  cell,
  dome,
  front,
  gasket,
  halfWidth,
  left,
  line,
  node,
  pane,
  plate,
  rail,
  reach,
  rear,
  right,
  span,
  type Hole,
  type Surface,
} from './surface'
import { sheet } from './lettering'

const beige: Coat = [0xd9c083, finish.paint]
const shade: Coat = [0xc5ad75, finish.paint]
const roofing: Coat = [0xdfd0a2, finish.paint]
const rubber: Coat = [0x17191a, finish.matt]
const seam: Coat = [0x6d6146, finish.matt]
const under: Coat = [0x1b1c1d, finish.matt]
const chrome: Coat = [0xc9cdcb, finish.chrome]
const alloy: Coat = [0xb6b8b2, finish.chrome]
const amber: Coat = [0xd9760e, finish.amber]
const red: Coat = [0xa8160f, finish.tail]
const glass: Coat = [0xffffff, finish.matt]

const skirt = 0.36,
  haunch = 1.3,
  sill = 1.52,
  lintel = 2.27,
  waist = 3.17,
  cornice = 3.84
const lowRows = [skirt, 0.55, 0.8, 1.05, haunch, sill, 1.89, lintel]
// Distances along the side are measured from the front corner in the photographs.
const along = (s: number) => s - 5.25
const doorEdge = bus.frontDoor.width / 2
const arch = 0.61,
  axleY = 0.52

type Opening = { from: number; to: number; vent?: boolean; blind?: boolean }
const w = (from: number, to: number, option: Partial<Opening> = {}): Opening => ({
  from: along(from),
  to: along(to),
  ...option,
})
const driverSide = {
  lower: [
    w(0.22, 1.0),
    w(1.08, 1.79),
    w(1.87, 3.03, { vent: true }),
    w(3.12, 4.77),
    w(4.88, 6.1, { blind: true }),
    w(6.18, 7.28, { vent: true }),
    w(7.38, 8.44),
    w(8.53, 9.62, { vent: true }),
    w(9.72, 10.56),
  ],
  upper: [
    w(0.49, 1.81),
    w(1.89, 3.07, { vent: true }),
    w(3.14, 4.78),
    w(4.86, 6.1, { vent: true }),
    w(6.17, 7.29),
    w(7.37, 8.46, { vent: true }),
    w(8.54, 9.65),
    w(9.72, 10.48, { vent: true }),
  ],
}
const doorSide = {
  upper: [
    w(0.49, 1.74),
    w(1.81, 2.96, { vent: true }),
    w(3.03, 4.18),
    w(4.25, 5.46, { vent: true }),
    w(5.53, 7.15),
    w(7.22, 8.33, { vent: true }),
    w(8.4, 9.52),
    w(9.59, 10.48, { vent: true }),
  ],
  between: [w(1.72, 2.9), w(2.97, 4.12, { vent: true }), w(4.19, 5.38)],
  back: [w(7.19, 8.35, { vent: true }), w(8.42, 9.52), w(9.59, 10.56, { vent: true })],
}

export function shell() {
  const g = new Fabric(),
    panes = new Fabric()
  let old = 3
  const tilt = () => ((old = (old * 37) % 101) / 101 - 0.5) * 0.028

  /** Vertical strip that follows the same facets as the sheet beneath it. */
  function upright(
    s: Surface,
    u: number,
    width: number,
    y0: number,
    y1: number,
    lift: number,
    coat: Coat,
  ) {
    const ys = [y0, ...lowRows.filter((y) => y > y0 + 0.01 && y < y1 - 0.01), y1]
    const edge = (u: number) => ys.map((y) => node(s, u, y, lift, y))
    g.strip(edge(u), edge(u + width), coat)
  }

  function openings(s: Surface, from: number, to: number, y0: number, y1: number, list: Opening[]) {
    const us: number[] = []
    list.forEach((o, i) => {
      const a = i ? (list[i - 1].to + o.from) / 2 : from
      const b = i < list.length - 1 ? (o.to + list[i + 1].from) / 2 : to
      const hole: Hole = { u0: o.from, u1: o.to, y0: y0 + 0.09, y1: y1 - 0.06, r: 0.075 }
      if (o.blind) {
        g.strip(line(s, [a, b], y0), line(s, [a, b], y1), beige)
        us.push(a, b)
        plate(g, s, hole, shade, 0.012)
        for (let k = 0; k < 7; k++)
          rail(g, s, [hole.u0 + 0.12, hole.u1 - 0.12], hole.y0 + 0.09 + k * 0.074, 0.03, 0.022, shade)
        return
      }
      us.push(...cell(g, s, [a, b, y0, y1], hole, beige))
      gasket(g, s, hole, rubber)
      pane(panes, s, hole, glass, 1, tilt())
      if (o.vent) rail(g, s, [hole.u0 + 0.02, hole.u1 - 0.02], hole.y1 - 0.15, 0.022, 0.008, alloy)
    })
    return us.filter((u, i) => !i || u - us[i - 1] > 1e-6)
  }

  function haunches(s: Surface, from: number, to: number, side: number) {
    // Panels around the wheel openings. The upper edge is stitched to the sill.
    const rows = lowRows.filter((y) => y <= haunch)
    const top = [from]
    let u = from
    const plain = (to: number) => {
      for (let i = 1; i < rows.length; i++)
        g.strip(
          line(s, [u, to], rows[i - 1]),
          line(s, [u, to], rows[i]),
          beige,
          false,
          i === 1 ? 0.87 : 1,
        )
      if (to !== top.at(-1)) top.push(to)
      u = to
    }
    for (const z of axles) {
      if (z < from || z > to) continue
      const a = z - 0.72,
        b = z + 0.72
      plain(a)
      const peak = span(a, b, 10)
      const outer = [
        ...rows.map((y) => [a, y]),
        ...peak.slice(1, -1).map((x) => [x, haunch]),
        ...[...rows].reverse().map((y) => [b, y]),
      ]
      const curve = outer.map(([x, y]) => {
        if (y <= axleY) return [z + Math.sign(x - z) * arch, y]
        const l = arch / Math.hypot(x - z, y - axleY)
        return [z + (x - z) * l, axleY + (y - axleY) * l]
      })
      const inner = curve.map(([x, y]) => node(s, x, y))
      g.strip(
        outer.map(([x, y]) => node(s, x, y)),
        inner,
        beige,
      )
      // A rolled lip leads into the dark wheel housing.
      const radial = curve.map(([x, y]) => v(0, Math.max(0, y - axleY), x - z).normalize())
      const lip = curve.map(([x, y], i) => ({
        ...node(s, x, y, 0.016),
        n: radial[i].clone().negate(),
        t: i,
      }))
      const outerLip = curve.map(([x, y], i) => {
        const q = node(s, x, y, 0.001)
        q.p.addScaledVector(radial[i], 0.026)
        q.n.addScaledVector(radial[i], 0.8).normalize()
        return q
      })
      g.strip(
        outerLip,
        lip.map((q, i) => ({ ...q, n: outerLip[i].n })),
        shade,
      )
      const deep = lip.map((q) => ({ ...q, p: v(side * 0.5, q.p.y, q.p.z) }))
      g.strip(lip, deep, under)
      g.polygon(
        deep.map((q) => q.p),
        v(side, 0, 0),
        under,
      )
      u = b
      for (const x of peak.slice(1)) top.push(x)
    }
    plain(to)
    return top
  }

  function lower(s: Surface, from: number, to: number, list: Opening[], side: number) {
    const top = haunches(s, from, to, side)
    // openings() samples the same columns at the sill and the lintel.
    const us = openings(s, from, to, sill, lintel, list)
    g.zip(line(s, top, haunch), line(s, us, sill), beige)
    return us
  }

  function doorway(s: Surface, from: number, to: number, z: number) {
    const a = z - doorEdge,
      b = z + doorEdge
    const rows = lowRows.map((y) =>
      y === skirt ? bus.frontDoor.bottom : y === lintel ? bus.frontDoor.top : y,
    )
    for (const [p, q] of [
      [from, a],
      [b, to],
    ])
      for (let i = 1; i < lowRows.length; i++)
        g.strip(line(s, [p, q], lowRows[i - 1]), line(s, [p, q], lowRows[i]), beige)
    g.strip(line(s, [a, b], skirt), line(s, [a, b], rows[0]), alloy)
    g.strip(line(s, [a, b], rows.at(-1)!), line(s, [a, b], lintel), beige)
    // Rubber jambs give the opening visible depth when the leaves fold away.
    for (const u of [a, b]) {
      const n = v(0, 0, u === a ? 1 : -1)
      const edge = rows.map((y) => ({ p: s(u, y).add(v(0.006, 0, 0)), n, t: y }))
      g.strip(
        edge,
        edge.map((q) => ({ ...q, p: q.p.clone().setX(1.12) })),
        rubber,
      )
      upright(s, u === a ? a - 0.024 : b, 0.024, rows[0], rows.at(-1)!, 0.006, rubber)
    }
    g.face(
      [
        v(1.12, rows.at(-1)!, a),
        v(1.24, rows.at(-1)!, a),
        v(1.24, rows.at(-1)!, b),
        v(1.12, rows.at(-1)!, b),
      ],
      rubber,
    )
    rail(g, s, [from, to], lintel - 0.02, 0.03, 0.016, shade)
    return [from, a, b, to]
  }

  const ends = [front, rear].map((s) => {
    const isFront = s === front
    const windows: [number, number, number, number, number][] = isFront
      ? [
          [1.4, 2.24, 0.03, 1.2, 0.07],
          [waist, cornice, 0.035, 1.14, 0.09],
        ]
      : [
          [1.52, 2.27, 0.0, 0.86, 0.09],
          [waist, cornice, 0.0, 0.94, 0.1],
        ]
    let previous: { us: number[]; y: number } | undefined
    const edge: number[] = []
    const join = (us: number[], y: number) => {
      if (previous)
        g.zip(
          line(s, previous.us, previous.y),
          line(s, us, y),
          beige,
          previous.y === skirt ? 0.87 : 1,
          1,
        )
      else edge.push(y)
      if (previous) edge.push(y)
      previous = { us, y }
    }
    const coarse = [-reach, -1.18, -1.06, ...span(-0.92, 0.92, 8), 1.06, 1.18, reach]
    for (const y of [skirt, 0.62, 0.9, 1.15]) join(coarse, y)
    windows.forEach(([y0, y1, inner, outer, r], level) => {
      const us: number[] = []
      const holes: Hole[] = isFront
        ? [-1, 1].map((k) => ({
            u0: k < 0 ? -outer : inner,
            u1: k < 0 ? -inner : outer,
            y0: y0 + 0.055,
            y1: y1 - 0.045,
            r,
          }))
        : [{ u0: -outer, u1: outer, y0: y0 + 0.09, y1: y1 - 0.07, r }]
      const cells = holes.map((hole, i) => {
        const a = i ? 0 : -reach
        const b = isFront && !i ? 0 : reach
        return { hole, a, b }
      })
      const samples = isFront ? 8 : 6
      // Match both edges of each curved cell exactly to its neighbours.
      const probe = cells.flatMap(({ hole, a, b }) => [
        a,
        ...span(hole.u0 + hole.r, hole.u1 - hole.r, samples),
        b,
      ])
      us.push(...probe.filter((u, i) => !i || u - probe[i - 1] > 1e-6))
      join(us, y0)
      for (const { hole, a, b } of cells) {
        cell(g, s, [a, b, y0, y1], hole, beige, samples)
        gasket(g, s, hole, rubber, samples, isFront ? 0.022 : 0.026)
        pane(panes, s, hole, glass, samples, isFront ? 0 : tilt())
      }
      edge.push(y1)
      previous = { us, y: y1 }
      if (!level) for (const y of [2.52, 2.78, 3.0]) join(coarse, y)
    })
    return edge
  })

  const sides: [Surface, number][] = [
    [left, -1],
    [right, 1],
  ]
  for (const [s, side] of sides) {
    const start = along(0.43),
      end = along(10.52)
    // Sides begin behind the bowed nose. Its joint leans back towards the roof.
    const near = along(side > 0 ? 0.16 : 0.175),
      far = along(10.62)
    let us: number[]
    if (side < 0) us = lower(s, near, far, driverSide.lower, side)
    else {
      const { frontDoor, middleDoor } = bus
      const a = frontDoor.z + doorEdge + 0.05,
        b = middleDoor.z - doorEdge - 0.05,
        c = middleDoor.z + doorEdge + 0.05
      us = [
        ...doorway(s, near, a, frontDoor.z),
        ...lower(s, a, b, doorSide.between, side),
        ...doorway(s, b, c, middleDoor.z),
        ...lower(s, c, far, doorSide.back, side),
      ]
      us = us.filter((u, i) => !i || u - us[i - 1] > 1e-6)
    }
    const mid = span(near, far, 6)
    g.zip(line(s, us, lintel), line(s, mid, 2.52), beige)
    const taper = (y: number) =>
      span(near + ((start - near) * (y - 2.52)) / 0.43, far + ((end - far) * (y - 2.52)) / 0.43, 6)
    g.strip(line(s, mid, 2.52), line(s, taper(2.74), 2.74), beige)
    g.strip(line(s, taper(2.74), 2.74), line(s, taper(2.95), 2.95), beige)
    const top = openings(s, start, end, waist, cornice, side < 0 ? driverSide.upper : doorSide.upper)
    g.zip(line(s, taper(2.95), 2.95), line(s, top, waist), beige)

    // Close the slanted joints between the side and both rounded ends.
    const rows = [...lowRows, 2.52, 2.74, 2.95, waist, cornice]
    for (const [k, surface] of [front, rear].entries()) {
      const at = (y: number) => {
        const [lo, hi] = k ? [far, end] : [near, start]
        const t = Math.max(0, Math.min(1, (y - 2.52) / 0.43))
        return y > 2.95 ? hi : lo + (hi - lo) * t
      }
      const joint = ends[k].map((y): Node => ({ ...node(surface, side * reach, y), t: y }))
      const edge = rows.map((y): Node => ({ ...node(s, at(y), y), t: y }))
      g.zip(joint, edge, beige)
    }
    rail(
      g,
      s,
      side < 0 ? [near, far] : [bus.frontDoor.z + doorEdge + 0.1, bus.middleDoor.z - doorEdge - 0.08],
      lintel + 0.02,
      0.026,
      0.014,
      shade,
    )
    // Sheet-metal joints and flush service flaps below the windows.
    const joints = side < 0 ? [1.04, 3.08, 4.83, 6.14, 8.99] : [3.0, 4.2, 5.3]
    for (const x of joints)
      upright(s, along(x) - 0.003, 0.006, side < 0 && x > 6.5 ? 1.24 : 0.45, sill, 0.0015, seam)
    if (side < 0)
      for (const [a, b] of [
        [0.3, 0.98],
        [3.2, 4.0],
        [5.0, 6.0],
      ]) {
        rail(g, s, [along(a), along(b)], 0.98, 0.008, 0.002, seam)
        rail(g, s, [along(b) - 0.09, along(b) - 0.05], 0.9, 0.022, 0.012, chrome)
      }
    for (const x of [1.4, 7.25, 10.4]) {
      if (side > 0 && x === 1.4) continue
      dome(
        g,
        s,
        along(x),
        0.72,
        [
          [0.034, 0],
          [0.03, 0.01],
          [0, 0.012],
        ],
        amber,
        8,
      )
    }
    // Mirrors on bent chrome arms, clear of the folding door.
    const root = front(side * 1.22, 2.16)
    const x = side * (bus.mirrorReach - 0.085)
    g.tube([root, v(side * 1.36, 2.19, nose + 0.17), v(x, 2.12, nose + 0.16)], 0.011, chrome, 6)
    const hub = v(x, 1.95, nose + 0.16)
    g.ellipsoid(hub, v(0.085, 0.16, 0.034), [0x2a2b2a, finish.matt], 10, 6)
    g.ellipsoid(
      hub.clone().add(v(0, 0, 0.012)),
      v(0.073, 0.143, 0.032),
      chrome,
      10,
      6,
      (n) => n.z > 0.25,
    )
  }

  roof(g)
  face(g)
  back(g)
  chassis(g)
  return { body: g, panes }
}

function roof(g: Fabric) {
  const outline = (y: number, inset: number) => {
    const half = Math.max(0.05, halfWidth(cornice) - inset)
    const a = nose + 0.27 + inset * 1.15,
      b = tail - 0.11 - inset
    const r = Math.max(0.04, 0.27 - inset * 0.25)
    const out: ReturnType<typeof v>[] = []
    const bow = 0.085
    for (const x of span(-1, 1, 6)) out.push(v(x * (half - r), y, a + bow * x * x))
    for (const t of span(0, 1, 5).slice(1)) {
      const k = (t * Math.PI) / 2
      out.push(v(half - r + r * Math.sin(k), y, a + bow + r * (1 - Math.cos(k))))
    }
    for (const t of span(0, 1, 4).slice(1)) out.push(v(half, y, a + bow + r + (b - r - a - bow - r) * t))
    for (const t of span(0, 1, 5).slice(1)) {
      const k = (t * Math.PI) / 2
      out.push(v(half - r + r * Math.cos(k), y, b - r + r * Math.sin(k)))
    }
    for (const x of span(1, -1, 3).slice(1)) out.push(v(x * (half - r), y, b))
    for (const t of span(0, 1, 5).slice(1)) {
      const k = (t * Math.PI) / 2
      out.push(v(-(half - r) - r * Math.sin(k), y, b - r + r * Math.cos(k)))
    }
    for (const t of span(0, 1, 4).slice(1)) out.push(v(-half, y, b - r - (b - r - a - bow - r) * t))
    for (const t of span(0, 1, 5).slice(1, -1)) {
      const k = (t * Math.PI) / 2
      out.push(v(-(half - r) - r * Math.cos(k), y, a + bow + r * (1 - Math.sin(k))))
    }
    return out
  }
  // A drip edge overhangs both upper windscreens, then a shallow dome begins.
  const away = (p: ReturnType<typeof v>) => v(p.x, (p.y - 3.86) * 24, p.z * 0.2)
  const rings = (
    [
      [3.838, 0.03],
      [3.826, -0.012],
      [3.845, -0.022],
      [3.872, -0.012],
      [3.915, 0.035],
      [3.957, 0.13],
      [3.993, 0.3],
      [4.02, 0.55],
      [4.035, 0.82],
      [bus.height, 1.09],
    ] as const
  ).map(([y, inset]) => outline(y, inset))
  const under = rings.shift()!
  g.strip(
    under.map((p, t) => ({ p, n: v(0, -1, 0), t })),
    rings[0].map((p, t) => ({ p, n: v(0, -1, 0), t })),
    roofing,
    true,
    0.6,
  )
  g.loft(rings, roofing, true, away)
  const start = g.position.length / 3
  for (const p of rings.at(-1)!) g.vertex(p, v(0, 1, 0), roofing)
  const n = rings[0].length
  for (let i = 1; i < n - 1; i++) g.index.push(start, start + i + 1, start + i)
}

function face(g: Fabric) {
  // The radiator slot sits in a full-width bumper that turns around the corners.
  // The ends tuck in at the corners and stay within the 2.50 m body.
  const wrap = (u: number) => (Math.abs(u) === reach ? 0 : Math.abs(u) > 1.15 ? 0.35 : 1)
  const us = [-reach, -1.275, -1.2, -1.1, ...span(-0.95, 0.95, 8), 1.1, 1.2, 1.275, reach]
  const rows = (
    [
      [0.375, 0.0],
      [0.385, 0.038],
      [0.42, 0.052],
      [0.585, 0.052],
      [0.62, 0.04],
      [0.632, 0.0],
    ] as const
  ).map(([y, lift]) => us.map((u) => node(front, u, y, lift * wrap(u)).p))
  g.loft(rows, beige, false, (p) => v(p.x * 5, (p.y - 0.5) * 6, -3))
  const bumper: Surface = (u, y) => node(front, u, y, 0.052).p
  for (const k of [-1, 1]) {
    const strip = k < 0 ? [-1.14, -1.02, -0.86, -0.62] : [0.62, 0.86, 1.02, 1.14]
    rail(g, bumper, strip, 0.535, 0.026, 0.012, alloy)
  }
  plate(g, bumper, { u0: -0.48, u1: 0.48, y0: 0.435, y1: 0.555, r: 0.04 }, rubber, 0.003, undefined, 4)
  for (const u of [-0.3, 0.3])
    plate(
      g,
      bumper,
      { u0: u - 0.05, u1: u + 0.05, y0: 0.45, y1: 0.54, r: 0.015 },
      shade,
      0.012,
      undefined,
      1,
    )

  for (const k of [-1, 1]) {
    dome(
      g,
      front,
      k * 0.92,
      0.88,
      [
        [0.148, 0],
        [0.146, 0.034],
        [0.132, 0.05],
        [0.116, 0.036],
      ],
      chrome,
      18,
    )
    dome(
      g,
      front,
      k * 0.92,
      0.88,
      [
        [0.117, 0.034],
        [0.085, 0.05],
        [0.045, 0.057],
        [0, 0.06],
      ],
      [0xf3efdf, finish.head],
      18,
    )
    dome(
      g,
      front,
      k * 0.97,
      1.205,
      [
        [0.071, 0],
        [0.069, 0.02],
        [0.058, 0.024],
      ],
      chrome,
      12,
    )
    dome(
      g,
      front,
      k * 0.97,
      1.205,
      [
        [0.059, 0.02],
        [0.035, 0.036],
        [0, 0.041],
      ],
      amber,
      12,
    )
  }
  plate(
    g,
    front,
    { u0: -0.17, u1: 0.17, y0: 1.03, y1: 1.19, r: 0.045 },
    [0x4c4430, finish.matt],
    0.01,
    undefined,
    2,
  )
  for (let i = 0; i < 4; i++) rail(g, front, [-0.14, 0.14], 1.062 + i * 0.032, 0.012, 0.018, shade)
  // An empty plate. No registration appears anywhere on the model.
  plate(
    g,
    front,
    { u0: -0.26, u1: 0.26, y0: 0.665, y1: 0.775, r: 0.012 },
    [0xe6e5dc, finish.matt],
    0.012,
    undefined,
    2,
  )

  const sign = (hole: Hole, part: keyof typeof sheet, frame = true) => {
    if (frame) gasket(g, front, hole, rubber, 3, 0.028, 0.002)
    plate(g, front, hole, [0xffffff, finish.sign], 0.012, { ...sheet[part], flip: true })
  }
  sign({ u0: 0.43, u1: 0.97, y0: 2.73, y1: 3.06, r: 0.05 }, 'number')
  sign({ u0: -0.63, u1: 0.63, y0: 2.4, y1: 2.6, r: 0.045 }, 'destination')
  const enamel: Hole = { u0: 0.46, u1: 1.08, y0: 1.055, y1: 1.135, r: 0.01 }
  plate(g, front, enamel, [0xffffff, finish.matt], 0.012, { ...sheet.crew, flip: true })

  // Brow above the driver's windscreen and the radio aerial in its bent tube.
  rail(g, front, [-1.24, -1.1, ...span(-0.95, 0.95, 8), 1.1, 1.24], 2.262, 0.04, 0.026, shade)
  const aerial = (u: number, y: number, lift: number) => node(front, u, y, lift).p
  g.tube(
    [
      aerial(-0.62, 2.86, 0),
      aerial(-0.62, 2.82, 0.07),
      aerial(-0.59, 2.87, 0.1),
      aerial(-0.57, 3.16, 0.075),
    ],
    0.014,
    chrome,
    6,
  )
  // Wipers rest on the glass. Both pivot just below the windscreen.
  for (const [a, b] of [
    [0.6, 0.22],
    [-0.62, -0.2],
  ]) {
    const pivot = node(front, a, 1.4, 0.026).p
    const tip = node(front, b, 1.68, 0.02).p
    g.tube([node(front, a, 1.4, -0.002).p, pivot], 0.02, rubber, 6)
    g.tube([pivot, tip], [0.009, 0.006], alloy, 4)
    g.tube(
      [node(front, b + (a - b) * 0.42, 1.575, 0.004).p, node(front, b - (a - b) * 0.42, 1.785, 0.004).p],
      0.008,
      rubber,
      4,
    )
  }
}

function back(g: Fabric) {
  for (const k of [-1, 1]) {
    for (const [y, coat] of [
      [0.86, red],
      [1.05, amber],
      [1.36, red],
    ] as const)
      dome(
        g,
        rear,
        k * 1.0,
        y,
        [
          [0.06, 0],
          [0.056, 0.018],
          [0.03, 0.034],
          [0, 0.038],
        ],
        coat,
        10,
      )
  }
  rail(g, rear, [-1.12, -0.9, ...span(-0.7, 0.7, 4), 0.9, 1.12], 0.5, 0.09, 0.03, shade)
  plate(
    g,
    rear,
    { u0: -0.26, u1: 0.26, y0: 0.7, y1: 0.81, r: 0.012 },
    [0xe6e5dc, finish.matt],
    0.012,
    undefined,
    2,
  )
}

function chassis(g: Fabric) {
  // Dark longitudinal bodywork hides the road through the open wheel arches.
  const cuts = [
    nose + 0.32,
    axles[0] - arch,
    axles[0] + arch,
    axles[1] - arch,
    axles[1] + arch,
    tail - 0.2,
  ]
  for (let i = 1; i < cuts.length; i++) {
    const x = i % 2 ? 1.17 : 0.5
    const [a, b] = [cuts[i - 1], cuts[i]]
    g.face([v(-x, 0.365, a), v(x, 0.365, a), v(x, 0.365, b), v(-x, 0.365, b)], under)
  }
  g.box(0, 0.33, 0, 0.9, 0.13, 4.6, under, 't')
  g.box(-0.72, 0.31, -0.35, 0.7, 0.2, 2.3, under, 't')
  for (const z of axles) {
    g.box(0, axleY, z, 1.9, 0.15, 0.17, under)
  }
  for (const x of [-1, 1]) {
    // The inner rear tyres stay hidden behind the outer pair and look identical
    // at every angle, so they need no additional animated instance.
    const z = axles[1]
    const circle = (r: number, at: number) =>
      Array.from({ length: 14 }, (_, i) => {
        const a = (2 * Math.PI * i) / 14
        const n = v(0, Math.cos(a), Math.sin(a))
        return { p: v(at, bus.tyreRadius, z).addScaledVector(n, r), n, t: i }
      })
    g.strip(
      circle(bus.tyreRadius - 0.004, x * 0.63),
      circle(bus.tyreRadius - 0.004, x * 0.89),
      under,
      true,
    )
  }
}
