import { basaltStones, between, course, snap } from './bond'
import { type Builder, type P, ashlar, brick, drums, iron, oak, pi, stone } from './fabric'
import { arch, archPoint } from './openings'

const basalt = drums(0x515151)
const front = drums(0x535353)
const trachyte = ashlar(0x948f85)
const weathered = ashlar(0x878175)
const voussoir = stone(0x9a968b)
const burnt = brick(0xaa5f40)
/** Upper brickwork, brown with soot and lichen away from the sheltered jambs. */
const aged = brick(0x775a49)
const parapet = brick(0x755344)
const core = stone(0x48433f)
const boulder = stone(0x5d5a5b)
const turf = 0x6f6a3e
const shade = 0x17161a
const steel = 0x4b5254
const greens = [0x4d5a2b, 0x5d6a33, 0x3e4b28]
const straw = [0x9d8c50, 0x7c7b3d, 0x65713a]

// Centre, sill, clear width and height in metres. Holes pass all the way through
// the core. The visible intrados is as important as the outline on the towpath.
type Hole = [number, number, number, number]
type Crest = [number, number][]
type Finish = {
  base?: number
  /** Dressing of the arch on the outer face. Zero leaves the opening bare. */
  trim?: number
  reveal?: number
}

/** Fixed pseudo-random value from 0 to 1. */
const noise = (n: number) => {
  const v = Math.sin(n * 91.17 + 4.31) * 4371.13
  return v - Math.floor(v)
}

/** A few blades of grass or a wallflower, five triangles each. */
function tuft(m: Builder, x: number, y: number, z: number, h: number, k: number) {
  for (let i = 0; i < 5; i++) {
    const a = 2.4 * i + 5 * noise(k)
    const reach = h * (0.25 + 0.35 * noise(k + i))
    const u = Math.cos(a),
      v = Math.sin(a)
    m.face(
      straw[Math.floor(3 * noise(k * 1.7 + i))],
      [x - 0.028 * v, y - 0.04, z + 0.028 * u],
      [x + 0.028 * v, y - 0.04, z - 0.028 * u],
      [x + reach * u, y + h * (0.7 + 0.3 * noise(k - i)), z + reach * v],
    )
  }
}

/** Broken masonry: subdivide a surveyed crest into short uneven steps. */
function broken(crest: Crest, amount = 0.13): Crest {
  const line: Crest = [crest[0]]
  for (let i = 1; i < crest.length; i++) {
    const [a, y] = crest[i - 1],
      [b, t] = crest[i]
    const n = Math.max(1, Math.round((b - a) / 1.15))
    for (let j = 1; j < n; j++) {
      const x = a + ((b - a) * j) / n
      line.push([x, y + ((t - y) * j) / n + amount * (2 * noise(x) - 1)])
    }
    line.push([b, t])
  }
  return line
}

