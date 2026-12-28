import { amber, white as neutral } from '../riverlife/beacons'
import { type Frame, type Plan, type Vec, type Yard } from './geometry'
import { Tile } from './paint'

// The floating boathouse north-west of the swing bridge, moored between two
// dolphins and reached over a truss gangway. Plan positions and roof heights
// follow the orthophoto, LoD2 and DOM1. See the README for what is estimated.
export const boathouse = { x: -7555.9, z: -12722.5, angle: -2.253, length: 25.1, width: 8.9 }
export const gangway: { from: Plan; to: Plan } = { from: [-7568.6, -12694.9], to: [-7550.4, -12709.4] }
export const dolphins: [x: number, z: number, top: number, size: number][] = [
  [-7550.1, -12707.5, 9.2, 1],
  [-7568.7, -12730, 9.3, 1],
  [-7560.4, -12703.8, 4.85, 0.8],
  [-7558, -12700.8, 4.85, 0.8],
]
/** Straight stretch of the basin edge in the course data, from the bridge downstream. */
export const bank: [Plan, Plan] = [
  [-7530, -12670],
  [-7670, -12836],
]
export const boathouseSite = { x: -7560, z: -12702, radius: 8 }

const cladding = 0xe9ecea,
  trim = 0xc3c9c8,
  galvanised = 0x8b9292,
  steel = 0x4c5151,
  rust = 0x594a42,
  deck = 0x777570,
  concrete = 0xa39a8d

// Corrugated skin in 2.8 m sheets, so the ribs keep their pitch on long walls.
function sheets(f: Frame, [x, z]: Plan, [u, v]: Plan, lo: number, hi: number, paint: number) {
  const n = Math.max(1, Math.round(Math.hypot(u - x, v - z) / 2.8))
  const at = (i: number): Plan => [x + ((u - x) * i) / n, z + ((v - z) * i) / n]
  for (let i = 0; i < n; i++) f.wall(at(i), at(i + 1), lo, hi, paint, Tile.Metal, 0.83)
}

function railing(f: Frame, a: Vec, b: Vec) {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.6)
  const at = (t: number, y: number): Vec => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t + y,
    a[2] + (b[2] - a[2]) * t,
  ]
  for (const y of [0.55, 1.08]) f.beam(at(0, y), at(1, y), 0.035, galvanised)
  for (let i = 0; i <= n; i++) f.beam(at(i / n, 0), at(i / n, 1.08), 0.035, galvanised)
}

