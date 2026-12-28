import { buoy } from '../riverlife/fittings'
import type { Builder, Vec } from '../riverlife/geometry'
import type { XYZ } from '../world/path'

const steel = 0x6d787a,
  frame = 0x4c575a,
  bright = 0xa9b1b1,
  grating = 0x818988,
  tar = 0x25292b,
  white = 0xf1efe6,
  hull = 0x3a4448,
  safety = 0xd9a93b

/** Stations along the lap, metres beyond the quay edge, heights above the
 * modelled river level. Read from the orthophoto of 2025 and DOM1 of 2022. */
export const berth = {
  platform: { from: 354.9, to: 357.9, out: 4 },
  gangway: { head: 354.9, foot: 334.6, near: 3.05, far: 4.15, width: 1.5 },
  portal: 351.7,
  pontoon: { from: 325.5, to: 337, near: 3.3, far: 6.9, deck: 1.72 },
  dolphins: [324.4, 338.2],
  dolphinTop: 6.3,
} as const

export type River = (station: number, out: number, y: number) => XYZ

/** One landing stage: quay platform, truss gangway, pontoon and two dolphins. */
export function landungsbruecke(b: Builder, river: River, quay: number, local: (p: XYZ) => Vec) {
  const at = (s: number, out: number, y: number) => local(river(s, out, y))
  const bar = (p: Vec, q: Vec, r: number, paint: number, sides = 4) => b.beam(p, q, r, paint, sides)
  const slab = (
    s: [number, number],
    o: [number, number],
    y: [number, number],
    paint: number,
    top = paint,
  ) => {
    const p = (i: number, j: number, k: number) => at(s[i], o[j], y[k])
    b.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), top)
    b.quad(p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0), paint, 0.5)
    for (const j of [0, 1]) b.quad(p(0, j, 0), p(1, j, 0), p(1, j, 1), p(0, j, 1), paint, 0.7, 1)
    for (const i of [0, 1]) b.quad(p(i, 0, 0), p(i, 1, 0), p(i, 1, 1), p(i, 0, 1), paint, 0.7, 1)
  }
  const fine = b.detail === 2

  // Steel platform level with the quay, on girders and raking struts.
  const { platform, gangway, pontoon } = berth
  slab([platform.from, platform.to], [0.02, platform.out], [quay - 0.12, quay - 0.03], frame, grating)
  for (const s of [platform.from + 0.1, platform.to - 0.1]) {
    slab([s - 0.07, s + 0.07], [0.02, platform.out], [quay - 0.7, quay - 0.12], steel)
    bar(at(s, platform.out - 0.5, quay - 0.66), at(s, 0.1, quay - 2.7), 0.1, steel)
  }
  slab(
    [platform.from, platform.to],
    [platform.out - 0.14, platform.out],
    [quay - 0.7, quay - 0.12],
    steel,
  )

  /** Tubular fence with close horizontal rods, as on the Rheinwerft. */
  const fence = (line: [number, number, number][], height: number, rods: number) => {
    for (let i = 1; i < line.length; i++) {
      const [s, o, y] = line[i - 1],
        [t, p, z] = line[i]
      bar(at(s, o, y + height), at(t, p, z + height), 0.034, bright, fine ? 6 : 4)
      const n = Math.max(1, Math.round(Math.hypot(t - s, p - o) / 1.5))
      for (let k = 0; k <= n; k++) {
        const f = k / n
        const foot = (h: number) => at(s + (t - s) * f, o + (p - o) * f, y + (z - y) * f + h)
        bar(foot(0), foot(height), 0.03, frame)
      }
      for (let k = 1; k <= (fine ? rods : 2); k++) {
        const h = (height * k) / ((fine ? rods : 2) + 1)
        bar(at(s, o, y + h), at(t, p, z + h), fine ? 0.012 : 0.02, bright)
      }
    }
  }
  const walk = (t: number) => ({
    s: gangway.head + (gangway.foot - gangway.head) * t,
    o: gangway.near + (gangway.far - gangway.near) * t,
    y: quay - 0.03 + (pontoon.deck + 0.06 - quay + 0.03) * t,
  })
  const inner = gangway.near - gangway.width / 2,
    outer = gangway.near + gangway.width / 2
  const y = quay - 0.03
  fence(
    [
      [platform.from, 0.12, y],
      [platform.from, inner - 0.05, y],
    ],
    1.14,
    7,
  )
  fence(
    [
      [platform.from, outer + 0.05, y],
      [platform.from, platform.out - 0.06, y],
      [platform.to, platform.out - 0.06, y],
      [platform.to, 0.12, y],
    ],
    1.14,
    7,
  )
  // Closed gate between the two quay rail returns.
  const middle = (platform.from + platform.to) / 2
  for (const s of [platform.from + 0.05, middle, platform.to - 0.05])
    bar(at(s, 0.08, y), at(s, 0.08, quay + 1.42), s === middle ? 0.03 : 0.055, frame)
  for (const h of [0.16, 1.32])
    bar(at(platform.from + 0.05, 0.08, quay + h), at(platform.to - 0.05, 0.08, quay + h), 0.03, frame)
  if (fine)
    for (let i = 1; i < 20; i++) {
      const s = platform.from + 0.05 + (i * (platform.to - platform.from - 0.1)) / 20
      bar(at(s, 0.08, quay + 0.16), at(s, 0.08, quay + 1.32), 0.011, frame)
    }

  // Portal over the gangway with a blank board. The real one names the operator.
  const { portal } = berth
  const head = walk((portal - gangway.head) / (gangway.foot - gangway.head))
  for (const side of [-1, 1])
    bar(
      at(portal, head.o + side * 1.3, head.y - 0.5),
      at(portal, head.o + side * 1.3, quay + 1.62),
      0.06,
      bright,
    )
  slab([portal - 0.05, portal + 0.05], [head.o - 1.45, head.o + 1.45], [quay + 1.02, quay + 1.6], white)
  if (fine)
    for (const s of [-0.056, 0.056])
      for (const h of [1.08, 1.54])
        bar(
          at(portal + s, head.o - 1.4, quay + h),
          at(portal + s, head.o + 1.4, quay + h),
          0.012,
          0x2f4e63,
        )
  bar(at(portal, head.o - 1.3, head.y - 0.5), at(portal, head.o + 1.3, head.y - 0.5), 0.07, frame)

  // Warren trusses down to the pontoon. The river is far below the quay.
  const panels = fine ? 14 : 7
  const point = (t: number, side: number, h: number) => {
    const p = walk(t)
    return at(p.s, p.o + (side * gangway.width) / 2, p.y + h)
  }
  b.quad(point(0, -1, 0), point(1, -1, 0), point(1, 1, 0), point(0, 1, 0), grating)
  for (const side of [-1, 1]) {
    bar(point(0, side, -0.1), point(1, side, -0.1), 0.085, steel)
    bar(point(0, side, 1.12), point(1, side, 1.12), 0.045, bright, fine ? 6 : 4)
    if (fine) bar(point(0, side, 0.55), point(1, side, 0.55), 0.016, bright)
    for (let i = 0; i < panels; i++) {
      const t = i / panels,
        u = (i + 1) / panels
      bar(point(t, side, i % 2 ? 1.12 : 0), point(u, side, i % 2 ? 0 : 1.12), 0.03, steel)
      if (fine) bar(point(t, side, 0), point(t, side, 1.12), 0.026, steel)
    }
  }
  if (fine)
    for (let i = 1; i < 42; i++) bar(point(i / 42, -1, 0.02), point(i / 42, 1, 0.02), 0.014, frame)

  // Low pontoon between the dolphins, with a fence on the river side only.
  slab([pontoon.from, pontoon.to], [pontoon.near, pontoon.far], [-0.35, 1.5], hull)
  slab(
    [pontoon.from - 0.04, pontoon.to + 0.04],
    [pontoon.near - 0.06, pontoon.far + 0.06],
    [1.5, pontoon.deck],
    bright,
    0xa3a6a0,
  )
  fence(
    [
      [pontoon.from + 0.2, pontoon.near + 0.1, pontoon.deck],
      [pontoon.from + 0.2, pontoon.far - 0.1, pontoon.deck],
      [327.8, pontoon.far - 0.1, pontoon.deck],
    ],
    1.05,
    2,
  )
  if (b.detail) {
    for (const s of [327, 330, 333, 336])
      slab([s - 0.16, s + 0.16], [pontoon.far, pontoon.far + 0.22], [0.25, 1.62], tar)
    for (const s of [328.6, 334.4]) {
      bar(
        at(s, pontoon.far - 0.45, pontoon.deck),
        at(s, pontoon.far - 0.45, pontoon.deck + 0.36),
        0.12,
        tar,
        8,
      )
      slab(
        [s - 0.28, s + 0.28],
        [pontoon.far - 0.53, pontoon.far - 0.37],
        [pontoon.deck + 0.36, pontoon.deck + 0.44],
        tar,
      )
    }
    slab(
      [326.4, 327.6],
      [pontoon.near + 0.3, pontoon.near + 0.8],
      [pontoon.deck, pontoon.deck + 0.7],
      white,
    )
  }

  // Tarred steel dolphins with white caps. Their guides ride on the pontoon.
  for (const s of berth.dolphins) {
    const o = (pontoon.near + pontoon.far) / 2
    const sides = b.detail === 2 ? 16 : 10
    bar(at(s, o, -0.7), at(s, o, berth.dolphinTop - 1), 0.42, tar, sides)
    bar(at(s, o, berth.dolphinTop - 1), at(s, o, berth.dolphinTop), 0.425, white, sides)
    bar(at(s, o, berth.dolphinTop), at(s, o, berth.dolphinTop + 0.05), 0.46, bright, sides)
    slab([s - 0.62, s + 0.62], [o - 0.62, o - 0.48], [1.3, 1.62], safety)
    slab([s - 0.62, s + 0.62], [o + 0.48, o + 0.62], [1.3, 1.62], safety)
  }
  // Lifebuoy on the platform fence, facing the promenade.
  const p = at(platform.to - 0.4, platform.out - 0.16, quay + 0.62)
  buoy(b, p[0], p[1], p[2])
}