function wall(
  m: Builder,
  depth: number,
  crest: Crest,
  holes: Hole[],
  paint = basalt,
  { base = -3, trim, reveal = core }: Finish = {},
) {
  const begin = crest[0][0]
  const end = crest.at(-1)![0]
  const spring = Math.min(...crest.map((p) => p[1]))
  function fill(left: number, right: number, low: number, high: number) {
    if (right <= left || high <= low) return
    for (const z of [0, -depth]) m.panel((left + right) / 2, low, z, right - left, high - low, paint)
  }
  let x0 = begin
  for (const [x, y, w, h] of holes) {
    const r = w / 2,
      bottom = y + h - r
    const l = x - r,
      right = x + r
    fill(x0, l, base, spring)
    fill(l, right, base, y)
    for (const edge of [l, right])
      m.face(reveal, [edge, y, 0], [edge, bottom, 0], [edge, bottom, -depth], [edge, y, -depth])
    m.face(reveal, [l, y, 0], [right, y, 0], [right, y, -depth], [l, y, -depth])
    const n = w > 1 ? 10 : 4
    for (let i = 0; i < n; i++) {
      const a = archPoint(x, bottom, 0, r, i / n),
        b = archPoint(x, bottom, 0, r, (i + 1) / n)
      const c: P = [b[0], b[1], -depth],
        d: P = [a[0], a[1], -depth]
      m.face(reveal, a, b, c, d)
      m.face(paint, a, b, [b[0], spring, 0], [a[0], spring, 0])
      m.face(paint, d, c, [b[0], spring, -depth], [a[0], spring, -depth])
    }
    m.detail(1, () => {
      const size = w > 1 ? 0.33 : 0.22
      if (trim !== 0) {
        arch(m, x, y, 0.048, w, h, size, trim ?? (w > 1 ? burnt : voussoir))
        m.box(x, y - 0.15, 0.025, w + size * 2, 0.15, 0.22, voussoir)
      }
      arch(m, x, y, -depth - 0.035, w, h, size, burnt)
    })
    x0 = right
  }
  fill(x0, end, base, spring)
  for (const x of [begin, end])
    m.face(paint, [x, base, 0], [x, spring, 0], [x, spring, -depth], [x, base, -depth])
  for (let i = 1; i < crest.length; i++) {
    const [a, y] = crest[i - 1],
      [b, t] = crest[i]
    for (const z of [0, -depth]) {
      if (y > spring && t > spring) m.face(paint, [a, spring, z], [b, spring, z], [b, t, z], [a, y, z])
      else if (y > spring || t > spring)
        m.face(paint, [a, spring, z], [b, spring, z], y > spring ? [a, y, z] : [b, t, z])
    }
    m.face(turf, [a, y, 0], [b, t, 0], [b, t, -depth], [a, y, -depth])
    // Loose stones and dry grass break the outline at irregular distances.
    m.detail(2, () => {
      for (let x = a + 0.2 + 0.3 * noise(a); x < b - 0.12; x += 0.45 + 0.75 * noise(x)) {
        const h = y + ((t - y) * (x - a)) / (b - a)
        const z = -0.16 - (depth - 0.34) * noise(x + 7) ** 2
        if (noise(x + 3) < 0.5) {
          const size = 0.24 + 0.24 * noise(x + 5)
          m.at(x, h - 0.09, z, 2 * noise(x + 9), () =>
            m.box(0, 0, 0, size, 0.13 + 0.17 * noise(x + 1), 0.7 * size, boulder),
          )
        } else tuft(m, x, h, z, 0.16 + 0.3 * noise(x + 2), x)
      }
    })
  }
  for (const [x, height] of [crest[0], crest.at(-1)!]) {
    if (height > spring)
      m.face(paint, [x, spring, 0], [x, height, 0], [x, height, -depth], [x, spring, -depth])
  }
}

/** Raised blocks end at real joints, so the shader and the outline agree. */
function slab(
  m: Builder,
  left: number,
  right: number,
  row: number,
  z: number,
  out: number,
  paint: number,
) {
  const y = row * course,
    t = y + course
  m.panel((left + right) / 2, y, z + out, right - left, course, paint)
  // Narrow returns take the colour of their own block, not of the joint.
  const rim = (inset: number, depth: number): P[] => [
    [left + inset, y + inset, depth],
    [right - inset, y + inset, depth],
    [right - inset, t - inset, depth],
    [left + inset, t - inset, depth],
  ]
  m.detail(2, () =>
    m.shell(paint, [...rim(0, z), ...rim(0, z + out)], returns, [...rim(0.02, 0), ...rim(0.03, 0)]),
  )
}
const returns = [0, 1, 2, 3].flatMap((k) => {
  const n = (k + 1) % 4
  return [k, n, n + 4, k, n + 4, k + 4]
})

type Gap = [left: number, right: number, from: number, to: number]
type Course = Map<number, [number, number][]>

/** Toothed trachyte quoins bonded into the basalt, wider towards the ground. */
function quoins(
  m: Builder,
  taken: Course,
  at: number,
  width: number,
  from: number,
  to: number,
  end: number,
  gaps: Gap[] = [],
  z = 0,
) {
  const first = Math.round(from / course),
    last = Math.round(to / course)
  for (let row = first; row < last; row++) {
    const half = (width / 2) * (1.1 - (0.16 * (row - first)) / (last - first))
    // The uppermost courses have weathered away one stone at a time.
    const lost = row > last - 4 ? 0.9 * noise(at + row) * half : 0
    const side = noise(at + row * 3) < 0.5
    let left = Math.max(0, snap('ashlar', at - half + (side ? lost : 0), row))
    const right = Math.min(end, snap('ashlar', at + half - (side ? 0 : lost), row))
    if (right - left < 0.2) continue
    taken.set(row, [...(taken.get(row) ?? []), [left, right]])
    const paint = noise(at * 2 + row * 1.3) < 0.34 ? weathered : trachyte
    const out = 0.035 + 0.012 * noise(at + row * 7)
    const y = (row + 0.5) * course
    for (const [a, b, low, high] of gaps) {
      if (y < low || y > high || a >= right || b <= left) continue
      if (a > left) slab(m, left, a, row, z, out, paint)
      left = b
    }
    if (right > left) slab(m, left, right, row, z, out, paint)
  }
}