function hall(yard: Yard) {
  // Local x runs away from the bridge, positive z faces the open basin.
  const { x, z, angle, length, width } = boathouse
  const f = yard.at(x, z, angle, 0)
  const u = length / 2,
    v = width / 2,
    floor = 1.25,
    eaves = 7.95,
    ridge = 8.7
  sheets(f, [-u, v], [u, v], floor, eaves, cladding)
  sheets(f, [u, -v], [-u, -v], floor, eaves, cladding)
  sheets(f, [-u, -v], [-u, v], floor, eaves, cladding)
  // The far gable continues as a parapet above the roof.
  sheets(f, [u, v], [u, -v], floor, 9, cladding)
  sheets(f, [u - 0.35, -v], [u - 0.35, v], eaves, 9, cladding)
  f.box(u - 0.17, 9.03, 0, 0.5, 0.1, width + 0.16, trim)
  f.quad([-u, eaves, -v], [-u, eaves, v], [-u, ridge, 0], null, cladding)
  for (const s of [-1, 1]) {
    const a = (u - 0.18) * s,
      e = s > 0 ? 0x74655b : 0x77756f
    f.quad(
      [-a, eaves - 0.02, (v + 0.14) * s],
      [a, eaves - 0.02, (v + 0.14) * s],
      [a, ridge + 0.05, 0],
      [-a, ridge + 0.05, 0],
      e,
      Tile.Concrete,
      0.86,
    )
    f.lod(1)
    // Barge boards, gutter and corner flashings break up the white volume.
    f.beam([-u - 0.03, eaves, (v + 0.1) * s], [-u - 0.03, ridge + 0.05, 0], 0.09, trim)
    f.box(-0.1, eaves - 0.06, (v + 0.12) * s, length, 0.14, 0.15, trim)
    f.box(-u, (floor + eaves) / 2, v * s, 0.17, eaves - floor, 0.17, trim)
    f.lod(0)
  }
  f.lod(1)
  // Translucent strip high on the basin side.
  f.box(0.3, 6.35, v + 0.03, 20.6, 1.05, 0.05, 0x9ea4a0, Tile.Metal)

  // Glazed porch for the boats across the basin half of the near gable.
  const front = -u - 3.15
  f.lod(0)
  f.box((front - u) / 2, 3.98, 1.85, 3.4, 0.14, 5.5, cladding)
  f.lod(1)
  sheets(f, [front, -0.7], [front, 4.4], floor + 0.12, 3.88, 0xb5b096)
  sheets(f, [front, 4.4], [-u, 4.4], floor, 3.9, cladding)
  sheets(f, [-u, -0.7], [front, -0.7], floor, 3.9, cladding)
  for (const p of [-0.7, 4.4]) f.box(front, 2.58, p, 0.16, 2.66, 0.16, cladding)
  f.lod(2)
  f.box(front - 0.02, 2.6, 1.6, 0.09, 2.5, 0.09, trim)
  f.beam([front - 0.05, 1.42, 1.6], [front - 0.05, 3.8, 4.3], 0.035, galvanised)
  f.beam([front - 0.05, 1.42, 4.3], [front - 0.05, 3.8, 1.6], 0.035, galvanised)
  // Side door at the foot of the gangway, 2.1 m high.
  f.box(-u - 0.03, floor + 1.05, -2.3, 0.08, 2.1, 1.02, 0x66716f)
  f.box(-u - 0.14, floor + 2.42, -2.3, 0.3, 0.12, 0.34, steel)
  f.lens(-u - 0.24, floor + 2.33, -2.3, amber, 430, 0.62, 7)

  // Pontoon deck with a service ledge on both sides, carried by two steel floats.
  f.lod(1)
  f.box(-1.45, 1.16, 0.49, length + 3.8, 0.18, width + 0.92, deck)
  for (const p of [-3.5, 3.5]) {
    f.beam([front - 0.05, 0.36, p], [u + 0.35, 0.36, p], 0.66, rust, 10)
    // Same ring as the open tube, to close the end that faces the bridge.
    for (let i = 0; i < 10; i++) {
      const rim = (k: number): Vec => [
        front - 0.05,
        0.36 + 0.66 * Math.cos((k * Math.PI) / 5 + Math.PI / 10),
        p + 0.66 * Math.sin((k * Math.PI) / 5 + Math.PI / 10),
      ]
      f.quad([front - 0.05, 0.36, p], rim(i + 1), rim(i), null, 0x4d413b)
    }
  }
  f.lod(2)
  for (let i = 0; i < 8; i++) {
    const a = -2.8 + i * 0.7
    f.beam(
      [front - 0.12, i % 2 ? 1.05 : 0.5, a],
      [front - 0.12, i % 2 ? 0.5 : 1.05, a + 0.7],
      0.04,
      trim,
    )
  }
  f.beam([front - 0.12, 0.5, -2.8], [front - 0.12, 0.5, 2.8], 0.045, trim)
  railing(f, [front + 0.1, floor, -3.9], [front + 0.1, floor, -0.8])
}

