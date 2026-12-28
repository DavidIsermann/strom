import { azimuth, type Batch, type P } from '../messe/geometry'
import { letters } from './letters'
import { concrete, fabric, foyer, glass, light, silver, paving } from './material'

const stone = 0xded9cc,
  chalk = 0xedece4,
  steel = 0x42494e,
  window = 0x3c5962

// Origin at the centre of curvature. Positive Z faces the sunken arena.
export function south(b: Batch, rim: number) {
  const count = 32,
    step = Math.PI / count
  const ring = (angle: number, y: number, r: number): P => [r * Math.sin(angle), y, r * Math.cos(angle)]
  b.wall([39, 0], [-39, 0], -2, 20.8, stone)
  b.box(0, -21.45, 30.5, 42.85, -3, 20.8, 0x939597, glass)
  for (let i = 0; i < count; i++) {
    const a = step * (i - count / 2),
      next = a + step,
      mid = a + step * 0.5
    const arc = (r: number, low: number, high: number, c: number, finish = 0) =>
      b.face(ring(a, low, r), ring(next, low, r), ring(next, high, r), ring(a, high, r), c, finish)
    arc(38.56, -1.7, 17.35, window, glass)
    arc(39, 17.35, 20.7, stone)
    arc(39.15, 20.7, 20.88, steel)
    b.face([0, 20.88, 0], ring(a, 20.88, 39.15), ring(next, 20.88, 39.15), null, 0x9c9b95)
    const p = azimuth(mid)
    const span = (
      y: number,
      r: number,
      width: number,
      depth: number,
      height: number,
      c: number,
      kind = 0,
    ) => {
      const [x, , z] = p(0, y, r)
      b.box(x, z, width, depth, y, y + height, c, kind, mid)
    }
    const w = 2 * Math.sin(step * 0.5) * 39
    span(7.85, 38.85, w, 0.78, 0.49, stone)
    const [x, , z] = ring(a, 0, 38.88)
    b.box(x, z, 0.49, 1.08, -1.25, 20.62, chalk, 0, a)
    b.level = 1
    span(17.12, 38.9, w, 0.89, 0.34, stone)
    span(20.3, 38.98, w, 0.72, 0.4, chalk)
    const c = 'MESSE BERLIN'[i - 10]
    if (c && c !== ' ') letters(b, c, 2.1, 0x25282b, (u, y) => p(u, 17.84 + y, 39.12), 0.194)
    b.level = 2
    for (const y of [4.1, 4.82, 10.48, 11.22, 14.74, 15.46]) span(y, 38.61, w, 0.16, 0.069, 0xb7b9b2)
    if ([3, 9, 15, 16, 22, 28].includes(i)) {
      span(2.84, 38.97, 3.32, 1.4, 0.34, steel)
      span(2.78, 39.28, 2.97, 0.24, 0.082, chalk, light)
      for (const u of [-1.47, 0, 1.47]) b.beam(p(u, 0, 38.67), p(u, 2.86, 38.67), 0.116, steel)
    }
    b.level = 0
  }
  b.box(39, 0, 0.49, 1.08, -1.25, 20.62, chalk)
  // Two lateral banks of the arena stairs. The coarse terrain flattens the
  // amphitheatre, so derive the total rise from the upper landing.
  b.level = 1
  const rise = Math.max(0, rim + 0.12 - 1.36)
  for (const x of [-24, 0]) {
    const start = 94.5
    for (let i = 0; i < 32; i++) {
      const z = start + i * 0.79,
        y = 1.36 + (i * rise) / 31
      b.box(x, z, 17.5, 0.799, y - 1.6, y, i % 3 === 0 ? 0xb7b2a7 : 0xc9c6ba)
    }
    for (const u of [-8.35, 0, 8.35]) {
      b.beam([x + u, 2.3, start], [x + u, 2.3 + rise, start + 24.5], 0.102, steel)
      for (let j = 0; j <= 7; j++)
        b.beam(
          [x + u, 1.06 + (j * rise) / 7, start + 3.5 * j],
          [x + u, 2.3 + (j * rise) / 7, start + 3.5 * j],
          0.083,
          steel,
        )
    }
  }
}

