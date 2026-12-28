import type { P } from '../messe/geometry'
import { clamp, mix, seeded } from '../world/path'
import { bramble } from './leaves'
import { steel, type Site } from './site'

const raised = ([x, y, z]: P, h: number): P => [x, y + h, z]

/** Low sheet piles at the foot of the cut. In the fitted relief the slope
 * starts further uphill than in the laser scan. Return the cap into the
 * actual ground, including on the shallow fallback. */
function retainingWall(site: Site, start: number, end: number) {
  const { foot, body, rand } = site
  const bays = Math.ceil((end - start) / 3.6)
  function pier(s: number) {
    const r = -7.62 - clamp(s / 240, 0, 1) * 0.23
    const base = foot(s, r)
    const back = foot(s, r - 3.3)
    const taper = clamp(Math.min(s + 61, 309 - s) / 8, 0, 1)
    const rise = clamp(back[1] - base[1] + 0.21, 0.93, 1.52) * taper
    return { base, top: raised(base, rise), back: raised(back, -0.11) }
  }
  let a = pier(start)
  const ivy = seeded(913 + start)
  for (let i = 1; i <= bays; i++) {
    const s = mix(start, end, i / bays)
    const b = pier(s)
    const dx = b.base[0] - a.base[0],
      dz = b.base[2] - a.base[2]
    const len = Math.hypot(dx, dz)
    function edge(f: number, depth: number, top: boolean, up = 0): P {
      const l = top ? a.top : a.base,
        r = top ? b.top : b.base
      return [
        mix(l[0], r[0], f) + (depth * dz) / len,
        mix(l[1], r[1], f) + up,
        mix(l[2], r[2], f) - (depth * dx) / len,
      ]
    }
    const tone = [0x775548, 0x735447, 0x695046, 0x69504b, 0x805f4d][Math.floor(rand() * 5)]
    body.level = 0
    body.face(a.top, b.top, b.back, a.back, 0x535039)
    body.beam(a.top, b.top, 0.128, 0x94867b, steel)
    // Recesses have their own normals. The shadowed back plate stays in
    // the distance draw range when the folds become sub-pixel.
    body.face(
      edge(0, 0.195, false, -0.5),
      edge(1, 0.195, false, -0.5),
      edge(1, 0.195, true),
      edge(0, 0.195, true),
      0x53433e,
      steel,
    )
    body.level = 1
    for (let j = 0; j < 5; j++) {
      const fold = (u: number, d: number, v: number, e: number, color: number) => {
        const l = (j + u) / 5,
          r = (j + v) / 5
        body.face(
          edge(l, d, false, -0.45),
          edge(r, e, false, -0.45),
          edge(r, e, true),
          edge(l, d, true),
          color,
          steel,
        )
      }
      fold(0, 0.146, 0.18, 0, 0x54423a)
      fold(0.18, 0, 0.57, 0, tone)
      fold(0.57, 0, 0.75, 0.146, 0x865f4b)
    }
    if (s > -54 && s < 12) {
      // Green safety railing seen across the turning loop.
      body.level = 0
      body.beam(a.top, raised(a.top, 1.02), 0.074, 0x46635c)
      body.beam(raised(a.top, 1), raised(b.top, 1), 0.067, 0x789489)
      body.level = 1
      body.beam(raised(a.top, 0.19), raised(b.top, 0.19), 0.041, 0x46584f)
      for (let k = 1; k <= 12; k++)
        body.beam(edge(k / 12, 0, true, 0.19), edge(k / 12, 0, true, 1), 0.021, 0x5b7467)
    }
    // Trailing stems begin *at* the folded coping. Keep even the outer
    // corners of each shoot behind the 2.42 m pedestrian strip.
    if (s > -55 && s < 305 && (s < 25 || ivy() < 0.64)) {
      const length = 0.26 + ivy() * 0.98
      const centre = 0.14 + ivy() * 0.72
      for (let k = 0; k < 13; k++) {
        const f = centre + (ivy() - 0.5) * 0.63
        const width = (0.25 + 0.35 * ivy()) / len
        const drop = length * (0.53 + 0.59 * ivy()) * (1 - Math.abs(f - centre) * 1.35)
        const depth = -0.15 - ivy() * 0.21
        const sway = (ivy() - 0.5) * 0.15
        site.leaves.level = k < 5 ? 1 : 2
        site.leaves.face(
          edge(f - width, 0.055, true, 0.049),
          edge(f + width, 0.055, true, 0.054),
          edge(f + width + sway, depth, true, -drop),
          edge(f - width + sway, depth, true, -drop * 0.86),
          k % 3 ? 0xb6cb9d : 0xe7d995,
        )
      }
    }
    a = b
  }
}

