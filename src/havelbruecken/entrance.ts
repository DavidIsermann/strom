import type { Section } from '../world/path'
import { cross, pos, shift, sides, type Batch, type Site } from './model'

// Short hand-drawn strokes in a 3 × 5 grid. No canvas or external font atlas.
const strokes: Record<string, string> = {
  H: 'ag ci df',
  E: 'cagi df',
  R: 'gabcfed ei',
  S: 'cadfig',
  T: 'ac bh',
  A: 'gdabcfi df',
  M: 'gaeci',
  U: 'agic',
  D: 'gabfihg',
  Ü: 'agic',
  ' ': '',
}
export function letters(g: Batch, f: Section, text: string, h: number, paint: number) {
  const step = h * 0.877
  for (let i = 0; i < text.length; i++) {
    const center = shift(f, ((text.length - 1) / 2 - i) * step)
    const p = (s: string) => {
      const j = s.charCodeAt(0) - 97
      return pos(center, 0, (1 - Math.floor(j / 3)) * h * 0.47, (1 - (j % 3)) * h * 0.286)
    }
    for (const stroke of strokes[text[i]].split(' ')) {
      for (let j = 1; j < stroke.length; j++)
        g.bar(p(stroke[j - 1]), p(stroke[j]), h * 0.094, h * 0.123, paint)
    }
    if (text[i] === 'Ü')
      for (const k of sides)
        g.block(shift(center, k * h * 0.15), 0, h * 0.64, h * 0.13, h * 0.094, h * 0.13, paint)
  }
}

const frame = 0x343d46,
  slate = 0x515663,
  glass = 0x486171,
  stone = 0xb6a082,
  stucco = 0xe0cba6,
  trim = 0xf5ebd4

function clockTower(site: Site, f: Section) {
  const { core, detail, fine } = site
  const p = (h: number) => pos(f, 0, h)
  core.tube(p(-0.27), p(14.03), 2.08, 0x354752, 12)
  for (const [h, r] of [
    [0.15, 2.24],
    [4.43, 2.2],
    [11.52, 2.15],
    [13.93, 2.31],
  ])
    core.tube(p(h), p(h + 0.2), r, frame, 12)
  for (let i = 0; i < 12; i++) {
    const a = (2 * Math.PI * i) / 12
    const front = { ...f, dx: Math.cos(a), dz: Math.sin(a) }
    detail.block(shift(front, 0.52), -2.068, 7, 0.097, 0.171, 13.8, frame)
    for (let j = 0; j < 7; j++) {
      const window = () => detail.block(front, -2.015, 1.3 + 1.79 * j, 0.935, 0.063, 1.66, glass)
      if ((j + 2 * i) % 5 === 0) detail.light.use('cabin', window)
      else window()
    }
    if (i === 0 || i === 9) {
      const dial = shift(front, 0, -2.15, 12.58)
      detail.tube(pos(dial, 0.21), pos(dial, -0.105), 1.06, frame, 28)
      detail.light.use('cabin', () =>
        detail.tube(pos(dial, -0.109), pos(dial, -0.163), 0.934, 0xf5e7cc, 28),
      )
      const q = (n: number, r: number) =>
        pos(dial, -0.185, r * Math.cos((n * Math.PI) / 6), -r * Math.sin((n * Math.PI) / 6))
      for (let j = 0; j < 12; j++) fine.bar(q(j, 0.76), q(j, 0.887), 0.055, 0.052, frame)
      for (const [n, r] of [
        [10.17, 0.54],
        [2, 0.75],
      ])
        detail.bar(q(0, 0), q(n, r), 0.058, 0.084, frame)
    }
    const a0 = pos(front, -2.295, 14.04)
    const a1 = pos(front, -1.522, 16.7)
    detail.bar(a0, a1, 0.072, 0.077, frame)
    fine.bar(pos(front, -0.7, 16.88), pos(front, -0.72, 17.69), 0.04, 0.046, frame)
    fine.bar(pos(front, -0.72, 17.69), pos(front, -0.18, 18.42), 0.037, 0.038, frame)
  }
  core.tube(p(14.05), p(16.65), 2.333, slate, 12, 1.53)
  core.tube(p(16.62), p(16.97), 1.55, frame, 12, 0.73)
  detail.tube(p(17.66), p(17.74), 0.74, frame, 12)
  detail.tube(p(18.22), p(18.83), 0.2, 0x625e4f, 10, 0.37)
  detail.tube(p(18.8), p(19.25), 0.37, 0x625e4f, 10, 0.1)
  detail.tube(p(19.23), p(20.24), 0.057, frame, 6, 0.027)
}

