import { Matrix4, type BufferGeometry } from 'three'
import { glass, rubber, sides, spar, steel, teak, white } from '../marina/geometry'
import { Builder, type Plan, type Vec } from '../riverlife/geometry'
import type { Ground } from './navigation'
import { boats, booms, houses, piers, type Craft, type Tone } from './stoessensee'

/** Deck of the fixed piers above the Havel, from the DOM1 surface model. */
export const deck = 0.8
const tones: Record<Tone, number> = {
  white: 0xeceae1,
  grey: 0x83898c,
  sky: 0xa3bccb,
  navy: 0x2b3f5e,
  sand: 0xc9b795,
  red: 0x9a3a38,
  blue: 0x2f65a5,
}
const grating = 0x74777a
const pile = 0x57504a
const rope = 0x8d7c62

type Parts = { core: BufferGeometry[]; fine: BufferGeometry[]; bulbs: Vec[] }
type Side = 'left' | 'right' | 'stern' | 'bow'

/** Rectangle on an upright wall, facing out. U runs along the wall. */
function facade(
  side: Side,
  at: number,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
): [Vec, Vec, Vec, Vec] {
  const p = (u: number, y: number): Vec =>
    side === 'right'
      ? [at, y, -u]
      : side === 'left'
        ? [-at, y, u]
        : side === 'bow'
          ? [u, y, at]
          : [-u, y, -at]
  return [p(u0, y0), p(u1, y0), p(u1, y1), p(u0, y1)]
}

const hullPlan = (l: number, w: number): Plan => [
  [-0.5 * l, 0.7 * w],
  [-0.36 * l, 0.9 * w],
  [-0.08 * l, w],
  [0.18 * l, 0.93 * w, 0.03],
  [0.36 * l, 0.64 * w, 0.1],
  [0.5 * l, 0.03 * w, 0.2],
]

function hull(
  b: Builder,
  fine: Builder,
  l: number,
  w: number,
  h: number,
  colour: number,
  stripe: number,
) {
  const plan = hullPlan(l, w)
  b.band(plan, -0.2, h, 0.8, 1, colour, 0, 1)
  b.deck(plan, h, 0xd9d6c9, 1, 1)
  fine.band(plan, 0.03, 0.13, 0.875, 0.905, stripe, 0.2, 0.3)
  return plan
}

/** Tarpaulin sewn to the gunwale, drawn over the windscreen as a ridge. */
function tarpaulin(b: Builder, plan: Plan, h: number, crest: number[], colour: number) {
  for (let i = 1; i < plan.length; i++) {
    const [a, l, u = 0] = plan[i - 1],
      [c, r, v = 0] = plan[i]
    const p: Vec = [0, h + u + crest[i - 1], a],
      q: Vec = [0, h + v + crest[i], c]
    b.quad([l, h + u + 0.02, a], p, q, [r, h + v + 0.02, c], colour, 0.92)
    b.quad(p, [-l, h + u + 0.02, a], [-r, h + v + 0.02, c], q, colour, 0.92)
  }
  const [z, w] = plan[0]
  b.quad([-w, h, z], [w, h, z], [0.01, h + crest[0], z], [-0.01, h + crest[0], z], colour, 0.66, 0.8)
}

function outboard(fine: Builder, l: number, h: number) {
  fine.box(0, h + 0.18, -0.5 * l - 0.16, 0.34, 0.46, 0.42, 0x2c3034)
  fine.box(0, h - 0.33, -0.5 * l - 0.15, 0.14, 0.62, 0.2, 0x3c4246)
}

