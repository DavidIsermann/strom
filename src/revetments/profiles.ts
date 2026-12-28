import { Path, clamp, mix, offset, seeded, type Section, type XYZ } from '../world/path'
import { axes, eastBars, westBars } from './sites'

export type Ground = (x: number, z: number) => number
export type Course = { route: readonly XYZ[]; eastBank: readonly XYZ[]; westBank: readonly XYZ[] }

type Sample = XYZ & { grain: number; tone: number }
type Row = Sample[]
export type Patch = {
  x: number
  z: number
  radius: number
  first: number
  end: number
  farFirst: number
  farEnd: number
  foamFirst: number
  foamEnd: number
  kind: 'groyne' | 'slope' | 'gravel' | 'slab'
}

// Arc metres along the actual banks, north to south. Leave the harbour,
// passenger pier, quay, Schwarzbach and landing ramps to their own models.
const eastSlopes = [
  [4395, 4900],
  [4980, 5110],
  [5370, 5600],
  [5795, 5875],
  [6040, 6335],
  [6348, 6616],
  [6620, 7065],
  [7072, 7880],
  [8050, 8310],
  [8495, 8730],
  [8830, 9130],
  [9240, 9565],
  [9700, 10020],
  [10085, 10185],
  [10595, 10665],
  [17845, 18010],
  [18145, 18315],
  [18470, 18645],
]
const westSlopes = [
  [3000, 3220],
  [3300, 3540],
  [13170, 13480],
  [13600, 13720],
  [15530, 15740],
]

function at(p: Section, d: number, y: number, grain: number, tone: number): Sample {
  return { x: p.x - p.dz * d, y, z: p.z + p.dx * d, grain, tone }
}

const eased = (t: number) => {
  t = clamp(t, 0, 1)
  return t * t * (3 - 2 * t)
}

/** The course deliberately smooths bays and the DGM flattens water. Keep
 * the OSM azimuth, but bury the landward end and join the toe to the actual
 * low-water line, including the two ends cut off by smoothing at the B288. */
export function exposedAxis(coordinates: number[], ground: Ground) {
  const points: XYZ[] = []
  for (let i = 0; i < coordinates.length; i += 2)
    points.push({ x: coordinates[i], z: coordinates[i + 1], y: 0 })
  const axis = new Path(points, false)
  const floor = (p: XYZ) => ground(p.x, p.z)
  const start = axis.at(0),
    tip = axis.at(axis.length)
  let root = 0,
    toe = 0
  while (root < axis.length && floor(axis.position(root)) > 0) root += 1
  // The mapped foot at Schnellenburg starts on the water side.
  if (floor(start) < 0) while (root > -16 && floor(offset(start, 0, 0, root)) < 0.64) root -= 1
  if (floor(tip) > -0.6) while (toe < 7 && floor(offset(tip, 0, 0, toe)) > -0.99) toe += 1
  if (toe) points.push(offset(tip, 0, 0, toe))
  if (root < 0) points.unshift(offset(start, 0, 0, root))
  else if (root > 13) {
    const trim = root - 13
    points.splice(0, axis.distances.filter((d) => d <= trim).length, axis.position(trim))
  }
  return new Path(points, false)
}

function groyne(path: Path, ground: Ground, id: number) {
  const rand = seeded(id)
  // DOP cross-sections show markedly slimmer, lower spurs at Bockum
  // than the broad heads on the Meerbusch gravel bars.
  const bockum = id >= 115164931 && id <= 115164935
  const crown = (bockum ? 0.5 : 0.56) + (bockum ? 0.21 : 0.4) * rand()
  const high = bockum ? 0.69 + 0.23 * rand() : 0.86 + 0.53 * rand()
  const slope = (bockum ? 1.38 : 1.85) + rand() * (bockum ? 0.39 : 0.78)
  const phase = rand() * 6.28
  return (s: number) => {
    const p = path.at(s, 10)
    // Round the inside of a dog-leg without moving either endpoint.
    const delta = Math.min(s, path.length - s, 9)
    const a = path.position(s - delta),
      b = path.position(s + delta)
    p.x += 0.27 * (a.x + b.x - 2 * p.x)
    p.z += 0.27 * (a.z + b.z - 2 * p.z)
    const remaining = path.length - s
    const cap = eased(remaining / (bockum ? 3.35 : 4.7))
    const root = eased(s / 4.5)
    const worn = Math.sin(0.47 * s + phase) * 0.07 + Math.sin(0.16 * s - phase) * 0.085
    const height = high + 0.23 * (remaining / path.length) + worn
    const shoulder = 1 + 0.08 * Math.sin(s * 0.81 + phase) + 0.055 * Math.cos(s * 0.26 - phase)
    const foot = shoulder * (crown + height * slope + 0.65) * (0.13 + 0.87 * Math.sqrt(cap))
    const row: Row = []
    for (const i of [-4, -3, -2, -1, 0, 1, 2, 3, 4]) {
      const k = Math.abs(i)
      const ridge = Math.min(foot * 0.41, crown * (0.86 + 0.25 * rand()))
      const fraction = Math.max(0, (k - 1) / 3)
      const d = Math.sign(i) * mix(ridge, foot * (0.91 + 0.18 * rand()), fraction)
      const point = offset(p, d)
      const floor = ground(point.x, point.z)
      const h = height * (1 - fraction) - fraction * 0.34 + (0.5 - rand()) * 0.23
      const cut = mix(-0.31, h, cap)
      // Let the sides disappear inside the ground even on steep cross-slopes.
      const crest = Math.max(cut, floor + 0.22 - 0.72 * fraction)
      const y = mix(floor - 0.24, crest, root)
      row.push(at(p, d, y, 1, 0.42 + rand() * 0.44 - fraction * 0.14))
    }
    return row
  }
}

