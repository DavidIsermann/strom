import type { Path, Section } from '../world/path'
import { Batch, pos } from './geometry'
import { type Crossing, Parts, project } from './model'

const zinc = 0x9da7a6
const iron = 0x586367
const curb = 0xa8a69e
const white = 0xe6e1d1
export const asphaltHeight = -0.2

function handrail(g: Batch, a: Section, b: Section, d: number, color: number) {
  g.box(a, b, d, 1.255, 0.115, 0.084, color)
  g.box(a, b, d, 1.196, 0.06, 0.035, iron)
  g.box(a, b, d, 0.21, 0.066, 0.075, color)
}

function crashBarrier(g: Batch, a: Section, b: Section, d: number, side: number) {
  // Folded two-wave guard rail facing the carriageway, tubular handrail on top.
  g.profile(
    a,
    b,
    [
      [d - 0.055, 0.75],
      [d + 0.055, 0.75],
      [d + 0.055, 0.46],
      [d - 0.055, 0.46],
    ],
    [0xb9bcb7, zinc, iron, 0x899496],
  )
  for (const y of [0.5, 0.705]) g.box(a, b, d, y, 0.16, 0.062, 0xb7b9b0)
  g.box(a, b, d + 0.066 * side, 0.61, 0.035, 0.065, 0x707c81)
  g.box(a, b, d, 0.97, 0.073, 0.065, zinc)
}

function post(
  shaft: Batch,
  g: Batch,
  f: Section,
  d: number,
  color: number,
  high: boolean,
  reflector: boolean,
) {
  const h = high ? 1.22 : 0.97
  shaft.block(f, d, h / 2 - 0.022, 0.074, 0.078, h + 0.05, color)
  g.block(f, d, 0.045, 0.18, 0.142, 0.042, iron)
  if (reflector) {
    g.block(f, d, h - 0.135, 0.08, 0.092, 0.146, 0x3c474c)
    g.block(f, d, h - 0.12, 0.088, 0.096, 0.06, 0xffdb9c)
  }
}

export type PicketRun = { a: Section; b: Section; d: number }

function rampSupport(g: Batch, f: Section, bridge: Crossing, abutment: boolean) {
  const depth = f.y - bridge.ground(f.x, f.z)
  if (depth < 0.6 || !bridge.clear(f, 1, 2.1)) return
  const bottom = Math.max(depth + 1, 1.5)
  if (abutment) {
    g.block(f, 0, -bottom / 2 - 0.25, 1.4, 4.1, bottom - 0.5, 0xa49f94)
    return
  }
  g.tube(pos(f, 0, -bottom), pos(f, 0, -0.96), 0.59, 0xada99d, 12)
  g.block(f, 0, -0.88, 1.25, 3.8, 0.57, 0x8c8a83)
  for (const d of [-1.25, 1.25]) g.block(f, d, -0.596, 0.79, 0.64, 0.14, iron)
}