function craft(l: number, beam: number, kind: Craft, tone: Tone, i: number) {
  const b = new Builder(0),
    fine = new Builder(2)
  const w = beam / 2
  const colour = tones[tone]
  const paint = i % 9 === 4 ? 0x33485a : i % 11 === 6 ? 0x7a3330 : i % 3 ? white : 0xe6e2d4
  const stripe = i % 2 ? 0x2f4f6b : 0x8c3834
  const h = kind === 'cruiser' ? 1.05 : kind === 'open' ? 0.52 : 0.5 + 0.035 * l
  const plan = hull(b, fine, l, w, h, paint, stripe)

  if (kind === 'covered') {
    const peak = 0.5 + 0.045 * l
    tarpaulin(b, plan, h, [0.34, 0.5, peak, peak * 0.72, 0.16, 0.03], colour)
    // Lashings and a sagging batten seam.
    for (const s of sides) {
      for (const z of [-0.3, 0.02])
        spar(fine, [s * w * 0.99, h + 0.02, z * l], [s * w * 0.93, h - 0.28, z * l], 0.014, rope)
    }
    outboard(fine, l, h)
  }
  if (kind === 'tent') {
    // Short cuddy, raked screen and a canvas cockpit enclosure.
    const top = h + 1.12
    const cuddy: Plan = [
      [0.1 * l, w * 0.72],
      [0.24 * l, w * 0.6],
      [0.36 * l, w * 0.3],
    ]
    b.band(cuddy, h, h + 0.36, 1, 0.88, white)
    b.deck(cuddy, h + 0.36, white, 0.88)
    const z0 = -0.38 * l,
      z1 = -0.03 * l,
      z2 = 0.1 * l
    for (const s of sides) {
      const lower: Vec[] = [
        [s * w * 0.8, h, z0],
        [s * w * 0.88, h, z1],
        [s * w * 0.72, h + 0.32, z2],
      ]
      const upper: Vec[] = [
        [s * w * 0.66, top - 0.08, z0 + 0.22],
        [s * w * 0.7, top, z1],
      ]
      if (s > 0) {
        b.quad(lower[1], lower[0], upper[0], upper[1], colour, 0.74, 0.95)
        fine.pane(
          [w * 0.852, h + 0.34, z1 - 0.12],
          [w * 0.8, h + 0.34, z0 + 0.4],
          [w * 0.735, top - 0.24, z0 + 0.5],
          [w * 0.762, top - 0.24, z1 - 0.12],
          glass,
        )
        b.pane(lower[2], lower[1], upper[1], upper[1], glass)
      } else {
        b.quad(lower[0], lower[1], upper[1], upper[0], colour, 0.74, 0.95)
        fine.pane(
          [-w * 0.8, h + 0.34, z0 + 0.4],
          [-w * 0.852, h + 0.34, z1 - 0.12],
          [-w * 0.762, top - 0.24, z1 - 0.12],
          [-w * 0.735, top - 0.24, z0 + 0.5],
          glass,
        )
        b.pane(lower[1], lower[2], upper[1], upper[1], glass)
      }
      spar(fine, [s * w * 0.72, h + 0.4, 0.12 * l], [s * w * 0.3, h + 0.62, 0.4 * l], 0.02, steel)
    }
    b.pane(
      [-w * 0.72, h + 0.32, z2],
      [w * 0.72, h + 0.32, z2],
      [w * 0.7, top, z1],
      [-w * 0.7, top, z1],
      glass,
    )
    b.quad(
      [-w * 0.7, top, z1],
      [w * 0.7, top, z1],
      [w * 0.66, top - 0.08, z0 + 0.22],
      [-w * 0.66, top - 0.08, z0 + 0.22],
      colour,
    )
    b.quad(
      [w * 0.8, h, z0],
      [-w * 0.8, h, z0],
      [-w * 0.66, top - 0.08, z0 + 0.22],
      [w * 0.66, top - 0.08, z0 + 0.22],
      colour,
      0.7,
      0.9,
    )
    outboard(fine, l, h)
  }
  if (kind === 'open') {
    const well: Plan = [
      [-0.42 * l, w * 0.68],
      [-0.08 * l, w * 0.8],
      [0.16 * l, w * 0.68],
    ]
    b.deck(well, h + 0.012, 0x5f5a52)
    b.box(0, h + 0.2, -0.33 * l, w * 1.2, 0.38, 0.42, colour)
    b.box(0, h + 0.16, -0.02 * l, w * 1.1, 0.3, 0.4, colour)
    b.pane(
      [-w * 0.62, h, 0.17 * l],
      [w * 0.62, h, 0.17 * l],
      [w * 0.52, h + 0.42, 0.11 * l],
      [-w * 0.52, h + 0.42, 0.11 * l],
      glass,
    )
    fine.box(w * 0.3, h + 0.28, 0.07 * l, 0.5, 0.42, 0.24, white)
    outboard(fine, l, h)
  }
  if (kind === 'sail') {
    const roof = h + 0.5
    const cabin: Plan = [
      [-0.1 * l, w * 0.66],
      [0.1 * l, w * 0.62],
      [0.28 * l, w * 0.3],
    ]
    b.band(cabin, h, roof, 1, 0.86, white)
    b.deck(cabin, roof, 0xe3e0d6, 0.86)
    b.deck(
      [
        [-0.42 * l, w * 0.42],
        [-0.12 * l, w * 0.52],
      ],
      h + 0.012,
      0x8e7657,
    )
    for (const s of sides) {
      const at = (z: number, y: number, x: number): Vec => [s * w * x, y, z * l]
      const q = [
        at(-0.07, h + 0.16, 0.655),
        at(0.09, h + 0.16, 0.63),
        at(0.09, h + 0.38, 0.58),
        at(-0.07, h + 0.38, 0.6),
      ]
      if (s > 0) fine.pane(q[1], q[0], q[3], q[2], glass)
      else fine.pane(q[0], q[1], q[2], q[3], glass)
    }
    const mast = 1.16 * l + h
    const foot = 0.1 * l
    const head: Vec = [0, mast, foot]
    spar(b, [0, roof, foot], head, 0.075, steel, 0.05, 4)
    // Stowed mainsail below its cover, tapering towards the leech.
    const canvas = i % 2 ? tones.navy : tones.blue
    spar(b, [0, roof + 0.62, foot - 0.08], [0, roof + 0.56, -0.36 * l], 0.17, canvas, 0.075, 5)
    spar(b, [0, h + 0.2, 0.49 * l], [0, mast * 0.93, foot], 0.035, i % 3 ? white : canvas)
    for (const s of sides) {
      const tip: Vec = [s * w * 0.62, mast * 0.58, foot - 0.08]
      spar(fine, [0, mast * 0.59, foot], tip, 0.03, steel)
      spar(fine, tip, head, 0.014, 0x6e777b)
      spar(fine, [s * w * 0.93, h, foot - 0.12], tip, 0.014, 0x6e777b)
      spar(fine, [s * w * 0.7, h, -0.47 * l], [s * w * 0.7, h + 0.55, -0.47 * l], 0.02, steel)
      spar(fine, [s * w * 0.7, h + 0.55, -0.47 * l], [s * w * 0.94, h + 0.5, -0.27 * l], 0.018, steel)
    }
    spar(fine, head, [0, h, -0.49 * l], 0.014, 0x6e777b)
  }
  if (kind === 'cruiser') {
    // Mahogany-and-white river cruiser with a long saloon and an open bridge.
    const saloon: Plan = [
      [-0.4 * l, w * 0.76],
      [0.02 * l, w * 0.82],
      [0.2 * l, w * 0.66],
      [0.27 * l, w * 0.42],
    ]
    const roof = h + 1.5
    b.band(saloon, h, h + 0.55, 1, 0.97, 0x7b5238)
    b.band(saloon, h + 0.55, roof, 0.97, 0.9, white)
    b.deck(saloon, roof, 0xdedbd0, 0.98)
    b.band(saloon, roof - 0.1, roof, 0.98, 0.98, white)
    for (const s of sides) {
      for (let j = 0; j < 5; j++) {
        const z0 = (-0.37 + j * 0.076) * l,
          z1 = z0 + 0.06 * l
        const x = (z: number, k: number) => s * (w * (0.76 + (0.06 * (z / l + 0.4)) / 0.42) * k + 0.015)
        const low = h + 0.65,
          high = roof - 0.24
        const q: Vec[] = [
          [x(z0, 0.966), low, z0],
          [x(z1, 0.966), low, z1],
          [x(z1, 0.915), high, z1],
          [x(z0, 0.915), high, z0],
        ]
        if (s > 0) b.pane(q[1], q[0], q[3], q[2], glass, j < 3 ? 0.58 : 0)
        else b.pane(q[0], q[1], q[2], q[3], glass, j < 3 ? 0.58 : 0)
      }
      spar(fine, [s * w * 0.88, h + 0.72, 0.2 * l], [s * w * 0.1, h + 0.85, 0.48 * l], 0.022, steel)
      for (const z of [0.2, 0.33, 0.45])
        spar(
          fine,
          [s * w * (z < 0.3 ? 0.88 : z < 0.4 ? 0.52 : 0.19), h + 0.1, z * l],
          [s * w * (z < 0.3 ? 0.88 : z < 0.4 ? 0.52 : 0.19), h + 0.76, z * l],
          0.02,
          steel,
        )
    }
    b.box(0, roof + 0.33, -0.05 * l, w * 1.05, 0.66, 0.1 * l, white)
    b.box(0, roof + 1.2, -0.12 * l, w * 1.25, 0.08, 0.2 * l, colour)
    for (const s of sides)
      spar(b, [s * w * 0.56, roof, -0.2 * l], [s * w * 0.56, roof + 1.2, -0.2 * l], 0.03, steel)
    for (const s of sides)
      spar(b, [s * w * 0.5, roof + 0.6, -0.04 * l], [s * w * 0.56, roof + 1.2, -0.04 * l], 0.03, steel)
  }
  // Fenders hang on both sides just clear of the water.
  for (const s of sides) {
    for (const z of [-0.22, 0.1])
      spar(
        fine,
        [s * w * 1.0, h - 0.02, z * l],
        [s * w * 1.0, 0.16, z * l],
        0.07,
        z < 0 ? white : 0x31537a,
        0.08,
        4,
      )
  }
  return { b, fine, h }
}