// The low Jafféstraße entrance faces -X. The road sees the long +Z side
// and, through the bend, the taller Messedamm lobby at the opposite corner.
export function cityCube(b: Batch) {
  // Datum at the upper vehicle court. The arena lies another 6.6 m below it.
  b.box(-2.6, 0, 120, 82.6, -9, 7.44, window, foyer)
  b.box(61.3, 0, 8.4, 81.7, -4, 7.44, window, foyer)
  b.box(0, 0, 136.45, 91.5, 7.44, 19.94, 0x828e9e, fabric)
  b.box(0, 0, 136.48, 91.53, 7.23, 7.47, 0x333d45)
  b.box(0, 0, 136, 91.1, 7.06, 7.24, chalk)
  b.box(-34, 48.66, 68.4, 14.86, -8, 3.88, 0x938f86, concrete)
  b.box(33.6, 48.69, 67.1, 14.89, -4, 3.88, 0xa4998d, concrete)
  b.box(0, 0, 135.98, 91.16, 19.94, 20.17, 0x757e85)
  b.level = 1
  // The cut below the metallic band, and the long window set in its plinth.
  b.wall([-67.9, 56.18], [-0.6, 56.18], 0.77, 1.87, 0x3a4244, glass)
  b.wall([0.32, 56.22], [66.72, 56.22], 0.74, 1.84, 0x384848, glass)
  b.box(-65.42, -0.8, 5.8, 88.4, -0.17, 3.81, 0xa7a49d)
  b.wall([-68.389, -20], [-68.389, 41.8], 1.04, 2.12, 0x3d4748, glass)
  b.box(-65.37, -0.8, 5.84, 88.4, -0.49, -0.13, 0x343b3c)
  b.box(-65.4, -0.8, 6, 88.6, 3.78, 3.98, 0xe3dfd8)
  b.box(-0.55, 48.9, 135.54, 14.83, 3.86, 4.07, stone)
  b.box(-0.55, 56.21, 135.4, 0.22, 2.06, 2.22, 0x4e5053)
  b.box(-0.55, 56.19, 135.4, 0.15, 3.58, 3.76, 0x676563)
  b.box(-0.55, 42.47, 135.5, 0.4, 6.52, 6.88, 0x252c33)
  // Individual free-standing letters. The words identify locations only.
  letters(b, 'CITYCUBE BERLIN', 2.1, 0xf8f8f2, (x, y) => [-68.32, 16.33 + y, 26.8 + x], 0.14)
  letters(b, 'CITYCUBE BERLIN', 2.1, 0xf8f8f2, (x, y) => [50.4 + x, 16.33 + y, 45.84], 0.14)
  for (const z of [-39.4, -29.4, -19.4, -9.4, 0.6, 10.6, 20.6, 30.6, 40.6])
    b.box(-62.62, z, 0.33, 0.31, -7, 7.08, steel)
  for (let x = -62; x < 65; x += 6) b.box(x, 41.44, 0.22, 0.33, 3.72, 7.08, steel)
  b.level = 2
  // Closely spaced can lights under the cantilever. The soffit above them
  // remains continuous when they drop below the near draw range.
  for (let i = 0; i < 33; i++) {
    const x = -64 + i * 4
    b.box(x, 43.93, 0.36, 0.33, 6.99, 7.12, chalk, light)
    if (i > 21) b.box(x, -43.61, 0.36, 0.33, 6.99, 7.12, chalk, light)
  }
  for (let i = 0; i < 21; i++) b.box(-65.36, -39 + i * 4, 0.34, 0.34, 6.99, 7.12, chalk, light)
  for (let i = 0; i < 17; i++) {
    const u = i * 3.86 - 65.4
    b.box(u, 56.22, 0.1, 0.17, 0.72, 1.89, steel)
    b.box(u + 67, 56.24, 0.1, 0.17, 0.72, 1.89, steel)
  }
  for (const x of [-42, 19.7]) {
    b.box(x, -10, 11, 6, 20.1, 21.14, 0x686f74, silver)
    b.box(x, -10, 11.26, 6.28, 21.14, 21.31, 0xbcbebc)
  }
}

