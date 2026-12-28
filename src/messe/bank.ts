import { brick, foyer, glass, panel, type Batch, type P } from './geometry'

const shell = 0xdad7ca
const tile = 0x514f50
const slate = 0x4c555b

/** Circular brick hall at Am Staad with an open, sunken centre. */
export function waterworks(b: Batch) {
  const pt = (i: number, r: number, y: number): P => [
    r * Math.cos((i * Math.PI) / 18),
    y,
    r * Math.sin((i * Math.PI) / 18),
  ]
  for (let i = 0; i < 36; i++) {
    const ring = (r: number, y: number, s: number, h: number, tint: number, surface = 0) =>
      b.face(pt(i, r, y), pt(i + 1, r, y), pt(i + 1, s, h), pt(i, s, h), tint, surface)
    b.level = 0
    ring(26.6, -2, 26.6, 1.3, shell)
    ring(26.55, 1.3, 26.55, 3.8, 0x245555, glass)
    ring(26.9, 3.8, 26.9, 10.7, 0xa36c53, brick)
    ring(27.1, 10.65, 27.1, 11.1, slate)
    ring(27.1, 11.1, 11, 11.1, 0x848893)
    ring(11, 11.1, 11, 8.35, 0x9c9b9b)
    b.face(pt(i, 11, 8.35), pt(i + 1, 11, 8.35), [0, 8.35, 0], null, 0x686b72)
    b.level = 1
    ring(26.95, 3.68, 26.95, 3.87, slate)
    ring(26.95, 1.1, 26.95, 1.29, slate)
    if (i % 3 === 0) {
      b.beam(pt(i, 26.96, -2), pt(i, 26.96, 11.1), 0.68, shell)
      b.beam(pt(i, 11, 11.1), pt(i, 27, 11.1), 0.18, slate)
    }
    b.level = 2
    for (let j = 0; j < 3; j++)
      b.beam(pt(i + j / 3, 26.55, 1.3), pt(i + j / 3, 26.55, 3.8), 0.095, slate)
  }
}

/** The Schnellenburg courtyard faces the bend just before the south entrance. */
export function inn(b: Batch) {
  b.level = 0
  b.box(0, 4.2, 42.4, 8.2, -4, 3.5, shell, brick)
  b.box(0, -6, 39.8, 12, -4, 3.45, shell)
  b.box(34.85, -5.1, 37.7, 7.15, -3, 3.4, 0xc0ad9d, brick, 0.556)
  b.box(34.85, -5.1, 38, 7.6, 3.4, 3.75, slate, 0, 0.556)
  // Glazed riverside dining room and a low terrace.
  b.box(-1.6, -18.7, 32.7, 18.3, -4, 3.18, 0x40525c, foyer, 0.555)
  b.box(-1.6, -18.7, 33.2, 18.8, 3.18, 3.65, slate, 0, 0.555)
  b.box(-1.7, -16, 23, 11, 3.65, 6, 0x879697, glass, 0.555)
  b.box(-1.7, -16, 23.5, 11.4, 6, 6.45, slate, 0, 0.555)
  b.face([-14, 3.42, 8.7], [14, 3.42, 8.7], [14, 7.17, 4], [-14, 7.17, 4], tile, panel)
  b.face([-14, 3.42, -0.45], [14, 3.42, -0.45], [14, 7.17, 4], [-14, 7.17, 4], slate)
  for (const s of [-1, 1]) {
    const x = 15.8 * s
    b.level = 0
    b.box(x, -1.7, 11, 20.2, -4.5, 4.1, shell, brick)
    for (const z of [-11.8, 8.4]) {
      b.face([x - 5.5, 4.1, z], [x + 5.5, 4.1, z], [x, 10.18, z], null, shell, brick)
    }
    for (const dir of [-1, 1]) {
      const e = x + dir * 5.79
      b.face([e, 3.96, -12.1], [e, 3.96, 8.67], [x, 10.24, 8.67], [x, 10.24, -12.1], tile, panel)
      b.level = 1
      b.beam([e, 3.98, 8.66], [x, 10.24, 8.66], 0.18, slate)
      b.beam([e, 3.98, -12.1], [e, 3.98, 8.66], 0.18, slate)
    }
    b.box(x, 8.45, 1.9, 0.26, -0.5, 2.85, 0x443a35)
    b.box(x, 8.61, 2.35, 0.41, 2.85, 3.1, 0x9a8f7c)
    b.box(x, 0.4, 1.1, 1.2, 8.8, 10.75, 0x855446, brick)
    b.box(x, 0.4, 1.27, 1.34, 10.75, 10.93, slate)
  }
  b.level = 1
  b.box(0, 8.61, 21.5, 0.22, 3.31, 3.54, slate)
  b.box(0, 8.35, 20.8, 0.14, -1, 0.28, 0x756960)
  b.box(15.8, 10.5, 5, 4.3, 3.02, 3.24, 0xb7ad94)
  for (const x of [13.42, 18.18]) b.box(x, 12.42, 0.14, 0.14, -1, 3.05, slate)
  function window(x: number, y: number, z: number) {
    b.level = 1
    b.box(x, z, 1.23, 0.12, y, y + 1.46, 0x3c3935)
    const occupied = y < 3 ? x !== 0 && x > -7 : x === -15.8 || x === 13.25
    b.box(x, z + 0.075, 1.04, 0.05, y + 0.08, y + 1.37, 0x324353, occupied ? foyer : glass)
    b.box(x, z + 0.076, 1.41, 0.4, y - 0.1, y + 0.02, 0x8b7e73)
    b.level = 2
    b.box(x, z + 0.12, 0.06, 0.055, y + 0.02, y + 1.4, shell)
    for (const h of [0.46, 0.91]) b.box(x, z + 0.12, 1.12, 0.06, y + h, y + h + 0.05, shell)
    if (y > 3) {
      b.box(x, z + 0.18, 1.2, 0.37, y - 0.2, y + 0.03, 0x615044)
      for (let j = 0; j < 7; j++) {
        const d = (j % 3) * 0.035
        b.box(x - 0.45 + j * 0.15, z + 0.21, 0.21, 0.31, y, y + 0.16 + d, 0x3b5521)
        if (j % 2)
          b.box(
            x - 0.45 + j * 0.15,
            z + 0.32,
            0.105,
            0.15,
            y + 0.1,
            y + 0.21 + d,
            j === 3 ? 0xf9b59c : 0xb3172e,
          )
      }
    }
  }
  for (const x of [-18.35, -15.8, -13.25, 13.25, 15.8, 18.35]) window(x, 4.62, 8.43)
  for (const x of [-8.7, -7.2, -5.7, -3.3, 0, 3.3, 5.7, 7.2, 8.7]) window(x, 1, 8.33)
  for (const x of [-7, 0, 7]) {
    const a: P = [x - 1, 4.55, 7.42],
      c: P = [x + 1, 4.55, 7.42],
      peak: P = [x, 5.7, 7.42]
    b.face(a, c, peak, null, shell)
    b.face(a, peak, [x, 5.7, 5.76], null, slate)
    b.face(c, peak, [x, 5.7, 5.76], null, slate)
    b.box(x, 7.46, 0.72, 0.07, 4.55, 5.15, 0x343b3c)
  }
}
