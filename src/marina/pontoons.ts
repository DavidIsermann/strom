import type { Builder, Vec } from '../riverlife/geometry'
import { glass, rubber, sides, spar, steel, teak, white } from './geometry'
import type { Moorings } from './layout'

const red = 0xe04b21,
  iron = 0x30363c
function pile(b: Builder, fine: Builder, u: number, v: number, h: number) {
  // Dark steel guide piles with a hoop at deck level, colour ring and cap.
  b.beam([u, -2.35, v], [u, h, v], 0.35, iron, 8)
  b.beam([u, h - 0.31, v], [u, h - 0.12, v], 0.36, steel, 8)
  spar(b, [u, h, v], [u, h + 0.24, v], 0.355, iron, 0.01, 8)
  fine.beam([u, 0.41, v], [u, 0.68, v], 0.48, rubber, 8)
  for (const height of [2.4, 4.4, 6.4]) fine.box(u + 0.343, height, v, 0.035, 0.16, 0.13, white)
}

function rescue(b: Builder, u: number, v: number) {
  b.box(u, 1.18, v, 0.12, 1.38, 0.14, steel)
  b.box(u, 1.53, v, 0.12, 0.87, 0.82, red)
  const rim = (i: number): Vec => [
    u + 0.12,
    1.54 + 0.319 * Math.cos((i * Math.PI) / 6),
    v + 0.319 * Math.sin((i * Math.PI) / 6),
  ]
  for (let i = 0; i < 12; i++) spar(b, rim(i), rim(i + 1), 0.081, i % 3 ? 0xff7025 : white, 0.081, 4)
}

