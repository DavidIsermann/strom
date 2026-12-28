import { clamp, mix, offset, seeded } from '../world/path'
import { parking } from './freight'
import { type Harbour, type Point, white } from './geometry'
import { Skin } from './surfaces'

// Longitudinal stations, signed offsets from the riding line. The forecourts
// use the *game* gate openings, several of which differ from the map.
const entries = [
  [13799, 15, -26],
  [13971, 16, -32],
  [14184, 18, -34],
  [14366, 13, -24],
  [14524, 12, -14],
  [14598, 13, -18],
  [14731, 18, 16],
  [14930, 10, 19],
  [15048, 8, 19],
  [15235, 11, 26],
  [15357, 10, 24],
  [15490, 15, -19],
  [15581, 9, 21],
  [15642, 12, -19],
  [15733, 15, -22],
  [15810, 12, -23],
  [15984, 14, -16],
  [16133, 18, -21],
  [16589, 13, -15],
  [16656, 13, 16],
  [16982, 14, -17],
  [16996, 14, 24],
  [17066, 12, 23],
  [17353, 17, 21],
  [17435, 12, -24],
]

const blocks = [
  // south gate and goods entrance
  [13785, 13844, -23, -5],
  [13844, 13871, -20.4, -5],
  [14025, 14126, -25.9, -5.7],
  [14203, 14270, -26, -6.2],
  [14392, 14518, -23, -5.7],
  // Spedition, workshops and parking opposite
  [14940, 15027, -31, -2.18],
  [14946, 14986, 9, 10.5],
  [15027, 15088, -10.87, -2.18],
  [15088, 15117, -24, -2.18],
  [15117, 15177, -10.98, -5.7],
  [15177, 15250, -30, -5.9],
  [15250, 15286, -10.18, -5.8],
  [15286, 15340, -27, -2.18],
  [15110, 15141, 9, 23],
  [15141, 15174, 9, 10.45],
  [15174, 15229, 9, 11.86],
  [15239, 15284, 9, 25],
  [15297, 15326, 9, 11.5],
  [15549, 15573, 9, 13.3],
  [15652, 15774, 9, 13.15],
  // cut through the industrial yards and the terminal
  [15507, 15582, -19, -5.6],
  [15683, 15691, -24, -2.18],
  [15691, 15723, -6.1, -2.18],
  [15723, 15744, -22, -2.18],
  [15846, 15858, -31, -5.7],
  [15858, 15893, -18.7, -5.7],
  [15905, 15972, -21, -5.7],
  [16030, 16064, -24, -5.6],
  [16288, 16376, -20, -2.18],
  [16376, 16579, -13, -6.1],
  [16451, 16568, 2.18, 13.4],
  [16568, 16670, 2.18, 15.2],
  [16924, 16981, 5.6, 24],
  [17008, 17075, 5.7, 23],
  // Düsseldorfer Straße
  [17192, 17245, -33, -9.8],
  [17245, 17290, -24, -9.8],
  [17290, 17345, -21, -9.8],
  [17345, 17361, -25, -9.8],
  [17361, 17429, -16, -9.8],
  [17429, 17456, -23, -9.8],
  [17216, 17244, 7.5, 20.6],
  [17272, 17301, 7.5, 24],
]

function point(site: Harbour, s: number, r: number, dy: number): Point {
  const p = offset(site.course.at(s), r)
  return [p.x, site.ground(p.x, p.z) + dy, p.z]
}