/** Stone pitching tapers irregularly at the upper edge and between reaches.
 * Stop on the lower face, before the near-horizontal path shoulder. */
function armour(bank: Path, sign: number, from: number, to: number, ground: Ground, lane: Path) {
  const rand = seeded(from)
  return (s: number) => {
    const p = bank.at(s, 8)
    const cut = eased(Math.min(s - from, to - s) / 9)
    const width = 5.95 + 1.1 * Math.sin(0.11 * s) + 0.82 * Math.sin(0.037 * s) + 0.76 * rand()
    // At Bockum the pitching climbs to the edge of the towpath. Keep
    // the verge clear even where the smoothed line rounds a corner.
    const inland =
      sign === 1 && s >= 6040 && s < 7740 ? clamp(lane.project(p).separation - 5.8, 4, width + 6) : width
    const foot = 1.3 + 0.24 * Math.cos(0.52 * s) + 0.4 * rand()
    const row: Row = []
    for (let i = 0; i <= 7; i++) {
      const t = i / 7
      const d = sign * mix(foot, -inland, t)
      const pos = offset(p, d)
      const floor = ground(pos.x, pos.z)
      const thickness = (0.12 + 0.22 * rand()) * (1 - 0.27 * t)
      const top = floor + (i === 0 || i === 7 ? -0.27 : thickness)
      const y = mix(floor - 0.3, top, cut)
      const grain = 0.82 + 0.13 * Math.sin(0.047 * s + t * 1.6) + 0.05 * rand()
      row.push(at(p, d, y, grain, 0.36 + 0.42 * rand()))
    }
    return sign === 1 ? row.reverse() : row
  }
}

function bar(bank: Path, sign: number, profile: number[], ground: Ground) {
  let index = 0
  const rand = seeded(profile[0])
  return (s: number) => {
    while (index + 4 < profile.length && s > profile[index + 2]) index += 2
    const [a, b] = [profile[index], profile[index + 2]]
    const width = mix(profile[index + 1], profile[index + 3], (s - a) / (b - a))
    const p = bank.at(s, 18)
    const cut = eased(Math.min(s - profile[0], profile[profile.length - 2] - s) / 8)
    const toe = 0.42 + width + rand() * 0.78
    const rise = 0.34 + 0.022 * width + 0.085 * Math.cos(0.26 * s)
    const row: Row = []
    for (const [d, h] of [
      [toe + 0.85, -0.26],
      [toe * 0.83, 0.16],
      [toe * 0.43, rise * 0.78],
      [0, rise],
      [-2.2, 0.65],
      [-5, -0.4],
    ]) {
      const pos = offset(p, sign * d)
      const floor = ground(pos.x, pos.z)
      const top = d === -5 ? floor - 0.22 : Math.max(floor - 0.08, h + 0.115 * (rand() - 0.5))
      const y = mix(Math.max(-0.4, floor - 0.2), top, cut)
      row.push(at(p, sign * d, y, 0.08 + 0.18 * rand(), 0.43 + 0.32 * rand()))
    }
    return sign === 1 ? row.reverse() : row
  }
}

