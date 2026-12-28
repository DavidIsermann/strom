import { Builder, type P } from '../kaiserswerth/fabric'
import { mix, offset, Path, type XYZ } from '../world/path'
import type { Ground } from '../deichweg/profile'
import { lanes, seats } from './sites'
import { Tracks, type Clearing } from './tracks'
import { basket, bench, cross, fishing, gardenWall, gate, picnic, villageLight } from './furniture'
import { board, guide, marker, street } from './signs'
import { orchard, shelter, stable, straw, trailer } from './farms'
import { plank, post } from './surfaces'

// Hand-selected boundaries. The gap between two runs is kept open at every
// driveway. Each run has its own bearing and landward or waterside setback.
type Run = [from: number, to: number, start: number, end: number, style: 'rail' | 'wire' | 'zinc']
const runs: Run[] = [
  [7080, 7128, -5.7, -4.8, 'wire'],
  [7132, 7182, -4.8, -7.2, 'wire'],
  [7435, 7528, 6.6, 4.7, 'wire'],
  [7532, 7583, 4.7, 6.5, 'wire'],
  [7810, 7889, 8.2, 5.5, 'rail'],
  [7961, 8024, -4.45, -5.3, 'wire'],
  [7982, 8003, 32, 34, 'rail'],
  [8073, 8136, 5.8, 4.36, 'wire'],
  [8181, 8244, 4.72, 7.8, 'wire'],
  [8256, 8276, -6.7, -5.1, 'rail'],
  [8335, 8427, 4.33, 5.51, 'wire'],
  [8483, 8510, -5.4, -5.1, 'rail'],
  [8705, 8759, 4.9, 5.57, 'wire'],
  [8918, 9008, 6.7, 5.13, 'wire'],
  [9062, 9131, 5.16, 4.23, 'rail'],
  [9148, 9192, 4.22, 5.62, 'rail'],
  [9404, 9472, -6.83, -5.21, 'wire'],
  [9560, 9634, 7.6, 4.57, 'wire'],
  [9793, 9868, 23, 19.5, 'rail'],
  [9868, 10008, 19.5, 18.3, 'wire'],
  [10017, 10083, 18.3, 18.8, 'rail'],
  [10087, 10169, 18.8, 21, 'wire'],
  [10197, 10247, -7.1, -4.92, 'wire'],
  [10642, 10735, -16.3, -14.5, 'rail'],
  [10754, 10794, -5.7, -5.4, 'rail'],
  [10811, 10829, -5.62, -4.5, 'rail'],
  [10943, 11068, -5.7, -8.5, 'wire'],
  [11352, 11421, 7.6, 5.45, 'wire'],
  [11773, 11843, -7.42, -6.17, 'wire'],
  [11847, 11919, -6.17, -8.8, 'wire'],
  [12382, 12466, -5.88, -9.6, 'wire'],
  [12610, 12765, 5.2, 6.77, 'wire'],
  [13243, 13346, 7.6, 4.75, 'wire'],
  [13655, 13702, 4.32, 5.89, 'wire'],
  [19639, 19713, -6.28, -4.81, 'wire'],
  [19717, 19764, -4.81, -7.15, 'wire'],
  [19902, 19978, 6.95, 4.4, 'wire'],
  [19982, 20043, 4.4, 6.1, 'wire'],
  [20168, 20227, -8.62, -5.42, 'rail'],
  [20231, 20287, -5.42, -6.48, 'rail'],
  [20370, 20412, -4.89, -4.32, 'wire'],
  [20416, 20513, -4.32, -5.84, 'wire'],
  [20567, 20652, 5.91, 8.33, 'wire'],
  [20835, 20916, 5.57, 4.76, 'wire'],
  [20942, 21051, 6.56, 6.86, 'wire'],
  [21471, 21566, -7.45, -5.23, 'wire'],
  [21888, 21948, 5.7, 4.29, 'rail'],
  // Excerpts of OSM fence 741647470 and the paddocks of Rheinheimer Hof.
  [22020, 22131, 4.13, 3.8, 'zinc'],
  [22174, 22346, -22.6, -21.6, 'rail'],
  [22351, 22416, -21.6, -21.2, 'rail'],
  [22423, 22501, -22.7, -22.8, 'wire'],
  [22411, 22512, 4.53, 4.13, 'zinc'],
  [22722, 22795, 4, 4.5, 'zinc'],
  [22931, 23045, 4.07, 5.13, 'zinc'],
  [23206, 23328, 5.18, 6.02, 'zinc'],
  [23470, 23504, -5.27, -4.57, 'wire'],
  [23760, 23826, -4.37, -3.85, 'wire'],
  [23830, 23898, -3.85, -4.45, 'wire'],
  [29597, 29629, -4.6, -4.51, 'wire'],
  [29748, 29769, -4.82, -4.73, 'wire'],
  [30043, 30134, -4.84, -4.52, 'wire'],
  [30321, 30370, -5, -4.68, 'rail'],
  [30424, 30524, -5.27, -7.55, 'rail'],
  [30737, 30795, -6.5, -4.7, 'wire'],
]