/** Straight pier in its own frame, starting at the bank and running along +z. */
function jetty(b: Builder, fine: Builder, length: number, width: number, first: number) {
  const w = width / 2
  b.box(0, deck - 0.05, length / 2, width, 0.1, length, grating)
  for (const s of sides) b.box(s * (w - 0.06), deck - 0.18, length / 2, 0.1, 0.18, length, 0x4b4f52)
  const bays = Math.max(1, Math.round(length / 6))
  for (let j = 0; j <= bays; j++) {
    const z = 0.25 + ((length - 0.5) * j) / bays
    for (const s of sides)
      b.box(s * (w + 0.05), 0.2, z, 0.15, 1.5 + 0.22 * ((j + first) % 2), 0.15, pile)
  }
  // Dark joints between the 3 m grating panels, bright nosing on both edges.
  for (let z = 3; z < length - 0.5; z += 3) fine.box(0, deck + 0.004, z, width, 0.012, 0.07, 0x3a3e41)
  for (let z = 0.5; z < length - 0.2; z += 0.5) {
    fine.quad(
      [-w, deck + 0.004, z],
      [-w, deck + 0.004, z + 0.05],
      [w, deck + 0.004, z + 0.05],
      [w, deck + 0.004, z],
      0x565a5d,
    )
  }
  for (const s of sides) fine.box(s * w, deck - 0.02, length / 2, 0.035, 0.1, length, 0xa9adad)
  // White supply posts, each with a shielded lamp under its cap.
  for (let z = 5.5 + first * 1.5; z < length - 1; z += 9) {
    const x = (Math.round(z) % 2 ? 1 : -1) * (w - 0.17)
    b.box(x, deck + 0.46, z, 0.2, 0.92, 0.22, 0xe5e6e1)
    fine.box(x, deck + 0.83, z, 0.215, 0.11, 0.235, 0xfff4d8, 0.8)
    fine.box(x, deck + 0.95, z, 0.26, 0.05, 0.28, 0x3e6680)
    if (z < 9) b.lenses.push([x, deck + 0.83, z])
  }
}

