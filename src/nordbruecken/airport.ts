import { wash } from '../bridges/dusk'
import type { Section } from '../world/path'
import { panels } from './deck'
import { pos } from './geometry'
import type { Crossing, Parts } from './model'
import { abutments, clearBent, pier } from './supports'

const graphite = 0x42494b
const silver = 0xd4d3ce
const depth = 3.94

function tower(bridge: Crossing, parts: Parts, s: number) {
  const f = bridge.axis.at(s)
  const g = parts.at(s),
    fittings = parts.at(s, 'street')
  const halfSpan = (bridge.towers[1] - bridge.towers[0]) / 2
  // The two arms diverge along the median, not across the traffic lanes.
  for (const sign of [-1, 1]) {
    const corner = (y: number, inside: number, outside: number) => {
      const [a, b] = sign > 0 ? [inside, outside] : [-outside, -inside]
      return [pos(f, -1.23, y, a), pos(f, 1.23, y, a), pos(f, 1.23, y, b), pos(f, -1.23, y, b)]
    }
    const tip = corner(34.5, 15.1, 19.5)
    g.light.use(wash(f.y, 34.5, true), () =>
      g.sweep(corner(-0.54, -1.54, 3.8), tip, [graphite, silver, graphite, silver]),
    )
    const head = sign * 17.3
    const platform = { ...f, x: f.x + head * f.dx, z: f.z + head * f.dz }
    fittings.block(platform, 0, 34.53, 4.52, 2.54, 0.12, graphite)
    for (const d of [-1.17, 1.17]) {
      fittings.bar(pos(f, d, 35.42, head - 2.1), pos(f, d, 35.42, head + 2.1), 0.052, 0.049, graphite)
      for (const ds of [-2.1, 0, 2.1])
        fittings.bar(pos(f, d, 34.55, head + ds), pos(f, d, 35.42, head + ds), 0.05, 0.05, graphite)
    }
    for (const ds of [-2.1, 2.1])
      fittings.bar(pos(f, -1.17, 35.42, head + ds), pos(f, 1.17, 35.42, head + ds), 0.05, 0.05, graphite)
    fittings.tube(pos(f, 0, 34.5, head), pos(f, 0, 35.05, head), 0.12, graphite)
    parts.fixtures.points.push({ p: pos(f, 0, 35.19, head), kind: 'tip' })
    fittings.light.use('signal', () =>
      fittings.tube(pos(f, 0, 35.05, head), pos(f, 0, 35.33, head), 0.15, 0xde4436),
    )

    for (let i = 0; i < 5; i++) {
      const anchor = bridge.axis.at(s + sign * halfSpan * (0.35 + 0.119 * i))
      const y = 22.6 + i * 2.39
      const x = sign * (3.8 + (15.7 * (y + 0.54)) / 35.04 - 0.09)
      fittings.block(anchor, 0, 1.1, 2.9, 1.58, 1.14, 0x64686a)
      for (const d of [-0.45, 0.45]) {
        for (const h of [-0.3, 0.3]) {
          const a = pos(f, d, y + h, x),
            b = pos(anchor, d, 1.29 + h, -sign * h * 0.65)
          g.tube(a, b, 0.096, 0xd94737, 6, 0.096, false)
          fittings.tube(b, b.clone().lerp(a, 0.052), 0.176, graphite, 8, 0.117)
          fittings.tube(a, a.clone().lerp(b, 0.012), 0.157, graphite)
        }
      }
      for (const t of [0.33, 0.68]) {
        const clampAt = (d: number) => pos(f, d, y, x).lerp(pos(anchor, d, 1.29), t)
        fittings.bar(clampAt(-0.53), clampAt(0.53), 0.08, 0.7, 0x8d5550)
      }
    }
  }
  g.block(f, 0, 30, 30, 2.44, 4, silver)
  g.block(f, 0, 28, 26.5, 2.43, 0.13, graphite)
  pier(g, bridge, f, depth, 6.6, 10.9, [-7.1, 0, 7.1], false, fittings)
}

