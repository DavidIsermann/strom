import { BufferGeometry, Float32BufferAttribute } from 'three'
import type { Circuit } from '../world/course'
import { clamp, mix, offset } from '../world/path'
import plan from './sites.json'

export type Ground = (x: number, z: number) => number
type Id = keyof typeof plan
export type XY = number[]
export const way = (id: Id) => plan[id]
export const middle = (a: XY, b: XY, t = 0.5) => [mix(a[0], b[0], t), mix(a[1], b[1], t)]

export function verge(course: Circuit, s: number, inland: number) {
  const { x, z } = offset(course.at(s), inland)
  return [x, z]
}

export function line(points: XY[], spacing: number, visit: (p: XY, angle: number, s: number) => void) {
  let along = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const count = Math.ceil(len / spacing)
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0])
    for (let k = 0; k < count; k++) {
      const t = k / count
      visit(middle(a, b, t), angle, along + len * t)
    }
    along += len
    if (i === points.length - 1) visit(b, angle, along)
  }
}

// The cross-section carries metric UVs. Share each row across spans, including
// bends, so the two edges and the joint pattern turn with the surveyed way.
export const finishes = [
  'lane',
  'road',
  'walk',
  'paving',
  'bay',
  'dirt',
  'track',
  'sand',
  'crossing',
  'soil',
] as const
type Finish = (typeof finishes)[number]

class Strips {
  private positions: number[] = []
  private detail: number[] = []
  private indices: number[] = []
  constructor(private ground: Ground) {}

  add(path: XY[], width: number, finish: Finish, lift: number, step = 5, kerb = false) {
    const half = width / 2
    const code = finishes.indexOf(finish)
    const divisions = Math.max(2, Math.ceil(width / (step < 3 ? 1.91 : 3.5)))
    const profile: XY[] = []
    if (kerb) profile.push([-half - 0.15, -0.18], [-half - 0.15, 0.063], [-half, 0.063])
    for (let i = 0; i <= divisions; i++) profile.push([(width * i) / divisions - half, 0])
    if (kerb) profile.push([half, 0.063], [half + 0.15, 0.063], [half + 0.15, -0.18])
    const count = profile.length
    const rows: { p: XY; angle: number; s: number }[] = []
    line(path, step, (p, angle, s) => rows.push({ p, angle, s }))
    for (let i = 0; i < rows.length; i++) {
      const {
        p: [cx, cz],
        angle,
        s,
      } = rows[i]
      const prev = rows[i - 1]?.angle ?? angle
      const dx = Math.cos(angle) + Math.cos(prev),
        dz = Math.sin(angle) + Math.sin(prev)
      const scale = 2 / Math.max(2.4, dx * dx + dz * dz)
      const start = this.positions.length / 3
      for (let j = 0; j < count; j++) {
        const [u, h] = profile[j]
        const x = cx - dz * u * scale,
          z = cz + dx * u * scale
        // At the approach the supporters' shoes and their 9 mm contact
        // shadows share the original ground. Keep the walking line flush.
        const rise = finish === 'walk' ? 0.008 + 0.032 * clamp((-u + 0.24) * 0.87, 0, 1) : lift
        this.positions.push(x, this.ground(x, z) + rise + h, z)
        this.detail.push(u, s, half, code)
        if (i && j) {
          const k = start + j
          this.indices.push(k - count - 1, k - count, k, k - count - 1, k, k - 1)
        }
      }
    }
  }

  build() {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('section', new Float32BufferAttribute(this.detail, 4))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  }
}

function rectangle(strips: Strips, id: Id, finish: Finish, lift: number, step: number) {
  const [a, b, c, d] = way(id)
  const width = Math.hypot(a[0] - b[0], a[1] - b[1])
  strips.add([middle(a, b), middle(c, d)], width, finish, lift, step)
}