function base(b: Builder, w: number, l: number, colour: number) {
  b.box(0, 0.19, 0, w, 0.66, l, colour)
  b.box(0, 0.55, 0, w + 0.12, 0.08, l + 0.12, 0x9a948a)
}

/** Flat grey 15.8 m boathouse. Its roof lies at 3.0 m in the surface model. */
function shed(b: Builder, fine: Builder, w: number, l: number) {
  const x = w / 2 - 0.25,
    z = l / 2 - 0.3
  base(b, w - 0.2, l - 0.2, 0x5b5f60)
  const timber = 0x6d6a60
  for (const side of ['left', 'right', 'stern', 'bow'] as const) {
    const long = side === 'left' || side === 'right'
    const at = long ? x : z,
      half = long ? z : x
    b.quad(...facade(side, at, -half, half, 0.59, 2.3), timber, 0.72, 1)
    b.quad(...facade(side, at, -half, half, 2.3, 2.75), timber, 0.9, 0.45)
    for (let u = -half + 0.45; u < half; u += 0.6) {
      fine.quad(...facade(side, at + 0.012, u, u + 0.035, 0.59, 2.7), 0x45433d)
    }
    if (long) {
      for (const u of [-5.4, -2.7, 0, 2.7, 5.4]) {
        b.quad(...facade(side, at + 0.02, u - 0.52, u + 0.52, 1.44, 2.32), white, 0.92)
        b.pane(...facade(side, at + 0.035, u - 0.43, u + 0.43, 1.53, 2.23), glass, u && u < 3 ? 0.72 : 0)
        fine.quad(...facade(side, at + 0.05, u - 0.025, u + 0.025, 1.53, 2.23), white)
      }
    }
  }
  // Double doors at the pier end, lit by a bulkhead lamp.
  for (const s of sides) {
    b.quad(...facade('bow', z + 0.03, s * 0.62 - 0.58, s * 0.62 + 0.58, 0.62, 2.35), 0x3f5a5c, 0.8, 0.95)
    fine.box(s * 0.12, 1.45, z + 0.06, 0.05, 0.26, 0.05, steel)
  }
  b.box(0, 2.55, z + 0.1, 0.3, 0.12, 0.14, 0xfff0cf, 0.85)
  b.lenses.push([0, 2.52, z + 0.2])
  b.box(0, 2.875, 0, w, 0.25, l, 0x8b9092)
  b.box(0, 2.72, 0, w - 0.12, 0.07, l - 0.12, 0x3f4446)
  for (const u of [-5, -1.7, 1.7, 5]) fine.box(0, 3.012, u, w - 0.1, 0.025, 0.06, 0x6c7173)
  for (const s of sides)
    spar(fine, [s * (x + 0.08), 2.75, -z + 0.3], [s * (x + 0.08), 0.6, -z + 0.3], 0.045, 0x9da2a2)
}