function cycleway(bridge: Crossing, parts: Parts, pickets: PicketRun[]) {
  const { ride, axis, side, direction, kind } = bridge
  if (!ride) return
  const outer = side * direction
  const paint = kind === 'airport' ? 0x586974 : kind === 'swing' ? 0x698989 : 0x82999c
  // Keep the road and its footway in the same draw. Continue stationing past the abutments.
  const middle = axis.length / 2
  const origin = ride.project(axis.at(middle)).distance
  const station = (s: number) => middle + direction * (s - origin)
  const sections = ride.distances.map((s) => ride.at(s, 3))
  const status = (f: Section) => {
    const { separation, dy } = project(axis, f)
    return separation < bridge.width + 1.25 && Math.abs(dy) < 1.6
  }
  for (let i = 0; i < sections.length - 1; i++) {
    const a = sections[i],
      b = sections[i + 1],
      s = a.distance
    const slab = parts.at(station(s))
    slab.profile(
      a,
      b,
      [
        [-2.11, -0.09],
        [2.11, -0.09],
        [2.11, -0.39],
        [1.84, -0.59],
        [-1.84, -0.59],
        [-2.11, -0.39],
      ],
      [0x92908a, 0xd3cfc3, 0x96948b, 0x686c6b, 0x96948b, 0xd3cfc3],
      i === 0 || i === sections.length - 2,
    )
  }
  // Merge almost-straight guardrail segments, retaining every node on the curved ramps.
  for (let i = 0; i < sections.length - 1;) {
    const a = sections[i],
      onDeck = status(a)
    const street = parts.at(station(a.distance), 'street')
    if (outer && i > 0 && status(sections[i - 1]) !== onDeck) {
      street.block(a, -outer * 1.94, 0.584, 0.19, 0.218, 1.36, paint)
      street.block(a, -outer * 1.94, 1.24, 0.214, 0.23, 0.095, white)
    }
    let j = i + 1
    while (j + 1 < sections.length && j - i < 4 && status(sections[j]) === onDeck) {
      const f = sections[j + 1]
      if (
        Math.abs(f.dx - a.dx) + Math.abs(f.dz - a.dz) > 0.002 ||
        Math.abs((a.y + f.y) / 2 - ride.position((a.distance + f.distance) / 2).y) > 0.009
      )
        break
      j++
    }
    const b = sections[j]
    i = j
    for (const sign of [-1, 1]) {
      const d = sign * 1.94
      const terminal = a.distance === 0 || j === sections.length - 1
      street.box(a, b, sign * 1.884, -0.021, 0.39, 0.138, curb, terminal)
      street.box(a, b, sign * 1.71, 0.045, 0.035, 0.021, 0xdbd6c6, terminal)
      street.box(a, b, sign * 2.08, -0.165, 0.085, 0.122, paint, terminal)
      if (sign === outer || !onDeck || !side) {
        handrail(street, a, b, d, paint)
        pickets.push({ a, b, d })
      } else crashBarrier(street, a, b, d, sign)
    }
  }

  const count = Math.ceil(ride.length / 2.34)
  for (let j = 0; j <= count; j++) {
    const s = (j * ride.length) / count
    const f = ride.at(s)
    const close = parts.at(station(s), 'detail')
    // Keep an occasional upright with the handrail when the fine pickets disappear.
    const shaft = j % 3 === 0 ? parts.at(station(s), 'street') : close
    const onDeck = status(f)
    for (const sign of [-1, 1]) {
      const high = sign === outer || !onDeck || !side
      post(shaft, close, f, sign * 1.94, high ? paint : iron, high, j % 6 === 0)
      if (!high) close.block(f, sign * 1.94, 0.595, 0.27, 0.164, 0.136, iron)
      if (!j || j === count) {
        close.block(f, sign * 1.94, 0.6, 0.18, 0.17, 1.34, paint)
        close.block(f, sign * 1.94, 1.28, 0.208, 0.2, 0.073, iron)
        close.block(f, sign * 1.94, 0.075, 0.29, 0.25, 0.155, iron)
        close.block(f, sign * 1.94, 1.107, 0.197, 0.183, 0.081, white)
      }
    }
    if (j > 0 && j < count && !onDeck && j % 8 === 0) rampSupport(parts.at(station(s)), f, bridge, false)
    if (!j || j === count) rampSupport(parts.at(station(s)), f, bridge, true)
  }
}

function paintLine(g: Batch, a: Section, b: Section, d: number, width: number, color: number) {
  const y = asphaltHeight + 0.012,
    r = width / 2
  g.quad(pos(a, d - r, y), pos(a, d + r, y), pos(b, d + r, y), pos(b, d - r, y), color)
}

function shoulder(bridge: Crossing, f: Section, sign: number) {
  const { ride, side, width, road } = bridge
  if (ride && side === sign) {
    const { distance, separation } = ride.project(f)
    const bike = ride.at(distance)
    const dot = (bike.x - f.x) * f.dx + (bike.z - f.z) * f.dz
    if (Math.abs(dot) < 10 && separation < width + 2.65 && Math.abs(f.y - bike.y) < 1.6) {
      return {
        d: Math.max(road + 0.1, separation - 0.55) * sign,
        h: bike.y - f.y - 0.34,
        occupied: true,
      }
    }
  }
  return { d: width * sign, h: -0.085, occupied: false }
}