function columns(bridge: Crossing, parts: Parts, s: number) {
  const f = clearBent(bridge, s, 1.9, 8.6)
  if (!f) return
  const g = parts.at(s)
  for (const d of [-6.6, 6.6]) {
    const p = pos(f, d)
    const base = Math.min(-depth - 1.6, bridge.ground(p.x, p.z) - p.y - 1)
    g.tube(pos(f, d, base), pos(f, d, -depth - 0.54), 1.75, 0xbcb9ac, 16)
    g.tube(pos(f, d, -depth - 0.89), pos(f, d, -depth - 0.5), 1.76, 0xb0ada3, 16, 1.88)
    g.block(f, d, -depth - 0.22, 1.94, 1.88, 0.5, graphite)
    g.block(f, d, -depth - 0.03, 2.5, 2.5, 0.15, 0xa9a89f)
    g.tube(pos(f, d, base), pos(f, d, base + 1.5), 1.84, 0x96948a, 16)
  }
}

function crossBeam(f: Section, parts: Parts, width: number) {
  const detail = parts.at(f.distance, 'detail')
  for (const sign of [-1, 1]) {
    const d = sign * 8.15
    const a = pos(f, d, -3.69),
      b = pos(f, sign * (width - 3.1), -1)
    detail.bar(a, b, 0.24, 0.31, 0x848786)
    detail.bar(pos(f, d, -3.85), pos(f, sign * (width - 3.1), -1.16), 0.36, 0.055, 0xbfc2bd)
    detail.bar(pos(f, d, -0.93), pos(f, sign * (width - 0.32), -0.56), 0.22, 0.42, 0x777c7d)
    detail.block(f, d, -3.64, 0.52, 0.52, 0.38, 0x6a6d6c)
    detail.block(f, sign * (width - 3.1), -1.01, 0.57, 0.6, 0.34, 0x67696a)
    detail.block(f, sign * 7.9, -4.06, 0.12, 0.43, 0.28, 0x565b60)
  }
}

export function airport(bridge: Crossing, parts: Parts) {
  const {
    axis,
    towers: [west, east],
    width,
  } = bridge
  tower(bridge, parts, west)
  tower(bridge, parts, east)
  for (const [from, to] of [
    [0, west],
    [west, east],
    [east, axis.length],
  ]) {
    const steel = from === west
    if (!steel) {
      const count = Math.round((to - from) / 63)
      for (let i = 1; i < count; i++) columns(bridge, parts, from + ((to - from) * i) / count)
    }
    panels(axis, from, to, Math.ceil((to - from) / 12), (a, b) => {
      const g = parts.at(a.distance)
      g.profile(
        a,
        b,
        [
          [-8.26, -0.77],
          [8.26, -0.77],
          [8.13, -depth],
          [-8.13, -depth],
        ],
        [0x656765, 0x828480, steel ? 0x8d969b : 0xafada4, 0x80817c],
      )
      for (const side of [-1, 1]) {
        g.box(a, b, side * (width - 0.12), -0.68, 0.31, 0.57, 0xd9d8d1)
        g.box(a, b, side * (width - 3.1), -1, 0.54, 0.67, 0x898c8b)
        const detail = parts.at(a.distance, 'detail')
        detail.box(a, b, side * 8.04, -3.95, 0.36, 0.15, 0xb6b8b2)
        detail.tube(
          pos(a, side * 7.87, -4.09),
          pos(b, side * 7.87, -4.09),
          0.094,
          0x9ca5a5,
          8,
          0.094,
          false,
        )
        for (let i = 0; i < 4; i++)
          detail.box(a, b, side * (9.04 + 1.62 * i), -0.86, 0.14, 0.27, 0x5c6366)
        detail.block(a, side * 4, -depth - 0.012, 0.046, 7.9, 0.033, 0x686967)
      }
    })
    panels(axis, from, to, Math.ceil((to - from) / 3.3), (a) => crossBeam(a, parts, width))
  }
  abutments(bridge, parts.at(0), parts.at(axis.length), depth)
}
