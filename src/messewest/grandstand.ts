import type { Batch, P } from '../messe/geometry'
import { letters } from './letters'
import { banner, concrete, glass, light, sign, silver, soffit } from './material'

// Local frame of the stand. +X runs towards its southern tip, +Z faces the
// exhibition grounds and the rider. Heights refer to the datum at that tip.
export const stand = { x: 1580.2, z: -1052.8, yaw: -2.229 }

const end = 120.28,
  // The commentators' block interrupts the building north of its centre.
  south = -11.6,
  north = -36.5
const front = 5,
  back = 1.7,
  lintel = 6.15,
  eave = 8.9
const plaster = 0xc7cacb,
  shade = 0xbfc2c4,
  graphite = 0x32383d,
  zinc = 0x9ba1a3,
  red = 0xc9411f

/** 61 columns in 33 + 6 + 21 bays, counted from the southern corner. */
export const column = (k: number) =>
  k <= 33 ? 120 - k * 3.988 : k <= 39 ? south - (k - 33) * 4.15 : north - (k - 39) * 3.976
/** Twenty red doors, every third bay. Two of them serve the middle block. */
export const doors = Array.from({ length: 20 }, (_, i) => ({
  bay: 1 + 3 * i,
  label: i < 11 ? String(i + 1) : i < 13 ? 'M' : String(i - 1),
}))
// Downpipes legible in the photographs. The hoardings between them hide any more.
const pipes = [2, 13, 15, 17, 28, 33, 39, 55, 57]

const roof = (x: number, z: number, dy = 0): P => [x, 9.23 - 0.056 * z + dy, z]
/** Undersides of the raking beams, about 35 degrees. */
const rake = (z: number) => 6.1 + 0.7 * (z - 4.4)

export function grandstand(b: Batch, grade: (u: number, v: number) => number) {
  const wall = (x: number, u: number, low: number, high: number, z: number, c: number, kind = 0) =>
    b.wall([x, z], [u, z], low, high, c, kind)
  const level = (x: number, u: number, y: number, z: number, w: number, c: number, kind = 0) =>
    b.face([x, y, z], [u, y, z], [u, y, w], [x, y, w], c, kind)

  // The plain parapet, the recessed ground floor and the ranks between them.
  for (const [x, u, z, top] of [
    [-end, north, front, eave],
    [north, south, front + 0.05, eave + 0.22],
    [south, end, front, eave],
  ]) {
    wall(x, u, lintel, top, z, plaster, soffit)
    level(x, u, lintel, 4.38, z, shade, soffit)
    wall(x, u, lintel, top, 4.72, shade)
  }
  wall(-end, end, -0.7, 5.1, back, plaster, soffit)
  for (let i = 0; i < 12; i++) {
    const z = 4.7 - i * 0.82,
      y = 6.8 - i * 0.574
    const kind = z > 2 ? soffit : 0
    const c = kind ? shade : 0xb5b0a4
    level(-end, end, y, z - 0.82, z, c, kind)
    wall(-end, end, y - 0.574, y, z - 0.82, c, kind)
  }
  for (const [x, u] of [
    [-end, north],
    [south, end],
  ]) {
    b.face(roof(x, 5.16), roof(u, 5.16), roof(u, -5.08), roof(x, -5.08), 0xaaa79f)
    b.face(
      roof(x, -5.08, -0.14),
      roof(u, -5.08, -0.14),
      roof(u, 5.08, -0.14),
      roof(x, 5.08, -0.14),
      0x8d8577,
    )
    b.face(roof(x, -5.08, -0.24), roof(u, -5.08, -0.24), roof(u, -5.08), roof(x, -5.08), graphite)
  }
  // The dark event box stands on the race side, invisible from the Messedamm.
  b.box((north + south) / 2, -2.6, south - north, 4.9, -0.7, 9.5, 0x354956, glass)
  b.face([north, 9.1, 5.05], [south, 9.1, 5.05], [south, 9.1, -0.2], [north, 9.1, -0.2], 0x7e8283)
  for (let k = 0; k <= 60; k++) {
    const x = column(k),
      foot = grade(x, front) - 0.3
    wall(x - 0.275, x + 0.275, foot, lintel, front, plaster, soffit)
    for (const s of [-0.275, 0.275]) b.wall([x + s, 4.38], [x + s, front], foot, lintel, plaster, soffit)
  }
  for (const s of [-1, 1]) gable(b, s)

  b.level = 1
  // Zinc gutter, its shadow gap and the slim moulding below the eaves.
  b.box(0, 5.15, 2 * end, 0.17, eave - 0.03, eave + 0.09, zinc)
  for (const [x, u] of [
    [-end, north],
    [south, end],
  ]) {
    wall(x, u, 8.43, 8.5, front + 0.045, 0x9fa3a5)
    level(x, u, 8.43, front, front + 0.045, 0x6f7375)
  }
  for (const k of pipes) {
    const x = column(k) - 0.2,
      z = front + 0.1
    for (const s of [-0.055, 0.055]) b.wall([x + s, front], [x + s, z], grade(x, z), eave, 0x7b8183)
    wall(x - 0.055, x + 0.055, grade(x, z), eave, z, zinc)
  }
  for (let k = 1; k < 60; k++) {
    const x = column(k)
    const p = (s: number, z: number, dy: number): P => [x + s * 0.16, rake(z) + dy, z]
    for (const s of [-1, 1])
      b.face(p(s, back, 0), p(s, 4.38, 0), p(s, 4.38, 0.76), p(s, back, 0.76), shade, soffit)
    b.face(p(-1, back, 0), p(1, back, 0), p(1, 4.38, 0), p(-1, 4.38, 0), shade, soffit)
  }
  for (const { bay, label } of doors) entrance(b, (column(bay) + column(bay + 1)) / 2, label, grade)
  for (let k = 2; k < 59; k++) {
    // Blank walls flank the middle block, its own two windows are lower.
    if (k % 3 === 1 || k === 32 || k === 33 || k === 38 || k === 39 || k === 41 || k === 42) continue
    const side = k % 3 === 2 ? 0.02 : -0.02
    glazing(b, (column(k) + column(k + 1)) / 2 - side, k === 35 || k === 36 ? 2.25 : 2.75, grade)
  }
  title(b)
  // Posts and rafters are open to view only beside the two ends.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = s * (end - 0.2 - i * 4)
      b.beam(roof(x, 4.7, -0.28), roof(x, -4.97, -0.28), 0.24, graphite)
      if (i % 2 === 0) b.beam([x, 2.6, -2.14], roof(x, -2.14, -0.3), 0.2, graphite)
    }
    for (const z of [-4.2, -2.4, -0.6, 1.2, 3])
      b.beam(roof(s * (end - 17), z, -0.18), roof(s * (end + 0.14), z, -0.18), 0.12, 0x6d675c)
  }
  messedamm(b, grade)
  b.level = 0
}