function margins(g: Batch, street: Batch, bridge: Crossing, a: Section, b: Section, sign: number) {
  const { road, width, kind } = bridge
  const near = shoulder(bridge, a, sign),
    far = shoulder(bridge, b, sign)
  const edge = (f: Section, { d, h, occupied }: typeof near) => {
    const height = occupied ? -0.38 : -0.09
    const ring = [
      pos(f, sign * (road - 0.08), height),
      pos(f, d, h),
      pos(f, d, h - 0.41),
      pos(f, sign * (road - 0.08), -1),
    ]
    return sign > 0 ? ring : [ring[1], ring[0], ring[3], ring[2]]
  }
  const terminal = a.distance === 0 || b.distance === bridge.axis.length
  g.sweep(edge(a, near), edge(b, far), [0x98958d, 0xcacbc6, 0x747877, 0x8b8880], terminal)
  if (near.occupied || far.occupied) return
  const d = sign * (width - 0.16)
  handrail(street, a, b, d, kind === 'swing' ? 0x628784 : 0x738588)
  street.box(a, b, d, 0.016, 0.27, 0.215, curb)
  street.box(a, b, d, 0.65, 0.045, 0.046, zinc)
  street.block(a, d, 0.59, 0.082, 0.08, 1.28, iron)
  const mid = bridge.axis.at((a.distance + b.distance) / 2)
  street.block(mid, d, 0.59, 0.082, 0.08, 1.28, iron)
  if (b.distance === bridge.axis.length) street.block(b, d, 0.59, 0.082, 0.08, 1.28, iron)
  const barrier = sign * (road + 0.23)
  crashBarrier(street, a, b, barrier, sign)
  street.block(a, barrier, 0.42, 0.12, 0.11, 1.15, iron)
  street.block(mid, barrier, 0.42, 0.12, 0.11, 1.15, iron)
  if (terminal) {
    const end = a.distance === 0 ? a : b
    street.block(end, barrier, 0.42, 0.23, 0.19, 1.19, iron)
    street.block(end, barrier, 0.61, 0.27, 0.25, 0.37, zinc)
    street.block(end, d, 0.59, 0.19, 0.15, 1.43, iron)
  }
}

export function deck(bridge: Crossing, parts: Parts, pickets: PicketRun[]) {
  const { axis, road, kind } = bridge
  const motorway = kind === 'airport'
  const sections = axis.sections(kind === 'swing' ? 3 : 9)
  if (kind === 'swing' && bridge.ride) {
    for (const f of sections) f.y = bridge.ride.position(bridge.ride.project(f).distance).y
  }
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i],
      s = a.distance
    const g = parts.at(s),
      street = parts.at(s, 'street')
    const pavement = () =>
      g.box(
        a,
        b,
        0,
        asphaltHeight - 0.31,
        2 * road,
        0.62,
        0x55575a,
        i === 1 || i === sections.length - 1,
      )
    if (motorway) pavement()
    else g.light.use(parts.fixtures.road, pavement, true)
    if (motorway) {
      g.profile(
        a,
        b,
        [
          [-0.56, 0.95],
          [0.56, 0.95],
          [0.97, -0.21],
          [-0.97, -0.21],
        ],
        [0xcec9bc, 0xa6a49b, iron, 0xb5b0a5],
        i === 1 || i === sections.length - 1,
      )
      street.box(a, b, 0, 0.98, 1.16, 0.065, 0xdbd7ce)
    }
    for (const sign of [-1, 1]) {
      margins(g, street, bridge, a, b, sign)
      paintLine(street, a, b, sign * (road - (motorway ? 2.45 : 0.24)), motorway ? 0.24 : 0.12, white)
      if (motorway) paintLine(street, a, b, sign * 1.63, 0.18, white)
    }
  }
  if (kind !== 'swing') {
    const interval = motorway ? 18 : 12
    for (let s = 1; s < axis.length; s += interval) {
      const g = parts.at(s, 'street'),
        a = axis.at(s),
        b = axis.at(s + interval * 0.34)
      if (motorway) {
        for (const sign of [-1, 1])
          for (let i = 1; i <= 2; i++)
            paintLine(g, a, b, sign * (1.63 + (i * (road - 4.08)) / 3), 0.16, white)
      } else paintLine(g, a, b, 0, 0.135, white)
    }
  }
  cycleway(bridge, parts, pickets)
}

/** Equal panels falling exactly on the bearings. */
export function panels(
  path: Path,
  from: number,
  to: number,
  n: number,
  each: (a: Section, b: Section, i: number) => void,
) {
  for (let i = 0; i < n; i++)
    each(path.at(from + ((to - from) * i) / n), path.at(from + ((to - from) * (i + 1)) / n), i)
}