function portal(site: Site, f: Section) {
  const { core, detail, fine } = site
  for (const x of [-5.4, -3.33, -1.13, 1.13, 3.33, 5.4]) {
    const a = shift(f, x)
    core.block(a, -0.087, 4.27, 0.352, 0.267, 8.52, stucco)
    detail.block(a, -0.13, 8.23, 0.544, 0.39, 0.18, trim)
    detail.block(a, -0.13, 0.49, 0.5, 0.38, 0.99, stone)
  }
  for (const x of [-2.26, 0, 2.26]) {
    const a = shift(f, x)
    core.block(a, -0.066, 3.58, 1.84, 0.12, 7.17, frame)
    for (const k of sides) {
      const col = shift(a, k * 0.421)
      detail.light.use('cabin', () => detail.block(col, -0.143, 5.08, 0.777, 0.076, 3.62, glass))
      detail.block(col, -0.143, 1.54, 0.76, 0.072, 2.39, 0x2c363c)
      for (const h of [0.46, 1.02, 2.65, 4.07, 5.7, 6.52])
        fine.block(col, -0.197, h, 0.81, 0.047, 0.048, frame)
      fine.block(shift(a, 0.163 * k), -0.212, 1.3, 0.04, 0.075, 0.395, 0xb0a689)
    }
    for (let i = 0; i < 12; i++) {
      const ring = (j: number) =>
        pos(a, -0.196, 6.46 + 0.514 * Math.sin((j * Math.PI) / 6), 0.514 * Math.cos((j * Math.PI) / 6))
      fine.bar(ring(i), ring(i + 1), 0.059, 0.045, frame)
    }
  }
  core.block(f, -0.68, 3.04, 8.77, 1.69, 0.197, frame)
  for (const k of sides) {
    detail.block(shift(f, k * 3.43), -1.42, 1.54, 0.088, 0.106, 3.01, frame)
    detail.block(shift(f, k * 4.44), -0.11, 3.07, 1.22, 0.13, 4.68, glass)
  }
  // Curved front gable in a series of small vertical slices.
  const contour = [
    [-4.36, 8.65],
    [-3.67, 9.3],
    [-3.21, 10.48],
    [-2.85, 10.95],
    [0, 12.23],
    [2.85, 10.95],
    [3.21, 10.48],
    [3.67, 9.3],
    [4.36, 8.65],
  ]
  for (let i = 1; i < contour.length; i++) {
    const [xa, ha] = contour[i - 1],
      [xb, hb] = contour[i]
    const profile = (x: number, y: number) => [
      pos(f, -0.61, y, x),
      pos(f, 2.67, y, x),
      pos(f, 2.67, 8.37, x),
      pos(f, -0.61, 8.37, x),
    ]
    core.sweep(profile(xa, ha), profile(xb, hb), stucco)
    detail.bar(pos(f, -0.64, ha, xa), pos(f, -0.64, hb, xb), 0.29, 0.138, trim)
  }
  for (let i = -3; i <= 3; i++) {
    const h = 1.36 - i * i * 0.107
    detail.block(shift(f, i * 0.584), -0.658, 9.673 + h * 0.5, 0.515, 0.105, h, glass)
  }
  detail.block(f, -0.621, 8.54, 8.82, 0.24, 0.167, trim)
  letters(detail, shift(f, 0, -0.695, 9.126), 'HEERSTRASSE', 0.636, frame)
  for (const x of [-3.32, -1.13, 1.13, 3.32]) {
    const lamp = shift(f, x)
    detail.block(lamp, -0.39, 2.53, 0.152, 0.27, 0.68, frame)
    detail.light.use('head', () => detail.block(lamp, -0.53, 2.55, 0.118, 0.089, 0.51, 0xffefd2))
  }
  // Small S-Bahn roundel above the doors.
  const roundel = shift(f, 0, -1.39, 3.82)
  detail.tube(pos(roundel, 0.09), pos(roundel, -0.11), 0.573, 0x128764, 24)
  detail.light.use('cabin', () => letters(detail, shift(roundel, 0, -0.15), 'S', 0.75, 0xffffff))
}