// The open end shows the depth of the arcade below one massive raking beam.
function gable(b: Batch, s: number) {
  const inner = s * (end - 0.36),
    outer = s * end
  for (const u of [inner, outer]) {
    b.face(
      [u, rake(back), back],
      [u, 6.1, 4.4],
      [u, 7.85, 4.4],
      [u, rake(back) + 1.75, back],
      shade,
      soffit,
    )
    b.face([u, -0.7, -4.98], [u, -0.7, back], [u, rake(back) + 1.75, back], [u, 1.28, -4.98], plaster)
  }
  b.face([outer, lintel, 4.4], [outer, lintel, front], [outer, eave, front], [outer, 9, 4.4], plaster)
  for (const dy of [0, 1.75])
    b.face(
      [inner, rake(back) + dy, back],
      [outer, rake(back) + dy, back],
      [outer, 6.1 + dy, 4.4],
      [inner, 6.1 + dy, 4.4],
      shade,
      dy ? 0 : soffit,
    )
  b.face([inner, 1.28, -4.98], [outer, 1.28, -4.98], [outer, 5.96, back], [inner, 5.96, back], plaster)
  b.face(
    roof(outer, 5.16, -0.22),
    roof(outer, -5.08, -0.22),
    roof(outer, -5.08),
    roof(outer, 5.16),
    graphite,
  )
}

function entrance(b: Batch, x: number, label: string, grade: (u: number, v: number) => number) {
  const y = grade(x, back) + 0.06
  // A full-height red panel, with the plain steel door set into its foot.
  b.wall([x - 0.87, back + 0.05], [x + 0.87, back + 0.05], y + 2.16, 4.66, red, soffit)
  b.wall([x - 0.87, back + 0.02], [x + 0.87, back + 0.02], y, y + 2.16, 0xb63718, soffit)
  b.level = 2
  b.wall([x - 0.86, back + 0.06], [x + 0.86, back + 0.06], y + 2.1, y + 2.17, 0x7c2a17, soffit)
  b.wall([x - 0.012, back + 0.04], [x + 0.012, back + 0.04], y, y + 2.1, 0x7c2a17)
  letters(b, label, 0.95, 0xe6e4de, (u, v) => [x + u, y + 2.63 + v, back + 0.08], 0.2, 0)
  b.level = 1
}

