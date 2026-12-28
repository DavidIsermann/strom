import { Vector3 } from 'three'
import { wash } from '../bridges/dusk'
import { panels } from './deck'
import { Batch, pos } from './geometry'
import type { Crossing, Parts } from './model'
import { abutments, pier } from './supports'

const paint = 0x789592
const light = 0xa5bab2
const edge = 0x476761
const dark = 0x344c50
const bronze = 0x987757

/** Rolled, riveted web with separate flange shadows. */
function rib(g: Batch, a: Vector3, b: Vector3, w: number, h: number) {
  g.bar(a, b, w, h, paint, true)
  for (const sign of [-1, 1]) {
    const dy = sign * h * 0.47
    g.bar(a.clone().setY(a.y + dy), b.clone().setY(b.y + dy), w + 0.085, 0.065, sign > 0 ? light : edge)
  }
}

function lacing(g: Batch, a: Vector3, b: Vector3) {
  const n = Math.ceil(a.distanceTo(b) / 0.48)
  const side = b
    .clone()
    .sub(a)
    .cross(new Vector3(0, 1, 0))
    .normalize()
    .multiplyScalar(0.164)
  for (const sign of [-1, 1]) {
    const delta = side.clone().multiplyScalar(sign)
    g.bar(a.clone().add(delta), b.clone().add(delta), 0.074, 0.12, edge)
  }
  let p = a.clone().add(side)
  for (let i = 1; i <= n; i++) {
    const q = a
      .clone()
      .lerp(b, i / n)
      .addScaledVector(side, i % 2 ? -1 : 1)
    g.bar(p, q, 0.064, 0.082, paint)
    p = q
  }
}

function portal(bridge: Crossing, parts: Parts, s: number) {
  const g = parts.at(s),
    detail = parts.at(s, 'street')
  const { truss, axis } = bridge
  const f = axis.at(s)
  const crown = (d: number) => pos(f, d, 8.48 - 1.6 * (d / truss) ** 2)
  for (let i = 0; i < 18; i++)
    rib(g, crown(truss * (i / 9 - 1)), crown(truss * ((i + 1) / 9 - 1)), 0.39, 0.53)
  for (const sign of [-1, 1]) {
    const d = truss * sign
    g.light.use(wash(f.y + 7, -7), () => g.block(f, d, 3.54, 0.66, 0.56, 7.88, paint, true))
    detail.block(f, d, 7.31, 0.84, 0.73, 0.24, edge)
    detail.bar(pos(f, d, 8.45), crown(d * 0.59), 0.078, 0.09, edge)
    for (const j of [-1, 1]) detail.bar(pos(f, d, 7.16, j * 0.33), pos(f, d, 8.3), 0.084, 0.093, dark)
    detail.tube(pos(f, d, 7.45), pos(f, d, 9.3), 0.105, dark, 8, 0.082)
    for (const h of [8.14, 8.38, 9.16]) detail.tube(pos(f, d, h), pos(f, d, h + 0.11), 0.154, bronze)
    detail.tube(pos(f, d, 9.29), pos(f, d, 9.54), 0.128, bronze, 8, 0.028)
    const outer = d + sign * 0.94
    detail.bar(pos(f, d, 6.65), pos(f, outer, 6.65), 0.075, 0.076, edge)
    detail.tube(pos(f, outer, 6.29), pos(f, outer, 6.65), 0.046, edge)
    detail.tube(pos(f, outer, 6.06), pos(f, outer, 6.3), 0.162, bronze, 10, 0.065)
    parts.fixtures.lamp(pos(f, outer, 5.955))
    detail.light.use('head', () =>
      detail.tube(pos(f, outer, 5.81), pos(f, outer, 6.06), 0.067, 0xffd68c, 10, 0.149),
    )
    detail.tube(pos(f, outer, 5.77), pos(f, outer, 5.87), 0.086, dark)
  }
  g.block(f, 0, 8.06, 0.53, 0.9, 0.16, dark)
  parts.fixtures.lamp(pos(f, 0, 7.96))
  g.light.use('head', () => g.block(f, 0, 7.96, 0.43, 0.75, 0.084, 0xffe6af))
}

function leaf(bridge: Crossing, parts: Parts, sign: number, length: number) {
  const {
    axis,
    truss,
    towers: [center],
  } = bridge
  const axisAt = (t: number) => axis.at(center + sign * length * t)
  const tip = 0.086
  const g = parts.at(center)
  portal(bridge, parts, center + sign * length * tip)
  for (const side of [-1, 1]) {
    const d = side * truss
    const arch = (t: number) => pos(axisAt(t), d, 4.63 * (1 - (2 * t - 1) ** 2) - 0.08)
    const tie = (t: number) => pos(axisAt(t), d, 4.55 + 2.68 * ((0.5 - t) / (0.5 - tip)) ** 2)
    for (let i = 0; i < 24; i++) rib(g, arch(i / 24), arch((i + 1) / 24), 0.51, 0.49)
    for (let i = 0; i < 10; i++)
      rib(g, tie(tip + ((0.5 - tip) * i) / 10), tie(tip + ((0.5 - tip) * (i + 1)) / 10), 0.54, 0.56)
    g.bar(pos(axisAt(0), d, -0.48), pos(axisAt(tip), d, 7.2), 0.48, 0.5, edge, true)
    for (let i = 1; i < 8; i++) {
      const t = i / 8,
        foot = pos(axisAt(t), d, -0.24)
      const upper = t < 0.5 ? tie(t) : arch(t)
      g.bar(foot, upper, 0.31, 0.3, paint, true)
      g.block(axisAt(t), d, upper.y - axisAt(t).y - 0.24, 0.54, 0.43, 0.54, edge, true)
      if (i % 2 === 0) {
        for (const slope of [-1, 1]) {
          lacing(parts.at(center, 'street'), arch(t), pos(axisAt(t + slope / 8), d, -0.2))
        }
      }
    }
  }
}