function apron(course: Circuit, strips: Strips) {
  const at = (s: number, d: number) => verge(course, s, d)
  // 444281600 follows the fan groups. Straighten the last 60 m slightly
  // where the in-game two-way dike is wider than the OSM centreline.
  const path = way('444281600')
  const walk = [...path.slice(0, 2), at(1973, 4.45), at(1968, 4.3), ...path.slice(4)]
  strips.add(walk, 3.35, 'walk', 0, 1.92)
  strips.add(way('1073987543'), 2.68, 'paving', 0.048, 2.33)
  for (const [id, s] of [
    ['444281578', 1781],
    ['949216988', 1822],
  ] as const) {
    const p = way(id)
    strips.add([at(s, 1.49), at(s, 2.43), p[id === '444281578' ? 0 : 1]], 2.42, 'paving', 0.043, 1.5)
  }
  const exit = way('46898877')
  strips.add([exit[0], at(1904.3, 5.3), at(1905.7, 2.62), at(1905.7, 1.49)], 3.55, 'lane', 0.051, 1.6)
  // Opposite mouth across the existing dike. Neither branch draws over it.
  strips.add([at(1911.4, -4.35), at(1911.4, -5.27), ...exit.slice(4, 9)], 3.1, 'lane', 0.055, 2.4)

  const edge = way('444281545')
  strips.add(
    [...way('1310918656').slice(0, 1), ...way('949216948'), ...edge.slice(1, 4)],
    4.64,
    'lane',
    0.061,
    2.6,
  )
  strips.add(way('444281596'), 3.45, 'lane', 0.049, 2.7)
  rectangle(strips, '1073987545', 'bay', 0.039, 1.9)
  // Narrow the northern bays at the lamp line and keep their back edge level.
  const [a, , , d] = way('1073987544')
  strips.add([middle(a, at(1915, 6.07)), middle(d, at(1970, 5.78))], 4.12, 'bay', 0.044, 1.9)
  strips.add([at(1896.9, 9.17), at(1900.82, 9.17)], 5.56, 'paving', 0.046, 1.38)
  // Flush stone landings under the benches, covering the parking stripes.
  for (const [s, d] of seats)
    strips.add([at(s - 1.42, d - 0.31), at(s + 1.42, d - 0.31)], 1.86, 'paving', 0.061, 1.42)
  const rack = way('1512991809')
  strips.add([middle(rack[0], rack[3]), middle(rack[1], rack[2])], 3.2, 'paving', 0.056, 1.5)

  // Rotterdamer Straße, with an independent, fenced carriageway for the fair.
  strips.add([...way('444281547'), ...way('178120709').slice(1, 6)], 6.55, 'road', 0.082, 4.1, true)
  strips.add(way('540816881'), 6.34, 'road', 0.081, 4.1, true)
  for (const id of [
    '949216957',
    '949216959',
    '949216953',
    '949216956',
    '949216943',
    '949216944',
    '949216945',
  ] as const)
    strips.add(way(id), 3.7, 'lane', 0.095)
  strips.add(
    [...way('949216958')].reverse().concat([...way('178120710')].reverse().slice(1)),
    8.8,
    'road',
    0.09,
  )
  for (const id of [
    '1307007323',
    '1073564167',
    '984097060',
    '236847846',
    '236847847',
    '1291034127',
  ] as const)
    strips.add(way(id), 3.12, 'paving', 0.064, 2.6)
  for (const id of ['1073564168', '1073564169', '1073564171'] as const)
    strips.add(way(id), 3.7, 'crossing', 0.134, 2)
}

function park(strips: Strips) {
  strips.add(way('178120709').slice(5, 32), 6.55, 'road', 0.12, 6)
  const roundabout = [
    '23473739',
    '542745802',
    '542745801',
    '542745803',
    '542745804',
    '542745805',
  ] as const
  const loop = roundabout.flatMap((id) => way(id).slice(0, -1))
  strips.add([...loop, loop[0]], 5.85, 'lane', 0.11)
  for (const id of [
    '23473738',
    '444281504',
    '444281565',
    '164465624',
    '164465643',
    '949216981',
    '949216980',
    '949216982',
    '444281606',
  ] as const)
    strips.add(way(id), 4.15, 'lane', 0.104)
  strips.add([...way('1307007321'), ...way('1286175140').slice(1, 3)], 6.4, 'road', 0.114)
  strips.add(way('444151653').slice(0, 6), 5.45, 'lane', 0.118)
  strips.add(way('444281611'), 1.73, 'paving', 0.13, 6)
  strips.add([...way('949216955'), ...way('949216954').slice(1)], 4.8, 'paving', 0.12)
  strips.add(way('949216952'), 7.8, 'road', 0.12)
  strips.add(way('444281551'), 3.4, 'paving', 0.115)
  strips.add(way('1073564170'), 3.5, 'paving', 0.125)
  for (const id of ['949216970', '949216972', '949216974', '949216976', '949216978'] as const)
    strips.add(way(id), 3.9, 'bay', 0.087)
  rectangle(strips, '875676870', 'track', 0.11, 6)
  rectangle(strips, '875425416', 'sand', 0.1, 5)
}

export const seats = [
  [1843.4, 8.98],
  [1872.5, 8.6],
  [1916.4, 8.27],
  [1945.8, 7.85],
]
// Visible cultivated rows on either side of the cross-track.
export const rows = [
  ...[-3373, -3367, -3361, -3355, -3349, -3343, -3337, -3198, -3192, -3186, -3180, -3169].map((x) => [
    [x, -3496.8],
    [x, -3547],
  ]),
  ...[-3494, -3499, -3504, -3509].map((z) => [
    [-3274, z],
    [-3209, z],
  ]),
]

export function paths(course: Circuit, ground: Ground) {
  const roads = new Strips(ground)
  apron(course, roads)
  park(roads)
  roads.add(way('181044877'), 3.4, 'lane', 0.074, 2)
  roads.add([verge(course, 2331.6, 2.5), ...way('444281604').slice(2, 5)], 4.2, 'lane', 0.075, 2.6)
  roads.add(way('444281555').slice(3), 3.25, 'dirt', 0.083, 3)
  roads.add(way('1473996641').slice(1), 3.15, 'dirt', 0.08, 3)
  roads.add(way('984097050'), 3.2, 'dirt', 0.068, 3)
  roads.add(way('984097049').slice(0, 4), 2.85, 'dirt', 0.067, 3)
  for (const row of rows) roads.add(row, 1.54, 'soil', 0.075, 4)
  return roads.build()
}