// Eight broken corners around four uneven points of the face.
const headFaces = [
  ...[0, 1, 2, 3].flatMap((k) => {
    const n = (k + 1) % 4
    return [2 * k, 2 * k + 1, 8 + k, 2 * k + 1, 2 * n, 8 + n, 2 * k + 1, 8 + n, 8 + k]
  }),
  ...[8, 9, 10, 8, 10, 11],
]

/** Rough faces of the basalt. Their outlines are those of the painted bond. */
function heads(
  m: Builder,
  from: number,
  to: number,
  rows: [number, number],
  z: number,
  paint: number,
  taken: Course = new Map(),
) {
  m.detail(2, () => {
    for (let row = rows[0]; row < rows[1]; row++) {
      for (const { left, right, i } of between('drums', from, to, row)) {
        if (taken.get(row)?.some(([a, b]) => right > a - 0.03 && left < b + 0.03)) continue
        basaltStones(i, row).forEach(({ quad, outline }, part) => {
          const k = i * 1.3 + row * 17 + part * 5
          // Every sixth stone has weathered back to the face of the mortar.
          if (noise(k + 2) < 0.16) return
          const out = 0.006 + 0.022 * noise(k)
          const x = quad.reduce((sum, p) => sum + p[0], 0) / 4,
            y = quad.reduce((sum, p) => sum + p[1], 0) / 4
          m.shell(
            paint,
            [
              ...outline.map(([u, v]): P => [u, v, z - 0.008]),
              ...quad.map(([u, v], c): P => {
                const f = 0.36 + 0.42 * noise(k + 3 * c + 1)
                return [x + (u - x) * f, y + (v - y) * f, z + out + 0.018 * noise(k + 7 * c)]
              }),
            ],
            headFaces,
          )
        })
      }
    }
  })
}

/** Every fourth block of a pale course stands slightly proud. */
function proud(m: Builder, from: number, to: number, rows: [number, number], z: number) {
  m.detail(2, () => {
    for (let row = rows[0]; row < rows[1]; row++)
      for (const { left, right, i } of between('ashlar', from, to, row))
        if (noise(i + row * 13) < 0.27) slab(m, left, right, row, z, 0.012 + 0.014 * noise(i), trachyte)
  })
}

/** Torn masonry: loose blocks that project most along the middle of the scar. */
function rubble(
  m: Builder,
  x: number,
  width: number,
  [from, to]: [number, number],
  count: number,
  reach: number,
) {
  m.detail(1, () => {
    for (let i = 0; i < count; i++) {
      const t = i / count
      const across = noise(i * 2.3 + x) - 0.5
      const size = 0.34 + 0.36 * noise(i + x)
      const out = 0.04 + reach * (1 - 0.4 * t) * (1 - 3 * across * across)
      m.at(x + width * across, from + (to - from) * t, out, 3 * noise(i + 8), () =>
        m.box(0, 0, 0, size, size * 0.72, size * 0.85, i % 9 === 4 ? voussoir : boulder),
      )
    }
  })
}

/** Ferns and ivy in the joints: small leaning leaves in front of the stone. */
function ivy(m: Builder, x: number, y: number, w: number, h: number, count: number) {
  m.detail(2, () => {
    for (let i = 0; i < count; i++) {
      const k = x * 3 + i
      const across = noise(k) - 0.5
      const u = x + across * w,
        // Hanging clumps thin out towards their lower end.
        v = y - h * noise(k + 40) * (1 - 1.5 * across * across)
      const s = 0.07 + 0.09 * noise(k + 11),
        z = 0.06 + 0.13 * noise(k + 5)
      const lean = s * (noise(k + 8) - 0.5)
      m.face(
        greens[i % 3],
        [u - s, v, z],
        [u + lean, v - s, z + 0.05],
        [u + s, v + lean, z - 0.02],
        [u - lean, v + s, z - 0.05],
      )
    }
  })
}