function glazing(b: Batch, x: number, height: number, grade: (u: number, v: number) => number) {
  const y = grade(x, back) + 0.07
  b.wall([x - 1.7, back + 0.03], [x + 1.7, back + 0.03], y, y + height, 0x24292c)
  for (const [u, w] of [
    [-1.13, 0.96],
    [0, 1.08],
    [1.13, 0.96],
  ])
    b.wall(
      [x + u - w / 2, back + 0.05],
      [x + u + w / 2, back + 0.05],
      y + 0.09,
      y + height - 0.08,
      0x46535a,
      glass,
    )
  b.level = 2
  b.wall([x - 0.56, back + 0.07], [x + 0.56, back + 0.07], y + height - 0.72, y + height - 0.6, 0x24292c)
  b.level = 1
}

// The building's name in free-standing letters. No sponsor boards or marks.
function title(b: Batch) {
  const centre = (north + south) / 2
  const places = [-11.8, -9.75, -7.4, -5.1, -0.65, 1.55, 3.4, 5.3, 7.6, 10.1, 12.1]
  for (const [i, c] of [...'AVUSTRIBÜNE'].entries()) {
    const x = centre + places[i]
    letters(b, c, 1.6, 0x4d5357, (u, y) => [x + u + 0.05, 6.82 + y, front + 0.2], 0.24, 0)
    letters(b, c, 1.6, 0xf4f4f0, (u, y) => [x + u, 6.85 + y, front + 0.27], 0.15, sign)
  }
  for (let i = 0; i < 5; i++) {
    const x = column(34 + i)
    b.beam([x, 6.72, front + 0.36], [x, 15.8, front + 0.36], 0.1, 0xc3c7c6)
    if (i === 4) continue
    for (let j = 0; j < 3; j++) {
      const u = x - j * 0.36
      b.face(
        [u, 11.8, front + 0.36],
        [u - 0.36, 11.8, front + 0.36],
        [u - 0.36, 15.3, front + 0.36],
        [u, 15.3, front + 0.36],
        0xe5e1d6,
        banner,
        j * 0.36,
      )
    }
  }
  for (const x of [-10.1, -1.4, 8.1]) b.box(centre + x, 1.9, 2.5, 1.7, 9.1, 9.92, 0xa9adad, silver)
}

/** Outer kerb of the existing junction deck, in the frame of the stand. */
export const junction = (v: number) => 128.9 - 0.73 * Math.max(0, v - 8)