function footways(bridge: Crossing, parts: Parts, start: number, end: number) {
  const { width, truss, axis } = bridge
  const n = Math.ceil((end - start) / 2.35)
  panels(axis, start, end, n, (a, b) => {
    const g = parts.at(a.distance, 'street'),
      detail = parts.at(a.distance, 'detail')
    g.block(a, 0, -1.34, 0.32, 2 * width, 0.54, edge)
    for (const sign of [-1, 1]) {
      const d = (width - 0.075) * sign
      g.box(a, b, sign * (truss + 0.92), -0.53, 1.48, 0.23, 0x89715c)
      g.box(a, b, d, -0.73, 0.11, 0.62, paint)
      g.box(a, b, d, 0.754, 0.082, 0.084, paint)
      g.box(a, b, d, -0.25, 0.079, 0.086, edge)
      g.block(a, d, 0.22, 0.115, 0.107, 1.13, edge)
      const point = (t: number, y: number) => pos(a, d, y).lerp(pos(b, d, y), t)
      for (let j = 1; j <= 12; j++) {
        const t = j / 12
        const step = 0.015 / (b.distance - a.distance)
        const left = point(t - step, -0.26),
          right = point(t + step, -0.26)
        detail.quad(left, right, point(t + step, 0.71), point(t - step, 0.71), paint)
        detail.quad(right, left, point(t - step, 0.71), point(t + step, 0.71), paint)
        const f = axis.at(a.distance + (b.distance - a.distance) * t)
        const seam = (w: number, l: number) => pos(f, sign * (truss + 0.94) + w, -0.41, l)
        detail.quad(seam(-0.7, -0.009), seam(0.7, -0.009), seam(0.7, 0.009), seam(-0.7, 0.009), 0x5a4f41)
        if (j % 2 === 0) {
          for (const y of [0.23, 0.47]) {
            const curve = (u: number) => point(u, y + 0.19 * Math.sin(Math.PI * u))
            const from = curve(t - 1 / 6),
              to = curve(t)
            const a1 = from.clone().setY(from.y + 0.047),
              b1 = to.clone().setY(to.y + 0.047)
            detail.quad(from, to, b1, a1, light)
            detail.quad(to, from, a1, b1, light)
          }
        }
      }
    }
  })
}

export function swing(bridge: Crossing, parts: Parts) {
  const {
    axis,
    towers: [mid],
    width,
    truss,
  } = bridge
  const half = Math.min(35, mid, axis.length - mid)
  const g = parts.at(mid),
    f = axis.at(mid)
  for (const sign of [-1, 1]) {
    leaf(bridge, parts, sign, half)
    const end = axis.at(mid + sign * half)
    pier(g, bridge, end, 1.7, 3.8, width, [-truss, truss], true, parts.at(mid, 'street'))
    for (const d of [width + 0.43, -width - 0.43]) {
      g.block(end, d, 0.16, 1.18, 1.1, 2.38, 0x827565)
      g.block(end, d, 1.39, 1.32, 1.23, 0.19, 0xa59884)
      g.block(end, d, 1.57, 0.96, 0.93, 0.21, 0x958974)
    }
  }
  // König, slew ring and dark band of teeth on the central pier. In riding position.
  g.tube(pos(f, 0, -f.y - 1), pos(f, 0, -2.62), 5.24, 0x72695e, 28, 5.06)
  for (const [h, r, color] of [
    [-2.67, 5.28, 0x998e7c],
    [-2.35, 4.1, dark],
    [-2.09, 4.74, edge],
    [-1.78, 4.3, dark],
  ]) {
    g.tube(pos(f, 0, h - 0.19), pos(f, 0, h + 0.19), r, color, 28)
  }
  for (let i = 0; i < 56; i++) {
    const t = (i * Math.PI) / 28
    parts
      .at(mid, 'detail')
      .tube(
        pos(f, 4.76 * Math.sin(t), -2.22, 4.76 * Math.cos(t)),
        pos(f, 4.76 * Math.sin(t), -1.96, 4.76 * Math.cos(t)),
        0.12,
        bronze,
        6,
      )
  }
  panels(axis, 0, axis.length, 20, (a, b) => {
    g.box(a, b, 0, -1.06, 2 * width, 0.5, edge)
    for (const d of [-truss, truss]) g.box(a, b, d, -0.99, 0.65, 1.32, paint, false, true)
  })
  footways(bridge, parts, mid - half, mid + half)
  abutments(bridge, g, g, 1.68)
}