// Elevation measured from Fig. 57 (public domain) and the river photograph.
// Heights follow DOM1, 0 is the grass beside the path.
const skyline: Crest = [
  [0.08, 12.75],
  [4, 12.7],
  [8, 13.05],
  [11.2, 13.35],
  [11.9, 14],
  [16, 14.2],
  [20, 14.3],
  [25, 14.55],
  [29, 14.75],
  [36, 14.7],
  [41, 14.45],
  [41.4, 12.75],
  [46, 12.95],
  [50, 12.8],
]
const slits: Hole[] = [
  [14.05, 8.8, 0.44, 2],
  [22.15, 10, 0.5, 2],
  [27, 10.4, 0.5, 2],
  [32.05, 10.4, 0.46, 2],
]
// Two northern slits are walled up. The four low ones light the basement.
const closed: Hole[] = [
  [5.45, 8.4, 0.42, 1.6],
  [9.65, 8.4, 0.44, 2],
]
const low: Hole[] = [17.7, 21.75, 27.3, 32.1].map((x) => [x, 4, 0.32, 1.2])
const breach: Hole = [18, 7.9, 2.45, 4.1]
const balcony: Hole = [35.75, 10.2, 1.4, 3.2]

function riverFront(m: Builder) {
  const line = broken(skyline)
  const part = (from: number, to: number) => line.filter(([x]) => x >= from && x <= to)
  const inside = (holes: Hole[], from: number, to: number) =>
    holes.filter(([x]) => x > from && x < to).sort((a, b) => a[0] - b[0])
  // Three runs, because the southern crest drops by a storey-high step.
  // The first one is slim: the portal and its stair lie directly behind.
  for (const [from, to, depth] of [
    [0.08, 11.9, 1.2],
    [11.9, 41, 2.65],
    [41, 50, 2.65],
  ])
    wall(m, depth, part(from, to), inside([...slits, ...closed, breach, balcony], from, to), front, {
      trim: 0,
      reveal: weathered,
    })
  m.at(0, 0, -2.95, 0, () =>
    wall(
      m,
      1.3,
      [
        [41.2, 14.3],
        [44, 14.35],
        [47, 14.9],
        [50, 15.3],
      ],
      [],
      front,
    ),
  )
  for (const [x, y, w, h] of closed) m.panel(x, y, -0.34, w, h, brick(0x7d6a58))
  for (const [x, y, w, h] of low) m.panel(x, y, 0.012, w, h, shade)

  // The footing is dark again below a continuous band of four pale courses.
  m.box(25, -3, 0.01, 50, 5.4, 0.22, basalt)
  m.box(25, 2.4, 0.015, 50.04, 1.6, 0.23, trachyte)
  proud(m, 0, 50, [6, 10], 0.13)
  m.detail(2, () => {
    for (const x of [4.9, 16.1]) m.panel(x, 2.92, 0.2, 0.24, 0.26, shade)
  })

  const taken: Course = new Map()
  const gaps = [...slits, ...closed, ...low].map(([x, y, w, h]): Gap => [x - w / 2, x + w / 2, y, y + h])
  for (const [x, w, top] of [
    [5.45, 1.9, 10.4],
    [9.65, 1.85, 12.4],
    [14.05, 1.75, 12.8],
    [17.7, 1.75, 7.2],
    [22.15, 1.75, 12.4],
    [27, 2.05, 12.8],
    [32.05, 2.05, 12.4],
    [37.3, 2, 8.8],
    [41.3, 1.7, 12],
    [45, 1.6, 11.2],
  ])
    quoins(m, taken, x, w, 4, top, 50, gaps)
  quoins(m, taken, 1.05, 2.1, 4, 10.8, 50)
  quoins(m, taken, 48.95, 2.1, 4, 11.6, 50)
  const foot: Course = new Map()
  quoins(m, foot, 1.05, 2.1, 0, 2.4, 50, [], 0.12)
  quoins(m, foot, 48.95, 2.1, 0, 2.4, 50, [], 0.12)
  heads(m, 0, 50, [0, 6], 0.12, basalt, foot)
  heads(m, 0, 50, [10, 16], 0, front, taken)

  // The great opening lost its frame. Ragged basalt edges and a steel portal.
  m.detail(1, () => {
    const [x, y, w, h] = breach
    for (let i = 0; i < 15; i++) {
      const t = (i + 0.5) / 15
      const a = pi * (1.35 * t - 0.175)
      const size = 0.3 + 0.26 * noise(i + 2)
      const px = x - (w / 2 + 0.03) * Math.cos(a),
        py = Math.max(y, y + h - w / 2 + (w / 2 + 0.02) * Math.sin(a) - (i < 3 || i > 11 ? 1.1 : 0))
      m.at(px, py - size / 2, -0.24, 3 * noise(i), () => m.box(0, 0, 0, size, size * 0.8, size, boulder))
    }
    for (const px of [x - 0.82, x + 0.82]) m.box(px, y, -0.6, 0.15, 3.05, 0.15, steel)
    m.box(x, y + 2.95, -0.6, 2.2, 0.17, 0.17, steel)
    m.beam([x - 0.8, y + 2.1, -0.62], [x + 0.8, y + 0.55, -0.62], 0.11, steel)
    // Brick jambs and iron railing survive only in the southern opening.
    const [bx, by, bw, bh] = balcony
    arch(m, bx, by, 0.02, bw, bh, 0.27, burnt)
    m.box(bx, by + 1.03, -0.2, bw, 0.05, 0.05, iron)
    m.detail(2, () => {
      for (let i = -4; i <= 4; i++) m.box(bx + (i * bw) / 9, by, -0.2, 0.028, 1.03, 0.028, iron)
    })
  })
  ivy(m, 18.1, 7.8, 2.9, 1.3, 46)
  ivy(m, 36.4, 10, 3.6, 2.2, 74)
  ivy(m, 3.9, 12.6, 6.5, 1.1, 60)
  ivy(m, 9.5, 8.6, 1, 1.4, 16)
  ivy(m, 15.7, 4.2, 2.4, 0.6, 20)
  ivy(m, 42.6, 12.7, 1.6, 0.8, 16)
  m.detail(2, () => {
    for (let x = 0.3; x < 49.8; x += 0.5 + 0.8 * noise(x)) {
      tuft(m, x, -0.12, 0.27 + 0.12 * noise(x + 1), 0.18 + 0.26 * noise(x + 4), x)
      if (noise(x + 6) < 0.3) tuft(m, x, 4, 0.08, 0.12 + 0.16 * noise(x + 5), x + 2)
    }
  })
}