function office(b: Builder, fine: Builder) {
  // Two octagonal floors with wrap-around balcony and a glazed roof lantern.
  function point(i: number, r: number, y: number): Vec {
    const t = ((i + 0.5) * Math.PI) / 4
    return [86.55 + Math.sin(t) * r, y, 29 + Math.cos(t) * r]
  }
  function tier(y: number, top: number, r: number, roof: number, panes: boolean, colour: number) {
    for (let i = 0; i < 8; i++) {
      const a = point(i, r, y),
        c = point(i + 1, r, y)
      const d = point(i + 1, roof, top),
        e = point(i, roof, top)
      if (!panes) {
        b.quad(a, c, d, e, colour, 0.71, 1)
        continue
      }
      const split = (a: Vec, c: Vec, t: number): Vec => [
        a[0] + (c[0] - a[0]) * t,
        a[1],
        a[2] + (c[2] - a[2]) * t,
      ]
      const count = r < 3 ? 2 : 4
      for (let j = 0; j < count; j++) {
        const l = j / count,
          h = (j + 1) / count
        if (y > 3 && r > 3 && j % 3 === 0)
          b.quad(split(a, c, l), split(a, c, h), split(e, d, h), split(e, d, l), white)
        else {
          const light = y > 7 ? 0.18 : y > 3 ? 0.47 : 0.28
          const bay = (i + (j < 2 ? 0 : 1)) % 5
          b.pane(
            split(a, c, l),
            split(a, c, h),
            split(e, d, h),
            split(e, d, l),
            colour,
            light * (bay === 2 ? 0.09 : bay === 0 ? 0.63 : 1),
          )
        }
        spar(fine, split(a, c, l), split(e, d, l), r > 3 ? 0.084 : 0.046, white)
      }
    }
  }
  tier(0.59, 0.96, 7.27, 7.27, false, white)
  tier(0.96, 3.54, 7.27, 7.27, true, glass)
  tier(3.54, 3.545, 7.27, 8.69, false, 0x777262)
  tier(3.54, 3.83, 8.69, 8.69, false, iron)
  tier(3.83, 3.86, 8.69, 6.37, false, teak)
  tier(3.86, 4.59, 6.38, 6.38, false, white)
  tier(4.59, 6.25, 6.38, 6.38, true, 0x354858)
  tier(6.25, 6.94, 6.38, 6.38, false, white)
  tier(6.94, 6.945, 6.38, 7.98, false, 0x797767)
  tier(6.94, 7.26, 7.98, 7.98, false, iron)
  tier(7.26, 7.6, 7.98, 2.1, false, 0x69716c)
  tier(7.6, 9.42, 2.1, 2.1, true, glass)
  tier(9.42, 9.61, 2.36, 2.36, false, white)
  tier(9.61, 9.81, 2.36, 0.05, false, steel)
  for (let i = 0; i < 8; i++) {
    const a = point(i, 8.51, 4.87),
      c = point(i + 1, 8.51, 4.87)
    spar(b, a, c, 0.06, steel)
    spar(b, point(i, 8.51, 3.83), a, 0.058, steel)
    for (let j = 0; j < 5; j++) {
      const f = j / 5
      const x = a[0] + (c[0] - a[0]) * f,
        z = a[2] + (c[2] - a[2]) * f
      spar(fine, [x, 3.84, z], [x, 4.87, z], 0.024, iron)
    }
    spar(fine, point(i, 8.51, 4.26), point(i + 1, 8.51, 4.26), 0.023, steel)
    spar(fine, point(i, 7.31, 0.64), point(i, 7.31, 3.54), 0.085, white)
    spar(fine, point(i, 7.88, 7.26), point(i, 2.11, 7.62), 0.041, steel)
    if (i % 2) spar(b, point(i, 7.87, 7.26), [86.55, 13.2, 29], 0.035, steel)
  }
  spar(b, [86.55, 9.78, 29], [86.55, 14.6, 29], 0.108, steel, 0.052, 6)
  // Access stair outside the western facade.
  for (let i = 0; i < 16; i++) {
    fine.box(79.32, 0.71 + i * 0.202, 26.35 + i * 0.331, 1.16, 0.22, 0.35, steel)
  }
  for (const x of [78.8, 79.8]) spar(b, [x, 1.67, 26.35], [x, 4.76, 31.43], 0.052, steel)
  for (const z of [22.1, 35.9]) {
    for (let i = 0; i < 3; i++) {
      fine.box(90 + i * 1.45, 0.89, z, 1.24, 0.57, 0.45, teak)
      fine.box(90 + i * 1.45, 1.23, z, 1.18, 0.24, 0.43, 0x5c6545)
    }
  }
  rescue(fine, 94.4, 23.5)
}

function platform(b: Builder, fine: Builder) {
  // East event pontoon. Narrow white awnings over the two ends and
  // a glazed timber pavilion leave the way to the two-master clear.
  for (const u of [211.4, 229.6]) {
    for (const s of sides)
      for (const t of sides) {
        const x = u + s * 3.25,
          z = 26 + t * 3.27
        spar(b, [x, 0.6, z], [x, 3.37, z], 0.061, steel)
        if (s > 0)
          b.quad([x, 3.37, z], [u - 3.25, 3.37, z], [u - 1.72, 4.32, 26], [u + 1.72, 4.32, 26], white)
        // Two trapezoids close each hip without coincident triangles.
        b.quad(
          [x, 3.37, 26],
          [u + s * 1.72, 4.32, 26],
          [u + s * 2.485, 3.845, 26 + t * 1.635],
          [x, 3.37, z],
          white,
        )
        spar(fine, [x, 0.61, z], [x, 1.6, z], 0.085, steel)
        fine.box(u + s * 1.56, 1.11, 26 + t * 1.76, 1.04, 0.087, 0.73, teak)
        fine.box(u + s * 1.56, 0.86, 26 + t * 1.76, 0.14, 0.5, 0.14, iron)
        fine.box(u + s * 1.56, 0.87, 26 + t * 2.41, 1.08, 0.56, 0.45, white)
      }
  }
  b.box(220.5, 0.87, 26, 10, 0.54, 6.85, teak)
  for (const side of sides) {
    const z = 26 + side * 3.4
    b.pane([215.5, 1.14, z], [225.5, 1.14, z], [225.5, 3.54, z], [215.5, 3.54, z], glass, 0.33)
    for (let i = 0; i <= 6; i++) fine.box(215.5 + (i * 10) / 6, 2.34, z, 0.128, 2.4, 0.15, teak)
    const end = 220.5 + side * 4.97
    b.box(end, 2.34, 26, 0.1, 2.4, 6.8, 0x865037)
    for (let i = 0; i < 17; i++)
      fine.box(end + 0.059 * side, 2.34, 22.88 + i * 0.39, 0.057, 2.4, 0.076, teak)
    fine.box(end + 0.084 * side, 2.34, 26, 0.089, 2.4, 1.92, rubber)
    fine.box(end + 0.14 * side, 2.34, 26, 0.05, 2.29, 1.79, glass, 0.145)
  }
  b.box(220.5, 3.64, 26, 10.6, 0.24, 7.6, 0xc3b9a2)
  for (const u of [217.3, 219.45, 221.6, 223.75]) fine.box(u, 3.79, 26, 1.99, 0.1, 4.74, 0x2a4359)
}

