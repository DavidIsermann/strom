import { type Frame, type Harbour, type Point, white } from './geometry'
import { Skin } from './surfaces'

const tyre = 0x202327,
  trim = 0x31383c,
  steel = 0x879293,
  amber = 0xe6a13c,
  cream = 0xe5e5dc,
  red = 0xae3929,
  blue = 0x285281

// Centres relative to the 16.4 m combination. Parked trailers retain their
// king pin and landing gear, without the tractor and fifth wheel.
export const parking = [
  // station, offset, turn, curtain, tractor (0 = detached)
  [14074, -15.65, 1.57, blue, 0],
  [14080, -16.65, 1.57, cream, red],
  [14433, -14.5, 3.04, 0x366362, 0],
  [14967, -8.6, 0.02, 0x8e4736, cream],
  [15015.35, -16.78, Math.PI, blue, red],
  [15105, -19.45, Math.PI, 0x738a8d, 0],
  [15185, -16, 1.56, 0xa9563e, 0],
  [15325, -16.9, 1.68, cream, blue],
  [15687, 11.38, Math.PI, 0x345786, cream],
  [15727, 11.3, Math.PI, 0xd1cdc0, red],
  [16486, 9.7, 0.015, 0x284977, 0],
  [17232, -21.15, Math.PI + 0.013, 0xcacbc1, 0x2d6171],
  [17446.75, -16.55, Math.PI + 0.045, 0x276187, cream],
]

function axle(f: Frame, x: number, r: number) {
  const b = f.b
  b.level = 1
  f.box(x, r, 0, 0.24, 0.24, 1.99, trim)
  for (const s of [-1, 1]) {
    const y = r + f.floor(x, s) + 0.042
    const side = s * 1.235,
      inner = s * 0.856
    const centre = b.vertex(f.point(x, y, side), white, Skin.Wheel, 0.5, 0.5)
    let prev = 0
    for (let i = 0; i <= 12; i++) {
      const t = (i * Math.PI) / 6,
        dx = s * Math.cos(t),
        dy = Math.sin(t)
      const a = x + r * dx,
        c = y + r * dy
      const id = b.vertex(f.point(a, c, side), white, Skin.Wheel, 0.5 + 0.49 * dx, 0.5 + 0.49 * dy)
      if (i) {
        b.triangle(centre, prev, id)
        const u = x + r * s * Math.cos(t - Math.PI / 6),
          v = y + r * Math.sin(t - Math.PI / 6)
        f.face([u, v, side], [u, v, inner], [a, c, inner], [a, c, side], tyre)
      }
      prev = id
    }
    b.level = 2
    f.box(x - 0.55, y - 0.05, s * 1.02, 0.054, 0.62, 0.44, tyre)
    b.level = 1
  }
}