/** North face of the palace above the bridge. Local X runs towards the river. */
function northGate(m: Builder) {
  m.at(0, 0, -15, pi / 2, () => {
    const slot: Hole = [2.85, 8, 0.75, 1.9]
    wall(
      m,
      2.9,
      broken([
        [0, 12.5],
        [2.45, 12.6],
        [3.9, 13.1],
        [4.6, 14.3],
        [5.8, 14.5],
        [6.75, 14],
      ]),
      [slot],
    )
    wall(
      m,
      2.9,
      [
        [6.75, 8],
        [10.95, 8],
      ],
      [],
    )
    wall(
      m,
      2.9,
      broken(
        [
          [6.75, 14],
          [7.2, 13.7],
          [9.2, 14.05],
          [10, 13.6],
          [10.95, 13.25],
        ],
        0.05,
      ),
      [[7.65, 8.02, 1, 3]],
      aged,
      { base: 8, trim: burnt, reveal: burnt },
    )
    wall(
      m,
      2.9,
      [
        [10.95, 8.8],
        [14.9, 8.8],
      ],
      [[12.8, 3.6, 1.9, 4.7]],
      weathered,
      { trim: voussoir, reveal: weathered },
    )
    wall(
      m,
      2.9,
      broken([
        [10.95, 13.25],
        [13.6, 13.4],
        [14, 12.9],
        [14.4, 12.2],
        [14.9, 11.9],
      ]),
      [[12.8, 9.2, 1.8, 2.65]],
      aged,
      { base: 8.8, trim: voussoir, reveal: burnt },
    )
    for (const [x, w] of [
      [11.4, 0.9],
      [14.33, 1.14],
    ])
      m.panel(x, 7.4, 0.03, w, 1.4, burnt)
    m.panel(9.18, 8, 0.03, 1.4, 3.9, burnt)
    m.box(12.8, 6.65, 0.02, 2.15, 0.45, 0.6, voussoir)
    m.box(1.22, 12.4, -1.4, 2.45, 2.75, 2.7, burnt)

    const taken: Course = new Map()
    const vent: Gap = [2.83, 3.07, 5.2, 6]
    quoins(m, taken, 0.6, 1.2, 0, 12.4, 14.9)
    quoins(m, taken, 2.95, 1.15, 4, 8, 14.9, [vent])
    quoins(m, taken, 10.1, 1.5, 4, 7.2, 14.9)
    quoins(m, taken, 14.6, 0.7, 7.2, 11.6, 14.9)
    m.panel(2.95, 5.2, 0.02, 0.24, 0.8, shade)
    m.box(7.45, 2.4, 0, 14.9, 1.6, 0.12, trachyte)
    proud(m, 0, 11, [6, 10], 0.06)
    heads(m, 1.2, 9.4, [10, 16], 0, basalt, taken)

    // A torn cross wall: its rubble core leans out between the two windows.
    m.box(5.3, -3, 0.1, 2.3, 16.4, 0.55, core)
    rubble(m, 5.3, 2.5, [3.9, 14.2], 78, 0.8)
    rubble(m, 14.35, 0.9, [8.6, 12.3], 20, 0.24)
    ivy(m, 5.4, 9.5, 2.3, 4, 40)
    ivy(m, 10.7, 9.4, 1, 1.6, 20)

    // Timber footbridge with a grey steel balustrade, open underneath.
    m.box(12.8, 3.4, 2.3, 2.3, 0.18, 4.7, oak)
    for (const x of [11.85, 13.75]) m.box(x, 3.08, 2.3, 0.18, 0.32, 4.7, steel)
    m.detail(1, () => {
      for (const x of [11.72, 13.88]) {
        m.box(x, 3.66, 2.3, 0.035, 0.86, 4.5, 0x767e80)
        m.box(x, 4.6, 2.3, 0.07, 0.07, 4.7, steel)
        for (const z of [0.1, 1.2, 2.3, 3.4, 4.5]) m.box(x, 3.4, z, 0.06, 1.22, 0.06, steel)
      }
    })
  })
}