/** White floating house with dark window frames and a flat roof at 3.9 m. */
function glazed(b: Builder, fine: Builder, w: number, l: number) {
  const x = w / 2 - 0.35,
    z = l / 2 - 0.55
  base(b, w, l, 0xc9c8c0)
  for (const side of ['left', 'right', 'stern', 'bow'] as const) {
    const long = side === 'left' || side === 'right'
    const at = long ? x : z,
      half = long ? z : x
    b.quad(...facade(side, at, -half, half, 0.59, 1.0), white, 0.74, 0.95)
    b.quad(...facade(side, at, -half, half, 1.0, 3.1), 0xeeece4)
    b.quad(...facade(side, at, -half, half, 3.1, 3.56), 0xe4e2da, 0.88, 0.5)
    const n = long ? 5 : 2
    const bay = (2 * half) / n
    for (let j = 0; j < n; j++) {
      if (long && j === 3) continue
      const u0 = -half + bay * j + 0.24,
        u1 = u0 + bay - 0.48
      b.quad(...facade(side, at + 0.02, u0, u1, 0.86, 3.08), 0x2d3336)
      const m = (u0 + u1) / 2
      const level = j % 3 === 0 ? 0.86 : j % 3 === 1 ? 0.5 : 0.2
      b.pane(...facade(side, at + 0.035, u0 + 0.08, m - 0.03, 0.95, 2.99), glass, level)
      b.pane(...facade(side, at + 0.035, m + 0.03, u1 - 0.08, 0.95, 2.99), glass, level)
      fine.quad(...facade(side, at + 0.05, u0, u1, 2.42, 2.48), 0x2d3336)
    }
  }
  b.box(0, 3.72, 0, w, 0.32, l, white)
  b.box(0, 3.885, 0, w - 0.3, 0.03, l - 0.3, 0xa2a49f)
  b.box(0, 3.53, 0, w - 0.1, 0.06, l - 0.1, 0x6d7071)
  // Slim posts carry the roof over both narrow decks.
  for (const s of sides) {
    for (const t of sides) b.box(s * (w / 2 - 0.09), 2.05, t * (l / 2 - 0.09), 0.13, 2.95, 0.13, white)
    for (const y of [1.05, 1.52]) {
      fine.box(s * (w / 2 - 0.08), y, 0, 0.035, 0.035, l - 0.3, steel)
      fine.box(0, y, s * (l / 2 - 0.08), w - 0.3, 0.035, 0.035, steel)
    }
  }
  b.lenses.push([-x - 0.12, 2.9, 0.12 * l])
}

