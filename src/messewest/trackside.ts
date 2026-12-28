import type { Batch } from '../messe/geometry'
import { letters } from './letters'
import { glass, light } from './material'

const blue = 0x324766,
  concrete = 0xc6c3ba,
  pale = 0xe0dfd6

// North portal of the footbridge. The south ticket hall belongs to the city.
// Leave the rail corridor open: all supports land on the centre platform.
export function station(b: Batch) {
  const grey = 0x8e989b
  b.box(0, 27.34, 7.38, 54.68, -0.65, 0.12, blue)
  b.box(0, 27.34, 7.18, 54.68, 0.12, 3.84, 0x527077, glass)
  b.box(0, 27.37, 7.45, 54.74, 0.22, 1.09, grey)
  b.box(0, 27.3, 7.86, 55.01, 3.84, 4.09, 0x7d8988)
  b.box(-5.96, 33.42, 4.54, 29.52, -0.65, 0.11, blue)
  b.box(-5.88, 33.42, 4.53, 29.52, 0.11, 3.33, 0x688080, glass)
  b.box(-5.88, 33.42, 4.94, 29.81, 3.33, 3.62, grey)
  b.box(5.55, 34, 3.41, 4.15, -10, 7.58, 0x3e5257, glass)
  b.box(5.55, 34, 3.86, 4.62, 7.58, 7.92, blue)
  b.beam([5.55, 7.92, 34], [5.55, 10.43, 34], 0.12, grey)
  b.box(-4, 34, 2, 7, -10, -0.62, concrete)
  b.box(0, 2.87, 7.82, 5.85, -1.23, 0.1, concrete)
  b.level = 1
  // Recessed entrance, low wing walls and a floating zinc canopy.
  b.box(0, 0.61, 8.38, 4.11, 3.42, 3.78, blue)
  b.box(0, 0.61, 8.58, 4.24, 3.78, 3.92, 0xb8c1be)
  b.box(0, -0.24, 7.23, 0.66, -0.13, 3.42, 0x303d43)
  b.wall([2.24, -0.595], [-2.24, -0.595], 0.06, 2.5, 0x283336, glass)
  for (const x of [-1.12, 0, 1.12]) b.box(x, -0.64, 0.075, 0.096, 0.06, 2.52, blue)
  for (const y of [1.01, 1.18]) b.box(0, -0.7, 4.36, 0.035, y, y + 0.036, pale)
  b.box(0, -0.69, 4.52, 0.11, 0.14, 0.33, grey)
  b.box(0, -0.658, 6.97, 0.23, 2.51, 3.41, 0x183258)
  letters(b, 'MESSE SÜD', 0.424, 0xf3efe4, (x, y) => [-x, 2.7 + y, -0.8], 0.145)
  for (const s of [-1, 1]) {
    b.box(s * 3.55, -0.33, 0.34, 1.57, -1, 3.42, grey)
    b.box(s * 2.83, -0.59, 1.12, 0.15, -0.3, 2.49, 0x67848c, glass)
    b.box(s * 1.36, -0.76, 1.83, 0.21, 2.413, 2.5, pale, light)
    b.box(s * 2.23, -0.76, 0.11, 0.21, -0.23, 2.48, grey)
    b.box(s * 3.66, 27.34, 0.18, 54.72, 3.4, 3.74, blue)
    b.box(s * 3.67, 27.34, 0.16, 54.72, 0.92, 1.14, blue)
    b.box(s * 3.67, 27.34, 0.16, 54.72, 2.8, 2.89, grey)
    b.box(s * 3.98, 2.64, 0.59, 6.22, -0.42, 3.81, 0x738281)
    b.box(s * 4.31, 2.73, 0.11, 5.53, 1.59, 2.96, 0x3e5659, glass)
    b.box(s * 4.45, 2.73, 0.28, 6.21, 3.67, 3.86, blue)
    b.box(s * 4.42, 1.49, 0.18, 4.05, 2.96, 3.73, 0x193459)
    letters(b, 'MESSE SÜD', 0.31, 0xf5f2e7, (x, y) => [s * 4.54, 3.17 + y, 1.49 - s * x])
    for (let i = 0; i <= 26; i++) {
      const z = 0.41 + 2.068 * i
      b.box(s * 3.62, z, 0.123, 0.127, 1.06, 3.62, blue)
      if (s === -1 && z > 18.6 && z < 48.22) b.box(-8.14, z, 0.133, 0.132, 0.11, 3.4, blue)
    }
    for (const j of [-1, 1]) b.box(5.55 + s * 1.7, 34 + j * 2.05, 0.23, 0.26, -9.6, 7.65, blue)
  }
  b.level = 2
  stationDetails(b)
  for (const y of [-3.32, -0.28, 3.78, 6.26]) b.box(5.55, 34, 3.64, 4.41, y, y + 0.23, blue)
  for (let j = 0; j < 4; j++) b.box(0, -0.16 - j * 0.36, 6.3, 0.362, -0.73, 0.14 - j * 0.093, 0xaaa89f)
  for (const s of [-1, 1]) {
    b.beam([s * 2, 0.88, -2.1], [s * 2, 1.17, -0.25], 0.055, grey)
    b.beam([s * 2, -0.38, -2.1], [s * 2, 0.88, -2.1], 0.055, grey)
    b.beam([s * 2, -0.15, -0.25], [s * 2, 1.17, -0.25], 0.055, grey)
  }
}

function stationDetails(b: Batch) {
  // Retaining rails flank the footbridge. Keep the centre clear for entry.
  for (const side of [-1, 1]) {
    const x = side * 9.4
    b.box(x, 0.45, 10.48, 0.46, -2.7, 0.26, 0xa6a499)
    for (const y of [0.65, 1.17]) b.box(x, 0.45, 10.3, 0.085, y, y + 0.078, blue)
    for (let i = 0; i < 9; i++) b.box(x + (i - 4) * 1.272, 0.45, 0.07, 0.07, 0.17, 1.22, blue)
    for (let i = 0; i < 8; i++) b.box(side * 3.806, 6.3 + i * 1.35, 0.17, 0.23, 1.12, 3.49, 0x4f6168)
  }
  // Wayfinding and timetable case on the landing.
  b.box(-6.48, -1.72, 0.23, 1.83, -0.2, 2.57, blue)
  b.box(-6.62, -1.72, 0.08, 1.64, 0.83, 2.21, 0xc6ceca)
  b.box(-6.68, -1.72, 0.07, 1.68, 2.21, 2.44, pale, light)
  for (let i = 0; i < 6; i++)
    b.box(-6.69, -1.72, 0.025, 1.42, 1.01 + i * 0.18, 1.046 + i * 0.18, i % 2 ? 0x355b80 : 0x788087)
}