/** Surviving platform of the Klever Turm, 3.6 m above the path in DOM1.
 * The ridden line cuts this corner, so its river face yields to the road. */
function kleverTurm(m: Builder) {
  const west: P = [-16.5, 0, -1.6]
  const angle = Math.atan2(1.7, 11.9)
  const length = Math.hypot(1.7, 11.9)
  const side = (width: number, open: [number, number] | null, raised: boolean) => {
    m.panel(width / 2, -3, 0, width, 6.6, basalt)
    m.box(width / 2, 2.4, 0, width, 1.2, 0.12, weathered)
    const taken: Course = new Map()
    quoins(m, taken, 0.62, 1.25, 0, 3.6, width)
    quoins(m, taken, width - 0.62, 1.25, 0, 3.6, width)
    if (raised) {
      heads(m, 0, width, [0, 6], 0, basalt, taken)
      proud(m, 0, width, [6, 9], 0.06)
    }
    for (const [a, b] of open
      ? [
          [0, open[0]],
          [open[1], width],
        ]
      : [[0, width]]) {
      m.box((a + b) / 2, 3.6, -0.18, b - a, 0.76, 0.42, parapet)
      m.box((a + b) / 2, 4.36, -0.18, b - a + 0.06, 0.1, 0.52, voussoir)
    }
    m.detail(2, () => {
      for (let x = 0.4; x < width; x += 0.6 + noise(x + width))
        tuft(m, x, -0.05, 0.16, 0.16 + 0.24 * noise(x), x + width)
    })
  }
  m.at(...west, angle, () => side(length, null, true))
  m.at(-16.5, 0, -8, pi / 2, () => side(6.4, null, true))
  m.at(-4.6, 0, 0.1, -pi / 2, () => side(8.1, [1.15, 3.45], false))
  m.at(-4.6, 0, -8, pi, () => side(11.9, [3.9, 5.6], false))
  m.face(0x8b8171, [-16.5, 3.6, -8], [-4.6, 3.6, -8], [-4.6, 3.6, 0.1], [-16.5, 3.6, -1.6])
  // Access from the landward side, outside the view from the path.
  m.detail(1, () => {
    for (let i = 0; i < 20; i++) m.box(-9.4 - i * 0.29, -0.4, -8.95, 0.3, 4 - i * 0.18, 1.7, voussoir)
  })
  // The landward wall closes the court under the bridge with one brick arch.
  m.at(-4.6, 0, -6, 0, () =>
    wall(
      m,
      1.9,
      [
        [0, 4.9],
        [4.6, 4.9],
      ],
      [[2.3, 0.1, 2.6, 2.6]],
      basalt,
      { reveal: burnt },
    ),
  )
  m.detail(1, () => {
    for (const y of [0.2, 1.75]) m.box(-2.3, y, -0.2, 4.4, 0.05, 0.05, 0x8d9596)
    m.detail(2, () => {
      for (let i = 0; i <= 26; i++) m.box(-4.5 + i * 0.169, -0.1, -0.2, 0.026, 1.95, 0.026, 0x8d9596)
    })
  })
}

