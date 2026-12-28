import { wash } from '../bridges/dusk'
import type { Section } from '../world/path'
import { panels } from './deck'
import { Batch, pos } from './geometry'
import type { Crossing, Parts } from './model'
import { abutments, clearBent, pier } from './supports'

const sage = 0x8c9f9e
const lip = 0xa7b4af
const web = 0x647b7d
const shade = 0x455b60
const depth = 7.25

function portal(g: Batch, f: Section, offset: number) {
  // 40 m from bearing to cap. Seven chamfered apertures in the top crossbeam.
  for (const sign of [-1, 1]) {
    const d = sign * offset
    g.block(f, d, 12.88, 1.42, 1.25, 40.26, sage, true)
    for (const edge of [-1, 1]) {
      g.block(f, d + edge * 0.615, 12.85, 1.57, 0.087, 40.18, lip)
      g.block(f, d + edge * 0.604, 13.07, 0.95, 0.059, 39.6, web)
    }
    g.block(f, d, 32.96, 1.56, 1.32, 0.22, web)
    for (const y of [0.55, 7.8, 16.3, 25.3, 31.4]) g.block(f, d, y, 1.54, 1.31, 0.57, sage, true)
    g.block(f, d, -6.61, 1.85, 1.63, 0.88, shade)
  }
  for (const y of [26.05, 30.54]) {
    g.block(f, 0, y, 1.06, 2 * offset, 0.64, sage, true)
    g.block(f, 0, y - 0.32, 1.23, 2 * offset, 0.09, shade)
    g.block(f, 0, y + 0.32, 1.23, 2 * offset, 0.09, lip)
  }
  for (let i = 0; i < 8; i++) {
    const d = (offset - 0.5) * ((2 * i) / 7 - 1)
    g.block(f, d, 28.28, 0.94, 0.33, 4.14, web)
    for (const facing of [-1, 1]) {
      for (const h of [-1, 1]) {
        const end = 28.29 + h * 1.94
        g.bar(pos(f, d, end - h * 0.44), pos(f, d + facing * 0.43, end), 0.91, 0.145, sage, true)
      }
    }
  }
}

function hanger(parts: Parts, f: Section, d: number, height: number, lamp: boolean) {
  const g = parts.at(f.distance)
  g.block(f, d, height * 0.5, 0.34, 0.43, height, web, true)
  for (const sign of [-1, 1]) {
    g.block(f, d + sign * 0.2, height * 0.5, 0.46, 0.066, height, sage, true)
  }
  g.block(f, d, 0.82, 0.59, 0.56, 1.45, sage, true)
  g.block(f, d, height - 0.67, 0.54, 0.51, 0.96, sage, true)
  if (lamp) {
    const toward = d - Math.sign(d) * 1.21
    g.tube(pos(f, d, 6.52), pos(f, toward, 6.52), 0.054, shade)
    g.tube(pos(f, d, 6.05), pos(f, toward, 6.52), 0.036, web)
    g.tube(pos(f, toward, 6.52), pos(f, toward, 6.29), 0.05, shade)
    g.tube(pos(f, toward, 6.16), pos(f, toward, 6.34), 0.235, web, 10, 0.087)
    parts.fixtures.lamp(pos(f, toward, 6.125))
    g.light.use('head', () =>
      g.tube(pos(f, toward, 6.09), pos(f, toward, 6.16), 0.14, 0xffe6b7, 10, 0.21),
    )
  }
}

function girths(bridge: Crossing, parts: Parts, s: number, panel: number) {
  const { axis, truss } = bridge
  const g = parts.at(s)
  const f = axis.at(s)
  const local = parts.at(s, 'street')
  g.light.use(wash(f.y, 33, true), () => portal(g, f, truss))
  pier(g, bridge, f, depth, 7.24, truss + 3.45, [-truss, truss], true, parts.at(s, 'street'))
  for (const side of [-1, 1]) {
    const d = side * truss
    for (const sign of [-1, 1]) {
      let last = pos(f, d, 32.02)
      for (let i = 1; i <= 8; i++) {
        const next = axis.at(s + sign * i * panel)
        const height = 0.55 + 31.47 * (1 - i / 8) ** 1.58
        const current = pos(next, d, height)
        // These are polygonal riveted plate girders, with a break at mid-river.
        g.bar(last, current, 0.77, 1.015, sage, true)
        local.bar(
          last.clone().setY(last.y + 0.49),
          current.clone().setY(current.y + 0.49),
          0.91,
          0.097,
          lip,
        )
        local.bar(
          last.clone().setY(last.y - 0.49),
          current.clone().setY(current.y - 0.49),
          0.91,
          0.092,
          shade,
        )
        local.block(next, d, height, 0.66, 0.85, 1.1, sage, true)
        if (i < 8) hanger(parts, next, d, height, i % 2 === 0 && height > 7)
        last = current
      }
    }
  }
}