// Each slab has intermediate terrain samples. UVs continue over
// the whole slab, including across the drainage slope at the edge.
function apron(site: Harbour, from: number, to: number, left: number, right: number, entry = false) {
  const n = Math.ceil((to - from) / 8.6),
    m = Math.ceil((right - left) / 8)
  const bays = from === 16451 || from === 15652
  const previous =
    !entry && blocks.find(([, end, l]) => end === from && Math.sign(left) === Math.sign(l))
  const next = !entry && blocks.find(([start, , l]) => start === to && Math.sign(left) === Math.sign(l))
  const trucks = parking.filter(
    ([x, z]) => x >= from - 9 && x <= to + 9 && z >= left - 9 && z <= right + 9,
  )
  const random = seeded(Math.floor(from * 19))
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const b = site.batch(from + ((to - from) * (i + 0.5)) / n)
      b.level = 1
      const shade = 0.79 + random() * 0.17
      const paver = entry ? 0xe0ded8 : white
      const nearby = trucks.filter(
        ([x, z]) =>
          Math.abs(x - (from + ((i + 0.5) * (to - from)) / n)) < 13 &&
          Math.abs(z - (left + ((j + 0.5) * (right - left)) / m)) < 13,
      )
      const cols = Math.max(2, Math.ceil((right - left) / m / (nearby.length ? 1 : 1.72))),
        rows = Math.ceil((to - from) / n / (nearby.length ? 1.18 : 1.98))
      for (let k = 0; k <= rows; k++) {
        const v = k / rows,
          s = from + ((to - from) * (i + v)) / n
        const frame = site.course.at(s)
        for (let l = 0; l <= cols; l++) {
          const u = l / cols,
            r = left + ((right - left) * (j + u)) / m
          const f = offset(frame, r)
          // A neighbouring slab shares this lip. Turning both down would
          // expose a line of grass across the middle of the freight yard.
          const shared = (s === from && previous) || (s === to && next)
          const joint = shared && r >= shared[2] && r <= shared[3]
          const edge = Math.min(joint ? 1 : Math.min(s - from, to - s), r - left, right - r)
          const foot = left < 0 ? r - left : right - r
          const h = (entry ? 0.095 : 0.058) * clamp(edge * 3, 0, 1) - (edge < 0.01 ? 0.012 : 0)
          const terrain = site.ground(f.x, f.z)
          const y = terrain + (Math.abs(r) < 2.2 ? clamp(frame.y - terrain - 0.005, 0.05, 0.13) : h)
          const nearWall = entry ? 1 : 0.49 + 0.51 * clamp(foot * 0.67, 0, 1)
          let ao = nearWall
          for (const [x, z, a, , cab] of nearby) {
            const u = (s - x) * Math.cos(a) + (r - z) * Math.sin(a),
              v = (r - z) * Math.cos(a) - (s - x) * Math.sin(a)
            const outside = Math.max(-8 - u, u - (cab ? 8 : 5), Math.abs(v) - 0.85)
            ao = Math.min(ao, 0.19 + 0.81 * clamp((outside + 0.21) / 1.31, 0, 1))
          }
          const id = b.vertex([f.x, y, f.z], paver, bays ? Skin.Bays : Skin.Concrete, u, v, shade * ao)
          if (k && l) b.link(id - cols - 2, id - cols - 1, id, id - 1)
        }
      }
    }
}

// Signed centre and width of the truck lane. Pinch at the last warehouse,
// then follow Floßstraße around the railway cut to the B 288 abutment.
// The two arms of the original roundabout merge on the smoothed course.
const approach = [
  [17177, -6.75, 6.6],
  [17460, -6.75, 6.6],
  [17499, -4.81, 4.27],
  [17524, -4.81, 4.27],
  [17585, -8.17, 6.6],
  [17714, -7.82, 6.6],
  [17744, -9.48, 6.5],
  [17769, -13.1, 5.38],
  [17794, -18.75, 4.78],
  [17825, -12.64, 6.2],
  [17858, -9.12, 9.5],
  [17917, -9.02, 8.82],
  [17940, -9.15, 9.22],
  [17963.075, -9.68, 10.74],
]

function alignment(s: number) {
  const i = approach.findIndex(([end], i) => i > 0 && s <= end + 0.001)
  const [a, x, w] = approach[i - 1],
    [b, y, l] = approach[i]
  const t = clamp((s - a) / (b - a), 0, 1)
  const curve = t * t * (3 - 2 * t)
  const width = mix(w, l, curve)
  return { startR: mix(x, y, curve) - width / 2, width }
}