export function buildDocks(group: Moorings, b: Builder, fine: Builder) {
  for (const [i, f] of group.floats.entries()) {
    const { u, v, width: w, depth: d } = f
    const finger = d < 1
    const along = w > d,
      n = Math.ceil(Math.max(w, d) / (finger ? 5 : 6.5))
    const deck = finger ? 0.52 : 0.6
    // Separated black float modules under the continuous timber stringers.
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n - 0.5
      b.box(
        u + (along ? w * t : 0),
        -0.037,
        v + (along ? 0 : d * t),
        w / (along ? n : 1) - 0.13,
        0.77,
        d / (along ? 1 : n) - 0.13,
        0x243337,
      )
      if (j)
        fine.box(
          u + (along ? w * (t - 0.5 / n) : 0),
          deck + 0.005,
          v + (along ? 0 : d * (t - 0.5 / n)),
          along ? 0.052 : w,
          0.013,
          along ? d : 0.052,
          0x564f42,
        )
    }
    b.box(u, (0.335 + deck) / 2, v, w, deck - 0.335, d, [0xac9474, 0xa3917a, 0xb7a58d][i % 3])
    if (finger) {
      for (const s of sides) {
        const x = u + s * (w / 2 - 0.34)
        fine.box(x, 0.599, v, 0.084, 0.162, 0.09, iron)
        fine.box(x, 0.68, v, 0.321, 0.054, 0.084, steel)
      }
    }
    for (const sign of sides) {
      fine.box(
        u + (along ? 0 : (sign * w) / 2),
        deck - 0.104,
        v + (along ? (sign * d) / 2 : 0),
        along ? w : 0.065,
        0.12,
        along ? 0.065 : d,
        steel,
      )
    }
  }
  for (const { u, foot, end } of group.piers) {
    pile(b, fine, u, end - 0.3, 9.8 + (u % 5) * 0.24)
    pile(b, fine, u, foot, 9.2 + (u % 3) * 0.35)
    rescue(fine, u, end - 1.6)
    for (let v = foot + 5; v < end - 3; v += 10.5) {
      // Recessed guide light just under the blue cap of each shore-power post.
      b.lenses.push([u - 0.49, 1.37, v])
      fine.box(u - 0.49, 1.04, v, 0.36, 0.91, 0.36, white)
      fine.box(u - 0.49, 1.37, v, 0.391, 0.078, 0.39, white, 0.84)
      fine.box(u - 0.49, 1.48, v, 0.418, 0.15, 0.41, 0x316386)
      fine.box(u - 0.49, 1.3, v + 0.19, 0.245, 0.146, 0.039, rubber)
    }
    if (u === 96) office(b, fine)
    if (u === 235) platform(b, fine)
  }
}