function moorings(yard: Yard) {
  dolphins.forEach(([x, z, top, w], i) => {
    const f = yard.at(x, z, boathouse.angle, 0)
    f.box(0, top / 2 + 1.05, 0, w, top - 2.1, w, rust)
    // Bleached between the usual water levels, dark along the welded edges.
    f.box(0, 0.5, 0, w, 3.2, w, 0x9b9184, Tile.Concrete)
    if (i > 1) return
    f.lod(2)
    for (const s of [-1, 1]) f.box(s * (w / 2 + 0.02), top / 2 + 0.6, 0, 0.1, top - 1.2, 0.16, 0x3c3430)
    for (const y of [3.2, 5.6, 8]) f.box(0, y, 0, w + 0.12, 0.12, w + 0.12, 0x40372f)
    f.lod(1).box(0, 1.17, 0, w + 0.62, 0.2, w + 0.62, steel)
  })
  // Yoke across the two short piles, below the gangway.
  const [, , [x, z], [u, v]] = dolphins
  const y = walkway(yard).height(0.515) - 0.38
  yard
    .at(x, z, Math.atan2(v - z, u - x), 0)
    .lod(1)
    .box(Math.hypot(u - x, v - z) / 2, y, 0, 3.6, 0.3, 0.36, steel)
}

/** Deck profile. The top landing clears the crest of the embankment. */
export function walkway(yard: Yard) {
  const {
    from: [x, z],
    to: [u, v],
  } = gangway
  const low = 1.46
  let high = yard.ground(x, z) + 0.28
  for (let t = 0.05; t < 0.6; t += 0.05) {
    const need = yard.ground(x + (u - x) * t, z + (v - z) * t) + 0.42
    high = Math.max(high, (need - low * t) / (1 - t))
  }
  return { high, height: (t: number) => high + (low - high) * t }
}

function bridgeTo(yard: Yard) {
  const {
    from: [x, z],
    to: [u, v],
  } = gangway
  const length = Math.hypot(u - x, v - z)
  const { high, height } = walkway(yard)
  const f = yard.at(x, z, Math.atan2(v - z, u - x), 0).lod(1)
  const n = 14,
    half = 0.66
  const at = (i: number, y: number, side: number): Vec => [
    (length * i) / n,
    height(i / n) + y,
    half * side,
  ]
  f.quad(at(0, 0, 1), at(n, 0, 1), at(n, 0, -1), at(0, 0, -1), 0x807a70, Tile.Grille)
  f.quad(at(0, -0.1, -1), at(n, -0.1, -1), at(n, -0.1, 1), at(0, -0.1, 1), steel)
  for (const s of [-1, 1]) {
    f.lod(1)
    f.beam(at(0, -0.05, s), at(n, -0.05, s), 0.1, steel)
    f.beam(at(0, 1.1, s), at(n, 1.1, s), 0.065, galvanised)
    f.lod(2)
    f.beam(at(0, 0.55, s), at(n, 0.55, s), 0.03, galvanised)
    for (let i = 0; i <= n; i++) {
      f.beam(at(i, -0.05, s), at(i, 1.1, s), 0.045, galvanised)
      if (i < n) f.beam(at(i + (i % 2), -0.05, s), at(i + 1 - (i % 2), 1.1, s), 0.032, galvanised)
    }
  }
  // Concrete landing let into the slope and a column with a single floodlight.
  const floor = yard.ground(x, z)
  f.lod(1).box(-0.7, (high + floor - 0.9) / 2, 0, 1.5, high - floor + 0.9, 2.1, concrete, Tile.Concrete)
  f.beam([-0.9, floor - 0.4, 1.7], [-0.9, high + 6.4, 1.7], 0.085, steel, 6)
  f.box(-0.55, high + 6.35, 1.7, 0.85, 0.13, 0.34, steel)
  f.lens(-0.35, high + 6.24, 1.7, neutral, 560, 0.66, 13)
}

