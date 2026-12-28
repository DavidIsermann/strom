import { clamp } from '../world/path'
import { Model } from './model'
import type { Ground } from './pavement'
import survey from './streets.json'

const [x, z, dx, dz] = survey.portal

/** OSM 4546300 / 4546297. At the Eichkamp access the terrain contains
 * both the cut under the autobahn and an interpolated part of the bank.
 * Keep two levels here, independent of the three player bridge spans. */
export function avus(level: Ground) {
  const y = level(x, z)
  const deck = y + 4.32
  function motorway(u: number, v: number) {
    const natural = level(u, v)
    const s = Math.abs((v - z) * dx - (u - x) * dz)
    if (s > 42) return natural
    const f = (u - x) * dx + (v - z) * dz
    if (f < 10 || f > 44) return natural
    const k = clamp((s - 11) / 31, 0, 1)
    return natural + Math.max(0, deck - natural) * (1 - k * k * (3 - 2 * k))
  }
  function opening(b: Model) {
    b.frame = { x, z, dx, dz, y: deck }
    const concrete = 0x9d9c97,
      coping = 0xc1beb1,
      steel = 0x878d8d
    // Close the DGM infill in the shadow of the lintel, beyond the footways.
    b.box(0x2a3033, 0, -2.91, 14.18, 11.44, 4.7, 0.1)
    // Keep the last strip of setts and both raised footways above the
    // interpolated uphill terrain at the back of the visible opening.
    function floor(r: number, f: number, lift: number) {
      const p = b.p(r, 0, f)
      p.y = level(p.x, p.z) + lift
      return p
    }
    for (const [a, c, lift] of [
      [-5.22, -2.75, 0.12],
      [-2.75, 2.75, 0.024],
      [2.75, 5.22, 0.12],
    ]) {
      for (let j = 0; j < 6; j++) {
        const f = 11.77 + j * 0.405
        const shade = [0x88867c, 0x787776, 0x68696a, 0x58595b, 0x414345, 0x33373a][j]
        for (let i = 0; i < 5; i++) {
          const r = a + ((c - a) * i) / 5,
            q = a + ((c - a) * (i + 1)) / 5
          b.face(
            shade,
            floor(r, f, lift),
            floor(q, f, lift),
            floor(q, f + 0.405, lift),
            floor(r, f + 0.405, lift),
          )
        }
        if (a === -2.75)
          for (const r of [a, c])
            b.face(
              0x57595a,
              floor(r, f, 0),
              floor(r, f, 0.12),
              floor(r, f + 0.405, 0.12),
              floor(r, f + 0.405, 0),
            )
      }
    }
    b.box(0x484742, 0, -0.466, 24.99, 10.76, 0.564, 26.64)
    b.box(concrete, 0, -0.369, 12.611, 12.87, 0.745, 2.1)
    b.box(coping, 0, -0.037, 11.538, 12.87, 0.216, 0.16)
    for (const s of [-1, 1]) {
      b.box(concrete, s * 5.82, -2.64, 12.87, 1.31, 4.48, 2.6)
      b.box(0x545353, s * 5.33, -2.66, 11.487, 0.195, 4.11, 0.085)
      const wing = (u: number, h: number) => b.p(s * (5.17 + u * 5.7), h, 11.57 - u * 3.04)
      b.face(concrete, wing(0, -4.95), wing(1, -4.95), wing(1, -1.59), wing(0, -0.417))
      b.face(coping, wing(0, -0.417), wing(1, -1.59), wing(1, -1.412), wing(0, -0.246))
      for (const h of [-1.21, -1.34, -2.95]) b.box(0x778481, s * 5.146, h, 12.87, 0.058, 0.084, 2.56)
      b.box(0xebe0ab, s * 3.92, -0.863, 12.756, 0.805, 0.11, 0.44)
      for (let i = 0; i < 6; i++) {
        const a = s * (6.36 + i * 5.7),
          c = a + s * 5.7
        const rim = (r: number, h: number) => {
          const p = b.p(r, 0, 13.76)
          p.y = motorway(p.x, p.z) + h
          return p
        }
        b.face(concrete, rim(a, -1.66), rim(c, -1.66), rim(c, 0.036), rim(a, 0.036))
        b.face(coping, rim(a, 0.036), rim(c, 0.036), rim(c, 0.123), rim(a, 0.123))
        b.face(steel, rim(a, 0.419), rim(c, 0.419), rim(c, 0.597), rim(a, 0.597))
        const foot = rim(a, 0)
        b.box(steel, a, foot.y - deck + 0.29, 13.76, 0.11, 0.62, 0.094)
      }
    }
    for (const r of [-6, -4, -2, 0, 2, 4, 6]) b.box(steel, r, 0.533, 11.93, 0.085, 0.99, 0.096)
    for (const h of [0.4, 0.982]) b.box(steel, 0, h, 11.93, 12.52, 0.083, 0.086)
  }
  return { motorway, opening }
}

/** Side view of OSM 4480591 / 4480593 at the change to the forest section.
 * The base relief fills the cutting, so bring the headwall forward there.
 * The surveyed relief leaves the sightline through to the other side open. */