// Small built edges of Langst, in front of Nordstadt's measured footprints.
const walls = [
  [8036, 8056, -7.4],
  [8064, 8082, -6.95],
  [8094, 8111, -6.3],
  [8122, 8132, -6.4],
  [8138, 8158, -6.2],
  [8165, 8186, -6.5],
  [8194, 8208, -7.5],
  [8288, 8302, -6.95],
  [8326, 8339, -7.3],
  [8347, 8362, -7.2],
  [8369, 8392, -6.8],
  [8421, 8430, -6.6],
  [8460, 8466, -6.7],
  [8520, 8533, -6.27],
  [8555, 8576, -6.23],
  [8583, 8601, -5.94],
  [8623, 8647, -6.1],
]

function fence(m: Builder, a: XYZ, b: XYZ, style: Run[4], i: number, n: number) {
  const rail = style === 'rail',
    metal = style === 'zinc'
  const h = (rail ? 1.18 : 1.04) + 0.034 * Math.sin(i * 2.7)
  const end = i === 0 || i === n
  const w = end ? 0.155 : metal ? 0.054 : rail ? 0.118 : 0.094
  const paint = metal ? 0x677676 : post([0x85694d, 0x776453, 0x69543e, 0x887459][i % 4])
  m.at(b.x, b.y, b.z, Math.atan2(b.z - a.z, b.x - a.x), () => {
    m.box(0, -0.23, 0, w, h + 0.23, w, paint)
    m.detail(1, () => {
      m.box(0, -0.08, 0, w + 0.006, 0.234, w + 0.006, metal ? 0x414c46 : 0x493d30)
      if (!metal) m.box(0, h, 0, w, 0.014, w, 0xa88c68)
    })
  })
  if (!i) return
  const x = b.x - a.x,
    z = b.z - a.z
  const length = Math.hypot(x, z)
  m.at(a.x, a.y, a.z, Math.atan2(z, x), () => {
    const dy = b.y - a.y
    if (rail) {
      for (const y of [0.44, 0.955])
        m.beam([0, y, 0.07], [length, y + dy, 0.07], 0.045, plank(0x906f4e), 0.137)
    } else {
      // Thin strands stay double sided. Omit fine wires at distance.
      const strand = (y: number, t: number, colour: number) => {
        const start: P = [0, y, 0],
          finish: P = [length, y + dy, 0]
        m.face(colour, start, finish, [length, y + dy + t, 0], [0, y + t, 0])
      }
      strand(0.925, metal ? 0.031 : 0.019, metal ? 0x65736d : 0x5c5950)
      m.detail(1, () => {
        for (const y of metal ? [0.17, 0.34, 0.53, 0.74] : [0.353, 0.642]) strand(y, 0.011, 0x57534a)
      })
      m.detail(2, () => {
        if (metal)
          for (let k = 1; k < 14; k++) {
            const u = (k * length) / 14,
              y = (k * dy) / 14
            m.face(
              0x5a6865,
              [u, y + 0.17, 0],
              [u + 0.01, y + 0.17, 0],
              [u + 0.01, y + 0.93, 0],
              [u, y + 0.93, 0],
            )
          }
        else m.box(0, 0.881, 0, 0.127, 0.053, 0.128, 0x514b42)
      })
    }
    if (i === 1 || i === n) {
      const start = i === 1
      m.beam(
        [start ? 0 : length, (start ? 0 : dy) + 0.87, 0],
        [start ? 1.38 : length - 1.38, (start ? 0 : dy) - 0.14, 0],
        metal ? 0.043 : 0.085,
        paint,
      )
    }
  })
}