// Open aluminium launch across the head of the pontoon. No name, no lettering.
function launch(yard: Yard) {
  const f = yard.at(-7544.7, -12709.5, boathouse.angle + Math.PI / 2, 0).lod(1)
  const hull = 0xb6bdbd
  const rib: [x: number, half: number, sheer: number][] = [
    [-3.4, 1.02, 0.78],
    [0.6, 1.12, 0.82],
    [2.4, 0.82, 0.95],
    [3.5, 0.12, 1.12],
  ]
  f.quad([-3.4, -0.2, -0.86], [-3.4, -0.2, 0.86], [-3.4, 0.78, 1.02], [-3.4, 0.78, -1.02], hull)
  for (let i = 1; i < rib.length; i++) {
    const [a, p, h] = rib[i - 1],
      [b, q, k] = rib[i]
    f.quad([a, -0.2, p * 0.84], [b, -0.2, q * 0.84], [b, k, q], [a, h, p], hull)
    f.quad([b, -0.2, -q * 0.84], [a, -0.2, -p * 0.84], [a, h, -p], [b, k, -q], hull)
    f.quad([a, h - 0.16, p], [b, k - 0.16, q], [b, k - 0.16, -q], [a, h - 0.16, -p], 0x6d7473)
  }
  f.box(-0.2, 1.22, 0, 0.95, 1.1, 0.8, 0xdfe2df)
  f.box(0.12, 1.95, 0, 0.07, 0.5, 0.86, 0x33434b)
  f.lod(2).box(-3.55, 0.75, 0, 0.42, 0.95, 0.42, 0x2f3437)
  f.box(-1.5, 0.95, 0, 0.5, 0.45, 1.3, 0x54605f)
}

/** Upper edge of the slabs as offset from the shore and height. Above the 1 m terrain grid. */
export const coping: Plan = [-1.55, 4.04]

const noise = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return n - Math.floor(n)
}

// Stained concrete slabs above dumped stone. Every point stays outside the
// terrain profile, which falls from 3.9 m to below the water within 3 m.
function revetment(yard: Yard) {
  const [[x, z], [u, v]] = bank
  const angle = Math.atan2(v - z, u - x),
    c = Math.cos(angle),
    s = Math.sin(angle)
  const start = 6,
    end = 118
  // Let both ends run out below the embankment instead of showing an edge.
  const sink = (d: number) => 2.4 * Math.max(0, 1 - Math.min(d - start, end - d) / 5)
  const at = (d: number) => yard.at(x + c * d, z + s * d, angle, 0)
  const step = 4
  for (let d = start; d < end; d += step) {
    const f = at(d).lod(1)
    const tint = [0xa0978a, 0x958c80, 0xa99f92][Math.floor(noise(d, 3) * 3)]
    const across = (a: Plan, b: Plan, paint: number, tile = Tile.Plain) =>
      f.quad(
        [0, a[1] - sink(d), a[0]],
        [step, a[1] - sink(d + step), a[0]],
        [step, b[1] - sink(d + step), b[0]],
        [0, b[1] - sink(d), b[0]],
        paint,
        tile,
        0.72,
      )
    across([0.95, 1.55], coping, tint, Tile.Concrete)
    across(coping, [-2.35, coping[1]], 0xb9b0a2)
  }
  const rows = [
    [1.95, 0.72],
    [1.05, 1.75],
    [0.2, 2.75],
    [-0.75, 3.8],
  ]
  const wide = 1.4,
    n = Math.round((end - start) / wide)
  const stone = (i: number, j: number, from: number): Vec => {
    const d = start + i * wide
    return [
      d - from + (noise(i, j) - 0.5) * 0.7,
      rows[j][0] - sink(d) + (noise(i, j + 9) - 0.5) * (j === 3 ? 0.1 : 0.42),
      rows[j][1] + (noise(i, j + 17) - 0.5) * 0.36,
    ]
  }
  for (let i = 0; i < n; i++) {
    const from = start + i * wide
    const f = at(from).lod(2)
    for (let j = 1; j < rows.length; j++) {
      const tint = [0x8d8880, 0x7c7871, 0x9c958a, 0x716f69][Math.floor(noise(i, j + 31) * 4)]
      f.quad(
        stone(i, j, from),
        stone(i + 1, j, from),
        stone(i + 1, j - 1, from),
        stone(i, j - 1, from),
        tint,
        Tile.Plain,
        0.78,
      )
    }
  }
}

export function floatingBoathouse(yard: Yard) {
  // The offline terrain has no harbour basin. Never float the hall on land.
  if (yard.ground(boathouse.x, boathouse.z) > -1) return
  hall(yard)
  moorings(yard)
  bridgeTo(yard)
  launch(yard)
  revetment(yard)
}