function tractor(f: Frame, paint: number) {
  const b = f.b
  b.level = 0
  f.box(5.5, 0.87, 0, 5.1, 0.4, 1.77, tyre)
  // The roof deflector, A pillars and bumper turn around the cab in
  // chamfered sections. Each pair of rings also closes both quarter panels.
  function ring(y: number, nose: number, half: number, rear: number): Point[] {
    return [
      [rear, y, half],
      [nose - 0.18, y, half],
      [nose, y, half - 0.16],
      [nose, y, 0.16 - half],
      [nose - 0.18, y, -half],
      [rear, y, -half],
    ]
  }
  const sill = ring(1, 8.23, 1.2, 5.53),
    waist = ring(1.95, 8.23, 1.2, 5.53)
  const visor = ring(3.12, 8.02, 1.165, 5.53),
    roof = ring(3.44, 7.88, 1.16, 5.53),
    spoiler = ring(3.84, 7.21, 1.11, 5.53)
  function panel(a: Point[], d: Point[], tint: number) {
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6
      f.face(a[i], a[j], d[j], d[i], tint, Skin.Solid, 0.84)
    }
  }
  panel(ring(0.45, 8.24, 1.21, 7.49), ring(1.03, 8.23, 1.2, 7.49), paint)
  panel(sill, waist, paint)
  panel(waist, visor, paint)
  panel(visor, roof, paint)
  panel(roof, spoiler, paint)
  f.face(spoiler[0], spoiler[1], spoiler[4], spoiler[5], paint)
  f.face(spoiler[1], spoiler[2], spoiler[3], spoiler[4], paint)
  f.face(
    [8.24, 1.97, 1.04],
    [8.24, 1.97, -1.04],
    [8.033, 3.105, -1.005],
    [8.033, 3.105, 1.005],
    white,
    Skin.Windscreen,
  )
  f.box(8.04, 3.11, 0, 0.24, 0.126, 2.24, trim)
  f.face(
    [8.26, 0.59, 0.78],
    [8.26, 0.59, -0.78],
    [8.26, 1.89, -0.94],
    [8.26, 1.89, 0.94],
    white,
    Skin.Grille,
  )
  f.box(8, 0.46, 0, 0.57, 0.15, 2.27, trim)
  b.level = 1
  for (const y of [1.32, 1.53, 1.82]) f.box(8.28, y, 0, 0.054, 0.04, 1.75, steel)
  f.box(8.325, 1.68, 0, 0.057, 0.127, 0.234, 0xb5b7ab)
  f.box(8.34, 0.71, 0, 0.055, 0.12, 0.54, cream)
  for (const s of [-1, 1]) {
    const z = s * 1.214
    const p: Point = [6.29, 1.99, z],
      q: Point = [8.02, 1.99, z],
      r: Point = [7.82, 3.047, s * 1.179],
      t: Point = [6.29, 3.047, s * 1.179]
    if (s > 0) f.face(p, q, r, t, white, Skin.Side)
    else f.face(q, p, t, r, white, Skin.Side)
    f.box(6.76, 1.108, s * 1.16, 1.35, 0.122, 0.16, trim)
    f.box(6.06, 0.799, s * 1.16, 0.144, 0.58, 0.16, trim)
    f.box(7.46, 0.799, s * 1.16, 0.144, 0.58, 0.16, trim)
    f.box(7.69, 3.29, s * 1.159, 0.131, 0.065, 0.028, 0xf6d9a8)
    f.box(8.27, 0.89, s * 1.02, 0.053, 0.27, 0.325, tyre)
    f.box(8.31, 0.895, s * 1.02, 0.046, 0.16, 0.29, 0xffefd0)
    f.box(8.34, 0.78, s * 1.02, 0.038, 0.045, 0.29, amber)
    f.box(7.87, 2.56, s * 1.47, 0.19, 0.61, 0.29, trim)
    f.box(7.8, 2.87, s * 1.36, 0.096, 0.092, 0.52, trim)
    f.box(4.95, 0.75, s * 0.99, 1.47, 0.74, 0.46, steel)
    b.level = 2
    f.box(6.42, 1.72, z, 0.27, 0.077, 0.061, tyre)
    f.box(6.236, 2.11, s * 1.195, 0.021, 1.98, 0.063, trim)
    f.box(7.91, 2.29, s * 1.45, 0.165, 0.072, 0.46, trim)
    f.box(7.75, 2.54, s * 1.47, 0.06, 0.49, 0.21, 0x67767e)
    f.box(5.85, 2.79, s * 1.179, 0.093, 1.14, 0.043, trim)
    f.box(5.24, 0.75, s * 1.23, 0.073, 0.74, 0.041, trim)
    for (const h of [0.48, 0.72, 0.96]) f.box(7.68, h, s * 1.15, 0.48, 0.073, 0.16, steel)
    b.level = 1
  }
  axle(f, 3.31, 0.518)
  axle(f, 6.8, 0.518)
}

function semitrailer(f: Frame, paint: number, cab: number) {
  const b = f.b
  f.y += 0.045
  f.box(-1.48, 1.08, 0, 13.43, 0.275, 2.42, trim)
  f.box(-1.48, 2.58, 0, 13.46, 2.74, 2.49, paint, Skin.Curtain, Skin.Ribbed)
  f.box(-1.48, 3.956, 0, 13.5, 0.069, 2.52, 0xc9ceca)
  f.wall(-8.224, -1.23, -8.224, 1.23, 1.23, 3.94, white, Skin.Back)
  if (cab) tractor(f, cab)
  for (const x of [-6.91, -5.61, -4.31]) axle(f, x, 0.478)
  b.level = 1
  f.box(-8.1, 0.53, 0, 0.156, 0.16, 2.38, steel)
  f.box(-8.22, 0.92, 0, 0.14, 0.12, 0.53, cream)
  for (const s of [-1, 1]) {
    const z = 1.233 * s
    f.box(-8.19, 0.86, s * 0.94, 0.1, 0.23, 0.47, tyre)
    f.box(-8.264, 0.86, s * 0.95, 0.075, 0.16, 0.32, 0xc02e24)
    f.box(-8.27, 0.86, s * 1.15, 0.068, 0.158, 0.095, amber)
    f.box(-1.42, 0.755, s * 1.12, 4.18, 0.117, 0.103, steel)
    f.box(-1.42, 0.51, s * 1.12, 4.18, 0.117, 0.103, steel)
    const foot = cab ? 0.35 : f.floor(1.56, s * 0.88) + 0.06
    f.box(1.56, (1 + foot) / 2, s * 0.88, 0.18, 1 - foot, 0.18, trim)
    f.box(1.56, foot, s * 0.88, 0.35, 0.095, 0.34, steel)
    b.level = 2
    for (const x of [-8.19, 5.23]) f.box(x, 2.575, z, 0.086, 2.83, 0.08, steel)
    for (const x of [-7.88, -5, -2, 1, 4.87]) f.box(x, 1.13, z, 0.16, 0.064, 0.071, amber)
    for (const x of [-3, 0.12]) f.box(x, 0.77, 1.07 * s, 0.09, 0.63, 0.089, trim)
    f.box(-8, 0.72, s * 0.78, 0.1, 0.48, 0.105, trim)
    b.level = 1
  }
}

export function freight(site: Harbour) {
  for (const [s, r, a, paint, cab] of parking) semitrailer(site.at(s, r, a), paint, cab)
}