// hub27 is the first hall beside the curve. The ribbon windows wrap round
// the silver corner but stop well short of the blank exhibition hall.
export function hub(b: Batch) {
  const aluminium = 0xb9bec1
  b.box(0, -18, 49.65 * 2, 88, -2, 19.21, aluminium, silver)
  b.box(0, 43.52, 98.95, 35.9, 4.6, 19.19, window, glass)
  for (const [low, high] of [
    [4.64, 7.31],
    [9.78, 12.15],
    [14.5, 20.12],
  ]) {
    b.box(0, 44.69, 99.64, 37.31, low, high, aluminium, silver)
    b.box(0, 44.72, 99.72, 37.32, high, high + 0.11, steel)
  }
  b.box(-0.05, 46.6, 99.08, 27.75, -1.6, 4.6, 0x354c56, glass)
  b.box(-46.2, 44.58, 7.38, 37.56, -1, 20.1, aluminium, silver)
  b.box(49.48, 44.68, 0.74, 37.06, -0.6, 4.72, 0x6a7377)
  b.level = 1
  b.box(0.02, 61.25, 99.41, 4.08, 4.43, 4.66, chalk)
  // Corrugated service side, taller roll-up doors, rainwater gutters.
  b.box(-49.82, -17.8, 0.45, 88.6, -1.7, 1.06, 0x777770, concrete)
  b.box(-49.84, -17.8, 0.43, 88.5, 18.82, 19.32, 0x687177)
  for (const z of [-56, -35, -14, 7, 26]) {
    b.box(-49.83, z, 0.39, 0.29, -0.5, 18.83, 0x747a7c)
    if (z === 26) continue
    b.box(-49.99, z + 8.8, 0.57, 7.34, -1.27, 5.77, 0x444849)
    b.box(-50.31, z + 8.8, 0.23, 6.74, -1.27, 5.43, 0x75797c)
    b.box(-50.13, z + 15.2, 0.32, 2.56, -1.27, 2.46, 0x394b59)
    b.box(-50.83, z + 10.5, 2.1, 12.41, 5.89, 6.23, 0x90999c)
    b.box(-50.63, z + 10.5, 0.26, 6.26, 5.8, 5.9, chalk, light)
    for (let j = 0; j < 4; j++) b.box(-50.47, z + 8.8, 0.096, 6.73, j + 1, j + 1.12, steel)
  }
  gate(b)
  // Only the hall number, without its corporate emblem.
  b.box(39.14, 63.48, 10.5, 0.26, 15.24, 19.01, 0x646e76)
  letters(b, '27', 2.62, chalk, (x, y) => [39.1 + x, 15.81 + y, 63.69])
  for (let j = 0; j < 10; j++) {
    const x = -39.5 + j * 9.56
    b.box(x, 62.63, 0.43, 0.43, -1, 4.48, stone)
    b.box(x + 3.1, 62.75, 0.34, 0.3, 4.32, 4.45, chalk, light)
  }
  b.level = 2
  for (let i = 0; i < 39; i++) {
    const x = -41.95 + i * 2.35
    for (const y of [7.28, 12.12]) b.box(x, 61.58, 0.11, 0.33, y, y + 2.42, 0x303b40)
  }
}

// The two narrow gatehouses and their shared canopy at Tor 27.
function gate(b: Batch) {
  b.box(-72.3, 38.85, 21.08, 7.45, 4.63, 5.18, 0x4a626e)
  b.box(-72.3, 38.85, 21.22, 7.62, 5.18, 5.34, 0xd1d2c8)
  for (const x of [-80.96, -72.26]) {
    b.box(x, 38.86, 2.92, 6.36, -1.22, 1.12, 0x777b7b)
    b.box(x, 38.86, 2.92, 6.36, 1.12, 3.02, window, glass)
    b.box(x, 38.86, 2.96, 6.42, 3.02, 4.7, 0xbab9ad)
    b.box(x, 38.86, 3.17, 6.59, 3.15, 3.34, 0x484e52)
    b.box(x + 3.86, 39.12, 3.54, 0.32, 4.48, 4.7, chalk, light)
    b.box(x + 2, 43.02, 0.37, 0.45, -0.66, 1.03, 0xe49d2c)
    b.box(x + 3.95, 43.02, 4.34, 0.14, 0.8, 0.99, 0xf3ece2)
    for (const t of [2.44, 3.42, 4.42, 5.42]) b.box(x + t, 43.1, 0.4, 0.055, 0.8, 0.99, 0xa72a21)
  }
  b.box(-62.45, 38.85, 0.29, 5.9, -1.18, 4.69, steel)
  b.box(-77.13, 42.72, 3.4, 0.28, 3.87, 5.52, 0x1d4473)
  letters(b, '27', 1.06, chalk, (x, y) => [-77.13 + x, 4.16 + y, 42.94])
  b.box(-83.02, 38.87, 0.26, 4.6, 3.7, 5.63, 0x1d4473)
  letters(b, '27', 1.21, chalk, (x, y) => [-83.18, 4.07 + y, 38.87 + x])
  b.box(-72.3, 42.57, 22.26, 17.42, -0.8, 0.34, 0xa19e96, paving)
}