export function entrance(site: Site) {
  const { core, detail } = site
  const f = shift(site.center, -8.84, 6.41)
  core.block(f, 5.52, 4.11, 14.81, 11.06, 8.55, stucco)
  core.block(f, 5.52, 0.83, 14.96, 11.2, 1.83, stone)
  for (const h of [1.73, 7.79, 8.27, 8.53]) detail.block(f, 5.52, h, 15.2, 11.54, 0.134, trim)
  // The roof is hipped in both directions. The hall sits above track 1.
  const roof = (h: number, w: number, d: number) => [
    pos(f, 5.52 - d, h, -w),
    pos(f, 5.52 + d, h, -w),
    pos(f, 5.52 + d, h, w),
    pos(f, 5.52 - d, h, w),
  ]
  core.sweep(roof(8.52, 7.72, 6.01), roof(11.04, 6.89, 5.12), slate, false)
  core.sweep(roof(11.04, 6.89, 5.12), roof(13.55, 3.32, 1.16), 0x656976)
  for (const k of sides) {
    for (let i = 0; i < 4; i++) {
      const side = shift(cross(f), 1.68 + 2.63 * i, -7.42 * k)
      detail.block(side, 0, 4.51, 1.65, 0.112, 4.69, glass)
      for (const h of [3.1, 5.37, 6.92]) detail.block(side, 0, h, 1.69, 0.147, 0.089, trim)
      detail.block(side, 0, 4.51, 0.092, 0.146, 4.71, trim)
    }
  }
  core.block(f, 7.14, -0.38, 15.72, 17.52, 0.66, 0x828480)
  // Two dormers and raised seams break up the lead-grey mansard.
  for (const k of sides) {
    const dormer = shift(f, k * 5.25)
    core.block(dormer, -0.284, 9.43, 1.68, 0.67, 1.58, slate)
    detail.block(dormer, -0.633, 9.42, 1.39, 0.092, 1.26, glass)
    detail.block(dormer, -0.707, 9.42, 0.067, 0.067, 1.28, frame)
    detail.block(dormer, -0.47, 10.26, 1.87, 0.88, 0.103, frame)
    for (let i = 0; i < 7; i++) {
      const a = pos(f, 5.52 + k * 6.02, 8.52, (i - 3) * 2.28)
      const b = pos(f, 5.52 + k * 5.13, 11.04, (i - 3) * 2.06)
      detail.bar(a, b, 0.055, 0.05, frame)
    }
  }
  const wing = shift(f, 6.29, 11.58)
  const rear = { ...wing, dx: 0.821, dz: 0.571 }
  core.block(rear, 0, 2.16, 16.29, 9.72, 4.72, stone)
  core.block(rear, 0, 4.87, 16.75, 10.21, 0.89, slate)
  for (let j = 0; j < 6; j++)
    detail.block(shift(rear, -6.5 + j * 2.6), -4.91, 2.34, 1.88, 0.124, 2.56, glass)
  portal(site, f)
  clockTower(site, shift(f, -7.88, 2.1))
}