export function palace(m: Builder) {
  riverFront(m)
  northGate(m)
  kleverTurm(m)
  // Inner arcade, transverse vault walls, surviving south corner, cistern.
  m.at(48, 0, -5, pi, () => {
    wall(
      m,
      1.56,
      [
        [0, 8.5],
        [6, 8.75],
        [10, 8.1],
        [18, 8.49],
        [21, 7.9],
        [28, 8.31],
        [38, 9.64],
        [45, 9.42],
      ],
      Array.from({ length: 9 }, (_, i) => [2.54 + 4.98 * i, 0.8, 2.52, 4.3]),
    )
    m.detail(1, () => {
      m.box(22.5, 6.04, 0.05, 45, 0.55, 0.13, burnt)
      for (let j = 0; j < 55; j++) m.panel(0.45 + 0.815 * j, 6.12, 0.13, 0.24, 0.31, 0x33231d)
    })
  })
  for (const x of [13, 25, 36, 47]) {
    m.at(x, 0, -15, pi / 2, () => {
      wall(
        m,
        1.78,
        [
          [0, 6.5],
          [2, 8.2],
          [7, 8.4],
          [12.5, 9.14],
        ],
        [[4.8, 0.72, 2.37, 4.31]],
        x === 36 ? burnt : basalt,
      )
    })
  }
  m.at(50, 0, 0, -pi / 2, () => {
    wall(
      m,
      2.48,
      [
        [0, 14.2],
        [3, 14.7],
        [7, 13.6],
        [8.3, 12],
        [10, 11.75],
        [11.8, 9.1],
      ],
      [
        [5.65, 3, 1.56, 3.3],
        [8.85, 4, 1.29, 3.44],
      ],
    )
  })
  m.at(8, 0, -12.6, pi, () =>
    wall(
      m,
      3,
      [
        [0, 10.2],
        [2, 12.3],
        [5.1, 11.5],
      ],
      [[2.6, 4, 1.4, 3.51]],
      burnt,
    ),
  )
  m.round(36, -14, -2, 10.55, 3.65, 3.49, burnt, 18)
  m.round(36, -14, 9.97, 10.62, 3.63, 3.66, voussoir, 18)
  m.round(36, -14, 10.62, 10.66, 2.6, 2.59, core, 18)
  m.detail(1, () => {
    for (const x of [24, 36]) {
      m.box(x, 0.12, -19.8, 1.57, 1.26, 9.86, basalt)
      m.box(x, 1.32, -19.8, 1.69, 0.2, 9.91, voussoir)
    }
    m.box(30, -1, -24.12, 12, 2.39, 1.42, basalt)
    m.box(31, 0.82, -19.9, 9.46, 0.21, 7.52, 0xaa906c)
    // The stair behind the portal climbs along the river wall.
    for (let i = 0; i < 22; i++) m.box(3 + i * 0.32, 3.4 + i * 0.19, -2.05, 0.33, 0.22, 1.7, voussoir)
    for (const x of [1.5, 48.5]) m.box(x, 8.99, -3.81, 2.65, 0.32, 2.96, core)
  })
}