function lattice(bridge: Crossing, parts: Parts, a: Section, b: Section, i: number, main: boolean) {
  const { truss, width } = bridge
  const s = a.distance
  const g = parts.at(s),
    street = parts.at(s, 'street'),
    close = parts.at(s, 'detail')
  const bottom = main ? -depth + 0.25 : -4.65
  const top = main ? 0.31 : -0.86
  for (const sign of [-1, 1]) {
    const d = sign * truss
    g.box(a, b, d, bottom, 0.75, 0.49, web)
    g.box(a, b, d, top, 0.76, 0.8, sage, false, true)
    g.block(a, d, (bottom + top) / 2, 0.33, 0.41, top - bottom, web)
    g.bar(pos(a, d, i % 2 ? top : bottom), pos(b, d, i % 2 ? bottom : top), 0.36, 0.37, web)
    street.block(a, d, bottom + 0.17, 0.86, 0.66, 0.8, shade)
    if (main) {
      street.box(a, b, d, top + 0.42, 0.99, 0.093, lip, false, true)
      street.box(a, b, d, top - 0.31, 1, 0.095, shade)
      for (const edge of [-1, 1]) {
        close.box(a, b, d + edge * 0.435, top + 0.55, 0.097, 0.225, sage, false, true)
        close.box(a, b, d + edge * 0.435, top + 0.68, 0.126, 0.041, lip)
      }
      close.block(a, d, top + 0.464, 0.51, 0.98, 0.061, web, true)
      close.block(a, d, top + 0.14, 0.45, 0.84, 0.64, sage, true)
    }
    close.bar(pos(a, d, -2.36), pos(a, sign * (width - 0.34), -0.54), 0.22, 0.33, web)
    close.bar(pos(a, d, -0.91), pos(a, sign * (width - 0.13), -0.61), 0.26, 0.39, shade)
    close.box(a, b, d, bottom - 0.25, 0.92, 0.07, shade)
    close.box(a, b, d * 0.59, -1.1, 0.19, 0.56, shade)
    close.bar(pos(a, d, bottom), pos(b, -d, bottom), 0.14, 0.18, shade)
  }
  close.block(a, 0, -1.18, 0.34, 2 * truss, 0.83, web)
  close.block(a, 0, bottom, 0.29, 2 * truss, 0.37, shade)
}

export function uerdingen(bridge: Crossing, parts: Parts) {
  const {
    axis,
    towers: [west, east],
    truss,
  } = bridge
  const panel = (east - west) / 20
  const start = west - panel * 10,
    end = east + panel * 10
  for (const s of [west, east]) girths(bridge, parts, s, panel)
  panels(axis, start, end, 80, (a, b, i) => lattice(bridge, parts, a, b, i, true))
  panels(axis, end, axis.length, 42, (a, b, i) => lattice(bridge, parts, a, b, i, false))
  panels(axis, 0, start, 12, (a, b) => {
    const g = parts.at(a.distance)
    for (const sign of [-1, 1]) {
      g.box(a, b, sign * truss, -2.11, 0.41, 3.05, web)
      g.box(a, b, sign * truss, -3.69, 0.96, 0.19, shade)
      g.block(a, sign * truss, -2.11, 0.17, 0.81, 3.05, sage)
    }
    g.block(a, 0, -1.28, 0.34, 2 * bridge.width, 0.73, web)
  })
  for (const s of [start, end]) {
    const f = clearBent(bridge, s, 2.4, truss + 3.1)
    if (f)
      pier(
        parts.at(s),
        bridge,
        f,
        depth,
        4.56,
        truss + 3.1,
        [-truss, truss],
        true,
        parts.at(s, 'street'),
      )
  }
  for (let i = 1; i < 6; i++) {
    const s = end + ((axis.length - end) * i) / 6
    const f = clearBent(bridge, s, 1.4, truss + 2.2)
    if (f)
      pier(parts.at(s), bridge, f, 4.9, 2.74, truss + 2.2, [-truss, truss], false, parts.at(s, 'street'))
  }
  for (let i = 1; i < 3; i++) {
    const s = (start * i) / 3
    const f = clearBent(bridge, s, 1.6, truss + 1.5)
    if (!f) continue
    for (const d of [-truss, truss]) {
      const p = pos(f, d)
      const bottom = Math.min(-4.2, bridge.ground(p.x, p.z) - f.y - 1)
      parts.at(s).tube(pos(f, d, bottom), pos(f, d, -3.65), 0.74, web, 10, 0.62)
    }
  }
  abutments(bridge, parts.at(0), parts.at(axis.length), 4.9)
}