export function layout(path: Path, ground: Ground) {
  const fittings = new Map<number, Builder>()
  const surfaces = new Map<number, Tracks>()
  const clear: Clearing[] = []
  const extended = new Set<number>()
  const chunkKey = (s: number) => Math.floor(s / 125) * 125
  function chunk<T>(map: Map<number, T>, s: number, make: new () => T) {
    const key = chunkKey(s)
    let part = map.get(key)
    if (!part) map.set(key, (part = new make()))
    return part
  }
  const builder = (s: number) => chunk(fittings, s, Builder)
  const track = (s: number) => chunk(surfaces, s, Tracks)
  for (const lane of lanes) track(lane[0]).append(path, ground, lane, clear)
  function point(s: number, right: number) {
    const p = offset(path.at(s), right)
    p.y = ground(p.x, p.z)
    return p
  }
  // With yaw = 0 local +X follows the rider and +Z points right.
  function place(
    s: number,
    right: number,
    yaw: number,
    draw: (m: Builder) => void,
    cut?: number,
    footprint?: [number, number],
  ) {
    const m = builder(s),
      q = point(s, right),
      p = path.at(s)
    const angle = Math.atan2(p.dz, p.dx) + yaw
    m.at(q.x, q.y, q.z, angle, () => draw(m))
    if (footprint) track(s).contact(ground, q, angle, ...footprint)
    else if (!cut) track(s).contact(ground, q, angle, 0.87, 0.85)
    if (cut && cut >= 2) extended.add(chunkKey(s))
    if (cut) clear.push({ x: q.x, z: q.z, radius: cut })
  }
  function span(
    from: number,
    to: number,
    right: number,
    draw: (m: Builder, w: number, rise: number) => void,
  ) {
    const a = point(from, right),
      b = point(to, right),
      m = builder(from)
    const w = Math.hypot(b.x - a.x, b.z - a.z)
    const angle = Math.atan2(b.z - a.z, b.x - a.x)
    m.at(a.x, a.y, a.z, angle, () => draw(m, w, b.y - a.y))
    track(from).contact(
      ground,
      point((from + to) / 2, right),
      angle,
      w + 1.4,
      w < 6 ? 1.89 : 1.04,
      w < 6,
    )
  }
  for (const [from, to, start, end, style] of runs) {
    let a = point(from, start)
    const n = Math.ceil((to - from) / (style === 'rail' ? 2.78 : style === 'wire' ? 3.74 : 3.12))
    for (let i = 0; i <= n; i++) {
      const s = mix(from, to, i / n)
      const b = point(s, mix(start, end, i / n))
      fence(builder(s), a, b, style, i, n)
      track(s).contact(ground, b, 0, 0.62, 0.56)
      a = b
    }
  }
  for (const [a, b, d] of walls) span(a, b, d, (m, w, r) => gardenWall(m, w, r, a % 3 !== 0))
  for (const [a, b, d, wood] of [
    [7128, 7132, -4.8, 0],
    [7528, 7532, 4.7, 1],
    [10083, 10087, 18.8, 1],
    [11843, 11847, -6.17, 0],
    [19713, 19717, -4.81, 0],
    [19978, 19982, 4.4, 1],
    [20227, 20231, -5.42, 1],
    [20412, 20416, -4.32, 0],
    [22346, 22351, -21.6, 1],
    [23826, 23830, -3.85, 0],
  ])
    span(a, b, d, (m, w, r) => gate(m, w, r, !!wood))

  for (const [s, d, style] of seats) {
    const p = path.at(s),
      angle = Math.atan2(p.dz, p.dx)
    track(s).contact(
      ground,
      point(s, d - 0.17 * Math.sign(d)),
      angle,
      3.54,
      style === 'table' ? 3.5 : 2.24,
      true,
    )
    track(s).contact(ground, point(s, d), angle, 2.7, 1.22)
    place(
      s,
      d,
      d > 0 ? Math.PI : 0,
      (m) => {
        if (style === 'table') picnic(m)
        else bench(m, style === 'metal')
      },
      0.15,
    )
  }
  for (const [s, d] of [
    [7034, -3.76],
    [7212, -3.69],
    [7642, -3.71],
    [7882, -3.81],
    [8676, 3.82],
    [9481, 3.9],
    [9935, -3.74],
    [10435, -3.83],
    [11441, -3.76],
    [12160, -3.8],
    [12472, 3.73],
    [13641, 3.68],
  ])
    place(s, d, 0, basket)

  const ahead = Math.PI / 2
  // Local network guideposts 1021069430, 4270377142/3/4/6 and routes east.
  for (const [s, d, a, b, node] of [
    [7939, 4.1, 0, 1, 5],
    [9147, -4.15, 2, 3],
    [10300, 4.16, 4, 0],
    [11568, 4.25, 4, 5],
    [12380, 4.09, 6, 0, 94],
    [20915, -4.06, 7, 8],
    [22017, -4.13, 9, 7],
  ])
    place(s, d, ahead + Math.sign(d) * 0.36, (m) => guide(m, a, b, node))
  for (const [s, d, i] of [
    [8033, -4.2, 0],
    [8661, -3.73, 1],
    [9133, 4.02, 2],
    [20366, -3.88, 3],
  ])
    place(s, d, ahead + Math.sign(d) * 0.36, (m) => street(m, i))
  for (const [s, d, turn] of [
    [9674, 3.85, 0],
    [13720, 3.94, 0],
    [19814, -3.66, 1],
    [21641, 3.56, 0],
    [22897, 3.92, 0],
    [29593, 3.56, 0],
    [30371, -3.89, 0],
    [30395, 4.1, 0],
    [31061, 3.77, 0],
  ])
    place(s, d, ahead + Math.sign(d) * 0.33, (m) => marker(m, !!turn))
  for (const [s, d, id] of [
    [7004, -3.95, 0],
    [10583, 4.15, 0],
    [13735, 4.37, 1],
    [20935, 4.24, 2],
    [21994, 3.92, 0],
    [22912, -4.11, 2],
    [30372, 4.42, 0],
  ])
    place(s, d, ahead + Math.sign(d) * 0.78, (m) => board(m, id), 0.2, [1.8, 0.85])
  place(8517, 3.82, Math.PI - 0.3, cross, 0.3, [1.74, 1.56])
  for (const s of [8052, 8130, 8228, 8372, 8509, 8638, 9133]) place(s, -4.9, 0, villageLight)
  // Bare trellis ends extend back into the two mapped orchards. No
  // planted geometry: leave crowns and ground vegetation to the other stages.
  for (const [first, last, near, far] of [
    [7986, 8002, 36, 55],
    [9950, 10000, 21, 49],
    [10046, 10068, 21, 48],
  ]) {
    for (let s = first; s <= last; s += 4.5) {
      const m = builder(s)
      let lastPost: XYZ | undefined
      for (let d = near; d <= far; d += 6) {
        const p = point(s, d)
        m.box(p.x, p.y - 0.17, p.z, 0.103, 2.67, 0.103, post(0x857359))
        if (lastPost) {
          const a = lastPost
          m.detail(1, () => {
            for (const h of [1.01, 2.26])
              m.face(
                0x65645a,
                [a.x, a.y + h, a.z],
                [p.x, p.y + h, p.z],
                [p.x, p.y + h + 0.019, p.z],
                [a.x, a.y + h + 0.019, a.z],
              )
          })
        } else {
          const q = point(s, d + 1.42)
          m.beam([q.x, q.y - 0.13, q.z], [p.x, p.y + 1.88, p.z], 0.067, post(0x6a593e))
        }
        lastPost = p
      }
    }
  }
  // Compacted turning space inside the orchard entrance and at the loading bay.
  const yard = path.at(10023)
  track(10023).contact(ground, point(10023, 21.5), Math.atan2(yard.dz, yard.dx) - 0.07, 27, 6.4, true)
  place(10030, 23.5, Math.PI, orchard, 4, [15, 9.3])
  place(10779, -21.1, 0.07, shelter, 2, [10.6, 6.6])
  place(19970, 10.05, 0.17, trailer, 1, [6.1, 3.54])
  place(19961, 15.2, 0.09, straw, 1, [4.74, 4.15])
  place(20416, -16.3, -0.17, straw, 1, [4.7, 4.15])
  place(20210, -17.4, -0.14, shelter, 2, [11.4, 6.65])
  place(22366, -29.4, -0.06, stable, 6, [22, 10.7])
  place(24063, 4.69, 0.13, fishing, 0.1, [2.1, 1.8])
  return { fittings, surfaces, clear, extended }
}