// Messedamm between its two surveyed kerbs. It ends below the edge of the
// bridge module's junction, so neither the ride nor that deck is touched.
function messedamm(b: Batch, grade: (u: number, v: number) => number) {
  const corner = (v: number) => 97 + 0.5 * Math.max(0, v - 24)
  const y = (u: number, v: number) => {
    const t = Math.min(1, Math.max(0, (u - junction(v) + 14) / 14))
    return grade(u, v) + 0.14 + (v > 7.5 ? 0.2 * t * t * (3 - 2 * t) : 0)
  }
  type Edge = (v: number) => number
  function ribbon(v: number, w: number, from: Edge, to: Edge, step: number, c: number, kind = 0) {
    const n = Math.max(1, Math.ceil((to(v) - from(v)) / step))
    const p = (i: number, v: number): P => {
      const u = from(v) + ((to(v) - from(v)) * i) / n
      return [u, y(u, v), v]
    }
    for (let i = 0; i < n; i++) b.face(p(i, w), p(i + 1, w), p(i + 1, v), p(i, v), c, kind)
  }
  function drop(v: number, to: Edge, height: number) {
    const n = Math.ceil((to(v) + 122) / 6)
    for (let i = 0; i < n; i++) {
      const [a, d] = [i, i + 1].map((j) => -122 + ((to(v) + 122) * j) / n)
      b.face(
        [a, y(a, v) - height, v],
        [d, y(d, v) - height, v],
        [d, y(d, v), v],
        [a, y(a, v), v],
        0xaaa79f,
      )
    }
  }
  const start: Edge = () => -122,
    tip: Edge = () => end
  const asphalt = 0x5b5c5e,
    slabs = 0xbdb8ae,
    cobble = 0x86837c,
    track = 0x8d6056
  ribbon(back, 5, start, tip, 6, 0x4a494a, soffit)
  // Small paved triangle between the open gable and the junction.
  ribbon(-2, 5, tip, () => 133, 5, cobble)
  ribbon(5, 5.65, start, junction, 6, cobble)
  ribbon(5.65, 6.75, start, junction, 6, track)
  ribbon(6.75, 7.6, start, junction, 6, 0x918d84)
  for (const [v, w] of [
    [7.6, 10.7],
    [10.7, 13.9],
    [13.9, 17.6],
    [17.6, 21.2],
  ])
    ribbon(v, w, start, junction, 6, asphalt)
  for (const [v, w, c, kind] of [
    [21.2, 22.9, cobble, 0],
    [22.9, 24.5, track, 0],
    [24.5, 28.4, slabs, concrete],
  ])
    ribbon(v, w, start, corner, 6, c, kind)
  drop(28.4, corner, 0.4)
  for (let v = 21.2; v < 38; v += 2.8) ribbon(v, v + 2.8, corner, junction, 6, asphalt)
  for (let v = 28.4; v < 41; v += 3.2)
    ribbon(
      v,
      v + 3.2,
      (v) => corner(v) - 6,
      (v) => Math.min(corner(v), junction(v)),
      3,
      slabs,
      concrete,
    )

  // Granite kerbs, raised a hand's width above the carriageway.
  const kerb = (v: number, w: number, to: Edge) => {
    const n = Math.ceil((to(v) + 122) / 6)
    for (let i = 0; i < n; i++) {
      const [a, d] = [i, i + 1].map((j) => -122 + ((to(v) + 122) * j) / n)
      const edge = w > v ? v : w
      const face = v < 14 ? Math.max(v, w) : edge
      b.face(
        [a, y(a, w) + 0.07, w],
        [d, y(d, w) + 0.07, w],
        [d, y(d, v) + 0.07, v],
        [a, y(a, v) + 0.07, v],
        0xc2bfb6,
      )
      b.face(
        [a, y(a, face) - 0.05, face],
        [d, y(d, face) - 0.05, face],
        [d, y(d, face) + 0.07, face],
        [a, y(a, face) + 0.07, face],
        0xa09d95,
      )
    }
  }
  kerb(7.45, 7.62, (v) => junction(v) - 0.7)
  kerb(21.18, 21.35, corner)

  // Eight mapped street lamps with a short arm over the carriageway.
  for (const [u, v] of [
    [61.1, 6.9],
    [-3.1, 6.8],
    [-57.1, 7],
    [-111.7, 7.1],
    [90.4, 23.2],
    [29.5, 23.5],
    [-32.8, 25.2],
    [-80.2, 23.9],
  ]) {
    const h = y(u, v),
      s = v < 14 ? 1 : -1
    b.beam([u, h - 0.3, v], [u, h + 10.7, v], 0.15, 0x555b5e)
    b.beam([u, h + 10.65, v], [u, h + 10.9, v + s * 1.2], 0.08, 0x555b5e)
    b.box(u, v + s * 1.55, 0.3, 0.8, h + 10.86, h + 10.97, 0x4b5154)
    level2(b, () => b.box(u, v + s * 1.55, 0.24, 0.62, h + 10.83, h + 10.86, 0xe3dfd2, light))
  }
  level2(b, () => {
    const paint = (a: number, d: number, v: number, w: number) => {
      const p = (u: number, z: number): P => [u, y(u, z) + 0.02, z]
      b.face(p(a, w), p(d, w), p(d, v), p(a, v), 0xd5d2c8)
    }
    for (let u = -120; u < 88; u += 6) paint(u, Math.min(u + 6, 90), 13.83, 13.97)
    for (let u = -118; u < 86; u += 9)
      for (const v of [10.7, 17.6]) paint(u, u + 3, v - 0.065, v + 0.065)
    for (const [v, w] of [
      [14, 17.55],
      [17.65, 21],
    ])
      paint(90, 90.5, v, w)
  })
}

function level2(b: Batch, draw: () => void) {
  const before = b.level
  b.level = 2
  draw()
  b.level = before
}
