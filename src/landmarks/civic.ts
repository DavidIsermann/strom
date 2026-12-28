import { brick, framed, glass, lit, radial, TAU, warm, type Finish, type Masonry } from './geometry'

const copper = 0x73968c
const bronze = 0x434849
const smoked = glass(0x30414d)
const coping = 0xd5c8b3

export function tonhalle(b: Masonry) {
  const klinker = brick(0x91553e)
  const pier = brick(0x814634)
  const dark = 0x493733
  b.box(0, -6, 0, 76, 8.64, 68, 0xa39b8e)
  b.box(0, 2.64, 0, 74, 7.4, 67, dark)
  b.box(0, 10.04, 0, 76.49, .49, 68.32, klinker)
  for (let side = 0; side < 4; side++) {
    const a = side * TAU/4
    const r = side % 2 ? 33.55 : 37.08
    const count = side % 2 ? 19 : 17
    for (let j = 0; j < count; j++) {
      const t = (j - (count - 1) / 2) * 3.96
      if (side === 3 && Math.abs(t) < 7) continue
      const pool = .24 + .16 * Math.cos(t*.32 + a)
      b.panel(radial(0, 6.22, 0, a, r, t), a, 2.42, 6.61, warm(smoked, ([,y]) => y > 6 ? pool : .04))
      b.box(...radial(0, 2.33, 0, a, r, t - 1.98), 2.04, 8.77, 1.38, pier, a)
      b.tier = 1
      if (side === 2) {
        b.panel(radial(0, 1.58, 0, a, r + 1.01, t), a, 1.97, .87, smoked)
        b.box(...radial(0, 2.48, 0, a, r + .83, t), .91, .21, 3.81, coping, a)
      }
      for (let k = 0; k < 4; k++)
        b.panel(radial(0, 4.14 + k * 1.38, 0, a, r + .035, t), a, 2.57, .15, bronze)
      b.tier = 0
    }
  }
  for (const s of [-1, 1]) {
    b.box(s * 36.44, .03, -33, 9.43, 11.56, 9, klinker)
    b.box(s * 36.44, 11.57, -33, 9.74, .24, 9.38, bronze)
    b.box(s * 36.44, 0, 32, 5.4, 11.12, 4.9, klinker)
  }
  // Square podium, expressionist brick drum, then the former planetarium.
  b.drum(0, 0, 8.64, 19.64, 23.72, klinker, 64)
  b.drum(0, 0, 19.64, 20.09, 24.01, dark, 64)
  b.drum(0, 0, 20.09, 20.61, 23.94, klinker, 64)
  for (let j = 0; j < 48; j++) {
    const a = j * TAU/48
    const at = (y: number, t: number) => radial(0, y, 0, a, 23.76, t)
    const upper = warm(smoked, ([,y]) => (.09 + .052 * Math.cos(6*a)) * (y > 15 ? 1 : .28))
    b.panel(at(13.6, 0), a, 1.76, 6.14, upper)
    b.tri(at(16.66, -.88), at(17.59, 0), at(16.66, .88), upper)
    b.box(...radial(0, 9.98, 0, a + TAU/96, 23.85), .96, 8.71, .89, pier, a + TAU/96)
    b.tier = 1
    for (let k = 0; k < 5; k++) b.panel(radial(0, 11.43 + k, 0, a, 23.83), a, 1.8, .1, bronze)
    b.tier = 0
  }
  // Low spherical cap of radius 24.44 m, 40 m across at the springing.
  const profile = (j: number) => {
    const a = .958 * (1 - j / 10)
    return [24.44 * Math.sin(a), 30.98 - 24.44 * (1 - Math.cos(a))]
  }
  for (let j = 0; j < 10; j++) {
    const [r, y] = profile(j), [rt, top] = profile(j + 1)
    b.ring(0, 0, y, r, top, Math.max(.15, rt), copper, 64)
    b.tier = 1
    for (let k = 0; k < 32; k++) {
      const a = TAU * k / 32
      b.beam(radial(0, y + .041, 0, a, r), radial(0, top + .041, 0, a, rt), .098, 0x3e635c)
    }
    b.tier = 0
  }
  b.drum(0, 0, 30.93, 31.32, .54, bronze, 12)
  b.drum(0, 0, 31.32, 32.17, .082, bronze, 8)
  // North portal facing the Ehrenhof. Steps meet the landing at door height.
  const front = -TAU/4
  b.box(0, 0, -35, 17.14, 1.24, 4, 0x988b7e)
  b.box(0, 1.24, -34.51, 15.75, 8.88, 2.18, klinker)
  b.box(0, 5.34, -36.19, 16.1, .49, 2.88, dark)
  b.box(0, 5.82, -36.19, 16.24, .12, 2.97, copper)
  for (const x of [-6.97, -2.37, 2.37, 6.97]) b.box(x, 1.24, -35.99, .73, 9.53, 1.69, pier)
  for (const x of [-4.7, 0, 4.7]) {
    b.panel([x, 2.97, -35.63], front, 3.82, 3.46, warm(framed(0x273440), .68))
    b.panel([x, 4.98, -35.64], front, 3.82, .46, lit(0xb78a58))
    b.panel([x, 7.79, -35.64], front, 3.81, 3.53, warm(framed(0x344653), .37))
    b.tier = 1
    for (const s of [-1, 1]) b.box(x + s * .21, 2.29, -35.71, .05, .64, .06, 0xc49961)
    b.box(x, 7.71, -35.67, 3.86, .16, .15, bronze)
    b.tier = 0
  }
  for (let i = 0; i < 6; i++)
    b.box(0, 0, -37.21 - i * .65, 18, 1.23 - i * .2, .68, 0xb6ab9a)
}