export function beds(options: Course, ground: Ground) {
  const positions: number[] = [],
    grain: number[] = [],
    indices: number[] = []
  const foam: number[] = [],
    wash: number[] = [],
    foamIndices: number[] = []
  const far: number[] = []
  const patches: Patch[] = []

  // Find contact along the actual cross-section, not a second approximate
  // bank line. A broken wash moves over y=0, occluded by both bed and rocks.
  function edge(row: Row, side: number, power: number) {
    for (let i = side === 1 ? row.length - 1 : 0; i - side >= 0 && i - side < row.length; i -= side) {
      const a = row[i],
        b = row[i - side]
      if (a.y > 0 || b.y <= 0) continue
      const t = -a.y / (b.y - a.y)
      const x = mix(a.x, b.x, t),
        z = mix(a.z, b.z, t)
      const scale = 1 / Math.hypot(a.x - b.x, a.z - b.z)
      const dx = (a.x - b.x) * scale,
        dz = (a.z - b.z) * scale
      const first = foam.length / 3
      for (const d of [-0.64, 2.6]) {
        foam.push(x + dx * d, 0, z + dz * d)
        wash.push(d, power)
      }
      return first
    }
    return -1
  }

  function strip(
    kind: Patch['kind'],
    from: number,
    to: number,
    step: number,
    profile: (s: number) => Row,
    sides: number[],
  ) {
    const n = Math.ceil((to - from) / step - 1e-8)
    const previous = sides.map(() => -1)
    let patch: Patch | undefined
    let coarseRow = positions.length / 3
    function bridge(dst: number[], from: number, to: number, width: number) {
      for (let i = 0; i < width - 1; i++) {
        const a = from + i,
          b = to + i
        dst.push(a, a + 1, b, b, a + 1, b + 1)
      }
    }
    for (let j = 0; j <= n; j++) {
      const s = mix(from, to, j / n)
      const row = profile(s)
      const base = positions.length / 3
      for (const p of row) {
        positions.push(p.x, p.y, p.z)
        grain.push(Math.round(255 * p.grain), Math.round(255 * p.tone))
      }
      if (!patch) {
        const middle = row[row.length >> 1]
        patch = {
          kind,
          x: middle.x,
          z: middle.z,
          radius: 0,
          first: indices.length,
          end: 0,
          farFirst: far.length,
          farEnd: 0,
          foamFirst: foamIndices.length,
          foamEnd: 0,
        }
        patches.push(patch)
      }
      for (const p of row)
        patch.radius = Math.max(patch.radius, Math.hypot(p.x - patch.x, p.z - patch.z))
      if (j > 0) bridge(indices, base - row.length, base, row.length)
      // Both levels share all vertices at patch seams. Preserve the final
      // five metres of a rounded head even on the opposite bank.
      if (
        j > 0 &&
        (j === n ||
          patch.radius > 48 ||
          (kind === 'groyne' && to - s < 5) ||
          base - coarseRow >= (kind === 'gravel' ? 2 : 4) * row.length)
      ) {
        bridge(far, coarseRow, base, row.length)
        coarseRow = base
      }
      patch.farEnd = far.length
      const power =
        kind === 'gravel' ? 0.29 : kind === 'slope' ? 0.65 : 0.79 + 0.21 * eased(1 - (to - s) / 8)
      for (let k = 0; k < sides.length; k++) {
        const last = previous[k],
          next = edge(row, sides[k], power)
        if (last >= 0 && next >= 0) foamIndices.push(last, last + 1, next, next, last + 1, next + 1)
        previous[k] = next
      }
      patch.end = indices.length
      patch.foamEnd = foamIndices.length
      if (patch.radius > 48) patch = undefined
    }
  }

  for (const [id, ...coordinates] of axes) {
    const path = exposedAxis(coordinates, ground)
    strip('groyne', 0, path.length, 1.94, groyne(path, ground, id), [-1, 1])
  }
  // Only the Bockum reach needs a projection per cross-section.
  const east = new Path(options.eastBank, false)
  const route = new Path(options.route)
  const start = route.project(east.position(6040)).distance - 60
  const end = route.project(east.position(7740)).distance + 60
  const approach = options.route.filter(
    (_, i) => route.distances[i] >= start && route.distances[i] <= end,
  )
  const lane = approach.length >= 2 ? new Path(approach, false) : route
  for (const [bank, sign, slopes, bars] of [
    [east, 1, eastSlopes, eastBars],
    [new Path(options.westBank, false), -1, westSlopes, westBars],
  ] as const) {
    for (const [from, to] of slopes)
      strip('slope', from, to, 2.4, armour(bank, sign, from, to, ground, lane), [sign])
    for (const profile of bars)
      strip('gravel', profile[0], profile[profile.length - 2], 5.4, bar(bank, sign, profile, ground), [
        sign,
      ])
  }
  // Two stone strips crossing the bank above the Schwarzbach, traced
  // from the NRW orthophoto. Their edges key into the surrounding rock.
  for (const [x, z, u, v, width] of [
    [-2499.4, -10404.6, -2509.1, -10375.4, 4.35],
    [-2509.5, -10414.9, -2525.4, -10403.5, 1.35],
  ]) {
    const line = new Path(
      [
        { x, y: 0, z },
        { x: u, y: 0, z: v },
      ],
      false,
    )
    const n = Math.ceil(line.length / 2.45)
    const step = line.length / n
    strip(
      'slab',
      0,
      line.length,
      step / 4,
      (s) => {
        // Bracket each joint with a narrow bevel. Keep the centre of each
        // plate on the local slope even where the bank rolls away quickly.
        const k = Math.round((s * 4) / step) % 4
        const inset = step * 0.25 - 0.055
        const p = line.at(s + (k === 1 ? -inset : k === 3 ? inset : 0))
        const end = eased(Math.min(p.distance, line.length - p.distance))
        return [-0.53, -0.49, 0, 0.49, 0.53].map((t) => {
          const q = offset(p, t * width)
          const floor = ground(q.x, q.z)
          const height = Math.abs(t) > 0.5 ? -0.17 : k === 0 ? 0.288 : 0.302
          return at(p, t * width, mix(floor - 0.22, floor + height, end), 0, k === 0 ? 0.45 : 0.64)
        })
      },
      [],
    )
  }
  return { positions, grain, indices, far, foam, wash, foamIndices, patches }
}