function closest(
  list: readonly (readonly number[])[],
  x: number,
  z: number,
  half: (row: readonly number[]) => number,
) {
  let best: Vec = [0, 0, 0],
    distance = Infinity
  for (const row of list) {
    const [a, b, c, d] = row
    const u = c - a,
      v = d - b
    const t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v)))
    const px = a + t * u,
      pz = b + t * v
    const gap = Math.hypot(x - px, z - pz)
    const edge = half(row)
    if (gap - edge < distance) {
      distance = gap - edge
      const k = gap > edge ? edge / gap : 0
      best = [px + (x - px) * k, 0, pz + (z - pz) * k]
    }
  }
  return { point: best, distance }
}

/** The surveyed sport-boat harbour and its two floating houses. Everything
 * stands on wet ground. The bank ends of the piers may reach the slope. */
export function buildBootshaus(ground: Ground): Parts {
  const core: BufferGeometry[] = [],
    detail: BufferGeometry[] = [],
    bulbs: Vec[] = []
  const transform = new Matrix4()
  const add = (b: Builder, fine: Builder, x: number, z: number, angle: number) => {
    transform.makeRotationY(angle).setPosition(x, 0, z)
    core.push(b.finish().applyMatrix4(transform))
    detail.push(fine.finish().applyMatrix4(transform))
    const s = Math.sin(angle),
      c = Math.cos(angle)
    for (const [u, y, v] of b.lenses) bulbs.push([x + u * c + v * s, y, z - u * s + v * c])
  }
  const wet = (x: number, z: number) => ground(x, z) <= 0
  /** Test a rectangle in steps below two metres. */
  const afloat = (x: number, z: number, angle: number, w: number, l: number) => {
    const s = Math.sin(angle),
      c = Math.cos(angle)
    const n = Math.ceil(l / 1.8)
    for (let i = 0; i <= n; i++) {
      for (const u of [-w / 2, 0, w / 2]) {
        const v = l * (i / n - 0.5)
        if (!wet(x + u * c + v * s, z - u * s + v * c)) return false
      }
    }
    return true
  }
  const built = piers.filter(([x, z, a, b]) => wet((x + a) / 2, (z + b) / 2) && wet(a, b))
  if (!built.length) return { core, fine: detail, bulbs }
  for (const [i, [x, z, a, c, width]] of built.entries()) {
    const b = new Builder(0),
      fine = new Builder(2)
    jetty(b, fine, Math.hypot(a - x, c - z), width, i % 2)
    add(b, fine, x, z, Math.atan2(a - x, c - z))
  }

  const arms = booms.filter(([x, z, a, b]) => wet(x, z) && wet(a, b))
  for (const [x, z, a, c] of arms) {
    const b = new Builder(0),
      fine = new Builder(2)
    const l = Math.hypot(a - x, c - z)
    b.box(0, 0.5, l / 2, 0.24, 0.13, l, 0x8d8a80)
    b.box(0, 0.58, l - 0.08, 0.16, 1.66, 0.16, pile)
    fine.box(0, 1.44, l - 0.08, 0.2, 0.07, 0.2, white)
    fine.box(0, 0.32, l * 0.55, 0.42, 0.26, 0.9, 0x33393c)
    add(b, fine, x, z, Math.atan2(a - x, c - z))
  }

  const models = { shed, glazed }
  for (const name of ['shed', 'glazed'] as const) {
    const [x, z, heading, w, l] = houses[name]
    const angle = (heading * Math.PI) / 180
    if (!afloat(x, z, angle, w, l)) continue
    const b = new Builder(0),
      fine = new Builder(2)
    models[name](b, fine, w, l)
    add(b, fine, x, z, angle)
    // One boarding plank from the gable or the landward wall to the closest pier.
    const s = Math.sin(angle),
      c = Math.cos(angle)
    const from: [number, number] =
      name === 'shed' ? [x + (s * l) / 2, z + (c * l) / 2] : [x - (c * w) / 2, z + (s * w) / 2]
    const { point, distance } = closest(built, ...from, (p) => p[4] / 2)
    if (distance > 0.1 && distance < 4) {
      const plank = new Builder(0)
      plank.box(0, 0.735, distance / 2, 0.95, 0.09, distance + 0.5, teak)
      add(plank, new Builder(2), ...from, Math.atan2(point[0] - from[0], point[2] - from[1]))
    }
  }

  const lines = new Builder(2)
  for (const [i, [x, z, heading, l, beam, kind, tone]] of boats.entries()) {
    const angle = (heading * Math.PI) / 180
    if (!afloat(x, z, angle, beam, l)) continue
    const { b, fine, h } = craft(l, beam, kind, tone, i)
    add(b, fine, x, z, angle)
    const s = Math.sin(angle),
      c = Math.cos(angle)
    // Two short lines to the pier, then one from each quarter to its boom.
    for (const end of [-1, 1]) {
      const px = x + (s * end * l) / 2,
        pz = z + (c * end * l) / 2
      const pier = closest(built, px, pz, (p) => p[4] / 2)
      if (pier.distance < 2.6) {
        for (const side of sides) {
          const q = side * beam * (end > 0 ? 0.12 : 0.3)
          const tie = side * 0.5
          spar(
            lines,
            [px + q * c - s * end * 0.25, h + 0.1, pz - q * s - c * end * 0.25],
            [pier.point[0] + tie * c, deck, pier.point[2] - tie * s],
            0.016,
            rope,
          )
        }
      }
      for (const side of sides) {
        const u = side * beam * 0.42,
          v = end * l * 0.3
        const ax = x + u * c + v * s,
          az = z - u * s + v * c
        const boom = closest(arms, ax, az, () => 0.12)
        if (boom.distance < 1.6)
          spar(lines, [ax, h + 0.05, az], [boom.point[0], 0.58, boom.point[2]], 0.016, rope)
      }
    }
  }
  detail.push(lines.finish())
  return { core, fine: detail, bulbs }
}

/** Tighten the bounding sphere so that the long L-shaped harbour does not
 * switch on 12 m too early. Steps towards the farthest vertex converge on
 * the smallest sphere, the final radius then encloses every vertex. */
export function enclose(geometry: BufferGeometry) {
  const p = geometry.attributes.position.array
  const { center } = geometry.boundingSphere!
  const farthest = () => {
    let best = 0,
      at = 0
    for (let i = 0; i < p.length; i += 3) {
      const d = (p[i] - center.x) ** 2 + (p[i + 1] - center.y) ** 2 + (p[i + 2] - center.z) ** 2
      if (d > best) {
        best = d
        at = i
      }
    }
    return { at, radius: Math.sqrt(best) }
  }
  for (let n = 2; n < 42; n++) {
    const { at } = farthest()
    center.x += (p[at] - center.x) / n
    center.y += (p[at + 1] - center.y) / n
    center.z += (p[at + 2] - center.z) / n
  }
  geometry.boundingSphere!.radius = farthest().radius + 0.01
}