/** Folded steel beam on the crest, clear of the existing bridge parapet.
 * Anchor each post separately across the seam between the two tiles. */
function guard(site: Site, start: number, end: number) {
  const { body, foot } = site
  const n = Math.ceil((end - start) / 3.8)
  const post = (s: number) => foot(s, s < -90 ? -11.15 : -12.58 - clamp((s - 152) / 160, 0, 1) * 0.93)
  let a = post(start)
  for (let i = 0; i <= n; i++) {
    const b = post(mix(start, end, i / n))
    body.level = 0
    if (i || start < 0) body.beam(raised(b, -0.28), raised(b, 0.79), 0.107, 0x69716c)
    if (i) {
      body.face(raised(a, 0.47), raised(b, 0.47), raised(b, 0.78), raised(a, 0.78), 0x898e8c)
      body.level = 1
      body.beam(raised(a, 0.78), raised(b, 0.78), 0.066, 0xbdc0b9)
      body.beam(raised(a, 0.51), raised(b, 0.51), 0.058, 0x9ca49d)
    }
    a = b
  }
}

// DOM1 and the spring orthophoto locate this span over the *opposite*
// carriageway. Only the ribbed back is visible from the west approach.
export function span(site: Site) {
  const { body, foot } = site
  const { p, box } = site.frame(27.5, -33.7)
  const y = p(0, 0, 0)[1]
  const ends = [-41, -26.55].map((r) => foot(27.5, r))
  const top = Math.max(y, ...ends.map((q) => q[1])) - y + 6.84
  body.level = 0
  for (const [i, q] of ends.entries()) {
    const v = i ? 7.15 : -7.3
    box(0, v, 0.77, 0.77, q[1] - y - 0.48, q[1] - y + 0.73, 0x959084)
    box(0, v, 0.447, 0.367, q[1] - y + 0.57, top, 0x8e9897)
    body.beam(p(0, top - 1.34, v), p(0, top, v * 0.79), 0.18, 0x757f81)
  }
  box(0, 0, 0.48, 14.94, top - 0.13, top + 0.59, 0x98a3a2)
  for (const v of [-3.17, 3.17]) {
    box(0.29, v, 0.095, 6.25, top - 0.91, top + 2.64, 0x829092)
    body.level = 1
    for (let j = -3; j <= 3; j++) box(0.185, v + j, 0.141, 0.078, top - 0.92, top + 2.66, 0xb9c1bc)
    for (const h of [-0.86, 0.72, 1.56, 2.59])
      box(0.083, v, 0.088, 6.25, top + h, top + h + 0.068, 0x6a7677)
    body.level = 0
  }
}

export function bank(site: Site, from: number, to: number) {
  if (from < 0) guard(site, from, -117)
  guard(site, Math.max(-32, from), to)
  retainingWall(site, Math.max(-61, from), to)
  const { rand } = site
  // Leave the wings of the station underpass intact. Taller masses are
  // concentrated around the plaza, with open views of the crest beyond.
  for (let s = from + 1.9; s < to; s += 1.4 + rand() * 2.65) {
    if (s > -92 && s < -59) continue
    const near = s < 12 || Math.sin(s * 0.084) + Math.cos(s * 0.17) > 0.58
    const height = near ? 1.51 + rand() * 2.23 : 0.67 + rand() * 1.08
    const width = Math.min(2.47, 0.79 + height * 0.7)
    const r = s < -90 ? -9.29 : -9.97 - 0.52 * rand()
    bramble(site, s, r, height, width, near ? 18 : 10)
    if (near || rand() < 0.52) {
      bramble(site, s - 0.83, -8.6, 0.95 + 1.12 * rand(), 1.42, 9)
    }
    if ((s < 16 || rand() < 0.36) && Math.abs(s - 144) > 3.8)
      bramble(site, s, -7.33, 0.36 + rand() * 0.96, 0.97, 9, 0, 0.34)
  }
}