// Make a continuous cambered lane on the river side, narrowing where the
// smoothed course hugs the embankment. The industrial road west of the
// swing bridge runs on the opposite side.
function street(site: Harbour, from: number, to: number, west: boolean) {
  const n = Math.ceil((to - from) / 12)
  for (let i = 0; i < n; i++) {
    const start = from + ((to - from) * i) / n
    const b = site.batch(start)
    const rows = 6
    const prev: number[] = []
    for (let k = 0; k <= rows; k++) {
      const v = k / rows,
        s = from + ((to - from) * (i + v)) / n
      const p = site.course.at(s)
      const end = clamp((west ? s - from : Math.min(s - from, to - s)) / 7, 0, 1)
      const { width, startR } = west
        ? alignment(s)
        : { width: 5.95 - 1.1 * clamp((s - 15920) / 185, 0, 1), startR: 3.05 }
      // The abutment matches the first section of nordbruecken, including
      // its tangent and the 20 cm step down from cycleway to asphalt.
      const bearing = clamp((s - 17935) / 28, 0, 1)
      const span = Math.max(
        clamp(Math.min((s - 17771) / 10, (17799 - s) / 1.4), 0, 1),
        clamp((s - 17924) / 9, 0, 1),
      )
      // Fallback terrain omits the embankment beneath the viaduct. Hold the
      // road on grade and return both sides to ground except across the
      // railway cutting and the street below the west bearing.
      const ramp = clamp((s - 17752) / 20, 0, 1)
      const grade = p.y + mix(0.043, -0.235, clamp((s - 17811) / 52, 0, 1))
      const asphalt = mix(1, 0.41, clamp((s - 17845) / 105, 0, 1))
      let last = -1
      const surface = (r: number, h: number, paint: number, u: number, skin = Skin.Solid, shade = 1) => {
        const a = offset(p, startR + r)
        if (bearing) {
          const right = r - width / 2
          a.x = mix(a.x, -8002.2 + 0.84233 * (s - to) + 0.53896 * right, bearing)
          a.z = mix(a.z, -13079.3 - 0.53896 * (s - to) + 0.84233 * right, bearing)
        }
        const terrain = site.ground(a.x, a.z)
        const level = terrain + ramp * Math.max(0, grade - terrain)
        const edge = r < -0.22 || r > width + 0.25
        const base = edge ? mix(terrain, level, span) : level
        const y = base + (h + 0.08) * end - 0.08
        const tone = skin === Skin.Road ? asphalt : 1
        return b.vertex([a.x, y, a.z], paint, skin, u, v, shade * tone)
      }
      let col = 0,
        previous = -1
      function join(id: number, first = false) {
        if (k && !first) b.link(previous, prev[col], id, last)
        previous = prev[col]
        prev[col++] = id
        last = id
      }
      const drop = entries.reduce(
        (a, [x, w]) => Math.min(a, clamp((Math.abs(s - x) - w / 2) * 0.5, 0, 1)),
        1,
      )
      const kerb = (west ? 0.03 : 0.053) * drop
      join(surface(-0.26, -0.1 * drop - 0.81 * span, 0x6a665b, 0), true)
      join(surface(-0.19, 0.06 + kerb + 0.79 * span, 0x81796a, 0))
      join(surface(-0.038, 0.06 + kerb + 0.79 * span, 0xa7a192, 1))
      join(surface(0, 0.034 + kerb, 0xb6b4aa, 1))
      join(surface(0.012, 0.05, 0x665f55, 1))
      for (let j = 0; j <= 4; j++) {
        const t = j / 4
        join(
          surface(
            0.012 + (width - 0.012) * t,
            0.05 + Math.sin(Math.PI * t) * 0.045,
            white,
            t,
            Skin.Road,
            j === 0 || j === 4 ? 0.76 : 1,
          ),
          j === 0,
        )
      }
      // Formwork joints and a darker toe on the retaining wall, especially
      // visible when the fallback terrain leaves the entire wall exposed.
      if (start >= 17750) {
        join(surface(width, 0.05, 0xb9b8b2, 0.95, Skin.Concrete), true)
        join(surface(width + 0.16, 0.058 + 0.79 * span, white, 1, Skin.Concrete))
        join(surface(width + 0.32, -0.09 - 0.81 * span, 0x9b9d96, 0, Skin.Concrete))
      } else {
        join(surface(width, 0.05, 0x666058, 0), true)
        join(surface(width + 0.16, 0.058, 0xafa698, 1))
        join(surface(width + 0.32, -0.09, 0x776f61, 1))
      }
    }
  }
}