export function auerbach(b: Model, level: Ground) {
  const [x, z, dx, dz, depth] = survey.auerbach
  const road = level(x - 8 * dx, z - 8 * dz)
  const infill = level(x, z) > road + 1.5
  const deck = road + (infill ? 4.12 : 4.75)
  const mouth = infill ? -4.46 : -0.22
  const width = 5.96
  const concrete = 0xa79f91,
    granite = 0xc6c0b9,
    steel = 0x5f6967
  b.frame = { x, z, dx, dz, y: deck }
  // The next carriageway starts at r = 11.8. Overlap the abutments a
  // little and close the sides down to the bank on both height fields.
  b.box(0x646565, -1.02, -0.344, depth / 2, 27.2, 0.68, depth)
  b.box(0x494944, 0, -0.506, (mouth + depth) / 2, 2 * width, 0.61, depth - mouth)
  b.box(concrete, 0, -0.372, mouth + 0.39, 2 * width + 2.8, 0.905, 0.91)
  b.box(granite, 0, 0.033, mouth - 0.14, 2 * width + 2.94, 0.214, 0.18)
  b.box(steel, 0, -0.725, mouth - 0.08, 2 * width, 0.088, 0.09)
  for (const s of [-1, 1]) {
    b.box(concrete, s * (width + 0.65), -2.67, mouth + 0.86, 1.33, 5.25, 1.79)
    b.box(0x5d5a55, s * (width + 0.77), -2.77, (mouth + depth) / 2, 1.54, 5.14, depth - mouth)
    b.box(0x686661, s * 10.96, -2.61, depth / 2, 7.94, 4.78, depth)
    b.box(granite, s * 10.99, -0.076, 0.02, 7.65, 0.22, 0.27)
    for (let j = 0; j < 4; j++) b.box(steel, s * (7.95 + j * 2.15), 0.38, 0, 0.085, 0.84, 0.093)
    b.box(steel, s * 11.01, 0.697, 0, 7.77, 0.201, 0.108)
    b.box(granite, s * (width - 0.01), -2.94, mouth - 0.093, 0.18, 4.57, 0.14)
    const wing = (u: number, h: number) =>
      b.p(s * (width + 1.31 + 5.73 * u), h, mouth - 0.11 - (infill ? 0.31 : 3.85) * u)
    b.face(concrete, wing(0, -5.7), wing(1, -5.7), wing(1, -3.15), wing(0, -0.2))
    b.face(granite, wing(0, -0.2), wing(1, -3.15), wing(1, -2.95), wing(0, 0))
    for (let k = 0; k < (infill ? 1 : 6); k++) {
      const f = mouth + 0.96 + k * 4.83
      b.box(0x393e3d, s * 3.68, -0.847, f, 0.58, 0.178, 1.424)
      b.box(0xffefb7, s * 3.68, -0.943, f, 0.48, 0.046, 1.219)
    }
  }
  for (let i = -6; i <= 6; i++) {
    b.box(steel, 1.172 * i, 0.594, mouth + 0.08, 0.075, 1.111, 0.088)
    if (i < 6)
      for (let j = 1; j <= 4; j++)
        b.box(steel, 1.172 * (i + j / 5), 0.568, mouth + 0.08, 0.028, 0.889, 0.031)
  }
  for (const h of [0.178, 1.068]) b.box(steel, 0, h, mouth + 0.08, 14.61, 0.086, 0.092)
  if (infill) {
    b.box(0x343737, 0, -2.77, mouth + 1.94, 2 * width, 4.32, 0.08)
    return
  }
  // The ground slopes up towards the tunnel walls. Short strips keep the
  // lowered approach, two footways and far exit above that bank.
  const bed = level(x, z)
  function floor(r: number, f: number, up: number) {
    const p = b.p(r, 0, f)
    // Keep a broad, level cross-section across the DGM's central trough.
    const blend = clamp(Math.min(f, depth - f) / 5.5, 0, 1)
    const crown = bed + (1.09 + Math.max(0, Math.abs(r) - 3.5) * 0.298) * blend
    p.y = Math.max(level(p.x, p.z), crown) + up
    return p
  }
  const panels = Math.ceil((depth + 0.4) / 1.5)
  for (let i = 0; i < panels; i++) {
    const a = mouth - 0.17 + (i * (depth + 0.5)) / panels,
      c = a + (depth + 0.5) / panels
    const light = Math.min(i, panels - 1 - i, 3)
    const asphalt = [0x595958, 0x3f3e40, 0x373637, 0x2d2c2d][light]
    const path = [0x9d978c, 0x64615c, 0x504d49, 0x42413d][light]
    for (const s of [-1, 1]) {
      for (let j = 0; j < 7; j++) {
        const w = j < 4 ? 0.875 : 0.82
        const l = s * (j < 4 ? 0.875 * j : 3.5 + 0.82 * (j - 4)),
          r = l + s * w
        const raise = j < 4 ? 0.041 : 0.135
        b.face(
          j < 4 ? asphalt : path,
          floor(l, a, raise),
          floor(r, a, raise),
          floor(r, c, raise),
          floor(l, c, raise),
        )
      }
      const r = s * 3.5
      b.face(0x5b5b58, floor(r, a, 0.04), floor(r, c, 0.04), floor(r, c, 0.135), floor(r, a, 0.135))
      b.face(
        path,
        b.p(s * 5.953, -1.28, a),
        b.p(s * 5.953, -1.28, c),
        b.p(s * 5.953, -1.19, c),
        b.p(s * 5.953, -1.19, a),
      )
    }
  }
}