function drainage(site: Harbour, s: number, left: number, right: number) {
  const b = site.batch(s)
  b.level = 1
  const n = Math.ceil((right - left) / 0.94)
  for (let i = 0; i < n; i++) {
    const r = left + ((right - left) * i) / n,
      q = left + ((right - left) * (i + 1)) / n
    const a = (x: number, z: number) => point(site, x, z, 0.119)
    b.face(a(s, r), a(s, q), a(s + 0.31, q), a(s + 0.31, r), white, Skin.Gutter)
  }
}

// Short transverse strip from a gate across the verge to the lowered kerb
// of the truck lane. The stone edging on the cycleway remains continuous.
function kerbCut(site: Harbour, s: number, width: number, west: boolean) {
  const b = site.batch(s)
  b.level = 1
  const n = Math.ceil(width / 1.5)
  for (let i = -1; i <= n + 1; i++) {
    const v = clamp(i / n, 0, 1)
    const p = site.course.at(s + width * (v - 0.5) + (i - n * v) * 0.12)
    for (let j = 0; j <= 1; j++) {
      const t = west ? 1 - j : j
      const { x, z } = offset(p, west ? -2.18 - t * 1.35 : 2.18 + t * 0.78)
      const y = site.ground(x, z)
      const h = i < 0 || i > n ? -0.02 : t ? 0.069 : clamp(p.y - y - 0.005, 0.05, 0.13)
      const id = b.vertex([x, y + h, z], 0xd4d0c8, Skin.Concrete, 0.2 + t * 0.18, v, 0.9)
      if (i >= 0 && j) b.link(id - 3, id - 2, id, id - 1)
    }
  }
}

function swanNeck(site: Harbour, s: number, r: number) {
  const f = site.at(s, r),
    side = Math.sign(r)
  f.post(0, 0, -0.24, 6.17, 0.094, 0x6a7475, 0.055)
  f.box(0, 6.14, side * 0.57, 0.087, 0.085, 1.21, 0x707877)
  f.box(0, 6.11, side * 1.36, 0.41, 0.16, 0.79, 0x495258)
  f.box(0, 6, side * 1.36, 0.34, 0.075, 0.68, 0xe9e3ce)
  const [x, y, z] = f.point(0, 5.94, side * 1.36)
  site.lamps.push({ x, y, z })
  f.b.level = 2
  f.post(0, 0, -0.21, 0.42, 0.143, 0x41494b)
  f.box(0, 0.91, -side * 0.09, 0.093, 0.37, 0.025, 0x333f43)
  f.box(0, 1.54, 0, 0.19, 0.075, 0.19, 0xe6b253)
}

export function paving(site: Harbour) {
  street(site, 13763, 16202, false)
  street(site, 17177, approach[approach.length - 1][0], true)
  for (const [a, b, x, z] of blocks) apron(site, a, b, x, z)
  for (const [s, w, r] of entries) {
    // Pave from the existing shoulder to the gate, clear of the cycle path.
    const left = r < 0 ? r : s < 16200 ? 9 : 2.18
    const right = r > 0 ? r : s > 17177 ? -10.05 : -2.18
    apron(site, s - w / 2, s + w / 2, left, right, true)
    if (r < 0 && s < 16200) kerbCut(site, s, w, false)
    if (r > 0 && s > 17177) kerbCut(site, s, w, true)
  }
  for (const s of [
    13797, 13968, 14188, 14365, 14524, 14993, 15104, 15314, 15488, 15730, 16132, 16585, 16983,
  ])
    drainage(site, s, -6.48, -2.37)
  for (const s of [16654, 16996, 17066, 17352]) drainage(site, s, 2.37, 6.11)
  for (const s of [15234, 15356]) drainage(site, s, 9.3, 14.2)
  drainage(site, 17434, -14.5, -10.65)
  for (const s of [
    13787, 13828, 13935, 13995, 14071, 14142, 14224, 14304, 14382, 14463, 14540, 14619, 14704, 14795,
    14871, 14949, 15023, 15094, 15134, 15174, 15215, 15255, 15296, 15337, 15377, 15418, 15503, 15567,
    15631, 15709, 15783, 15861, 15942, 16027, 16106, 16181,
  ])
    swanNeck(site, s, 2.72)
  for (const s of [17206, 17274, 17329, 17375]) swanNeck(site, s, -3.19)
}
