import { azimuth, type Batch, type P, type Plan } from '../messe/geometry'
import type { Circuit } from '../world/course'
import type { XYZ } from '../world/path'
import { letters } from './letters'
import { banner, light, paving, concrete } from './material'

export const arena = { x: 1328.7, z: -1267.4, yaw: -0.654 }
const world = azimuth(arena.yaw, arena.x, arena.z)
const local = azimuth(-arena.yaw)
const steel = 0x4c5358,
  zinc = 0xb9bdbb
const masts: Plan[] = [
  [1129.44, -1339.78],
  [1132.65, -1331],
  [1139.14, -1312.43],
  [1142.24, -1303.05],
  [1144.91, -1294.09],
  [1148.43, -1284.47],
  [1151.46, -1274.97],
  [1155.46, -1265.71],
  [1159.22, -1256.45],
  [1163.89, -1247.79],
]

function flag(b: Batch, u: number, v: number, h: number, i: number) {
  const tones = [0x23529c, 0xeaecea, 0xd64633, 0x166c91, 0xf4eee2]
  b.beam([u, h - 0.64, v], [u, h + 10.18, v], 0.132, zinc)
  const p = azimuth(-0.85 + i * 0.033, u, v)
  b.beam([u, h + 9.97, v], p(1.69, h + 9.97, 0), 0.084, zinc)
  let along = 0
  for (let j = 0; j < 6; j++) {
    const x = j * 0.27 + 0.04,
      y = h + 5.23
    const z = (t: number) => 0.077 * Math.sin(t * 1.41 + i * 0.74)
    b.face(
      p(x, y, z(j)),
      p(x + 0.27, y, z(j + 1)),
      p(x + 0.27, h + 9.96, z(j + 1)),
      p(x, h + 9.96, z(j)),
      tones[i % tones.length],
      banner,
      along,
    )
    along += Math.hypot(0.27, z(j + 1) - z(j))
  }
  b.level = 2
  b.box(u, v, 0.29, 0.29, h - 0.48, h + 0.55, steel)
  b.box(u, v, 0.195, 0.195, h + 10.18, h + 10.32, 0xdad7cb)
  b.level = 1
}

function bench(b: Batch, u: number, v: number, h: number) {
  for (const s of [-1, 1]) b.box(u + s * 1.05, v, 0.36, 0.78, h - 0.38, h + 0.36, 0xc0bcb1)
  for (let j = -2; j <= 2; j++)
    b.box(u, v + j * 0.149, 2.88, 0.127, h + 0.36, h + 0.47, j % 2 ? 0x805740 : 0x9b7050)
}

export function rack(b: Batch, u: number, v: number, h: number) {
  for (const t of [-1, 1]) {
    b.beam([u, h - 0.25, v + t * 0.48], [u, h + 0.75, v + t * 0.48], 0.053, zinc)
    b.beam([u, h + 0.75, v + t * 0.48], [u, h + 0.85, v + t * 0.38], 0.053, zinc)
  }
  b.beam([u, h + 0.85, v - 0.38], [u, h + 0.85, v + 0.38], 0.053, zinc)
}

// Parked on the private approach, clear of the rideable road. A tapered
// shoulder, pillars and recessed wheels keep the cream silhouettes readable.
function taxi(b: Batch, u: number, v: number, h: number, estate: boolean) {
  const pose = azimuth(0.132, u, v)
  const p = (x: number, y: number, z: number) => pose(x, h + y, z)
  const cream = estate ? 0xe6d7b5 : 0xede0c1,
    rubber = 0x25262a
  const side = (s: number, x: number, y: number, w: number): P => p(x, y, s * w)
  const shell = [
    [-2.32, 0.33, 0.78],
    [-2.39, 0.69, 0.79],
    [-2.16, 0.85, 0.85],
    [-1.28, 0.94, 0.88],
    [-0.51, 1.44, 0.68],
    [-0.26, 1.52, 0.68],
    [estate ? 1.59 : 1.04, 1.5, 0.67],
    [estate ? 2.16 : 1.85, estate ? 1.09 : 1, 0.82],
    [2.28, 0.96, 0.83],
    [2.32, 0.34, 0.8],
  ] as const
  for (let i = 0; i < shell.length - 1; i++) {
    const [x, y, w] = shell[i],
      [a, d, r] = shell[i + 1]
    b.face(p(x, y, w), p(a, d, r), p(a, d, -r), p(x, y, -w), i === 3 || i === 6 ? 0x3e5059 : cream)
  }
  for (const s of [-1, 1]) {
    const line = shell.map(([x, y, w]) => side(s, x, y, w))
    for (let i = 1; i < line.length - 1; i++) b.face(line[0], line[i], line[i + 1], null, cream)
    const pane = (x: number, y: number) => p(x, y, s * (0.933 - (y - 0.94) * 0.364))
    b.face(pane(-1.15, 0.975), pane(0.22, 0.975), pane(0.22, 1.425), pane(-0.47, 1.425), 0x34434a)
    b.face(
      pane(0.33, 0.975),
      pane(estate ? 1.99 : 1.74, 0.975),
      pane(estate ? 1.54 : 0.99, 1.425),
      pane(0.33, 1.425),
      0x3b4b55,
    )
    b.beam(p(-2.39, 0.67, s * 0.48), p(-2.39, 0.67, s * 0.79), 0.139, 0xe7ebdf)
    b.beam(p(2.305, 0.78, s * 0.55), p(2.305, 0.78, s * 0.8), 0.16, 0xa42622)
    for (const x of [-1.52, 1.54]) {
      const rim = (angle: number, r: number, w: number) =>
        p(x + r * Math.cos(angle), 0.32 + r * Math.sin(angle), s * w)
      for (let j = 0; j < 10; j++) {
        const a = (j * Math.PI) / 5,
          d = a + Math.PI / 5
        b.face(
          rim(a, 0.344, 0.944),
          rim(d, 0.344, 0.944),
          rim(d, 0.344, 0.705),
          rim(a, 0.344, 0.705),
          rubber,
        )
        b.face(
          rim(a, 0.344, 0.944),
          rim(d, 0.344, 0.944),
          rim(d, 0.19, 0.944),
          rim(a, 0.19, 0.944),
          rubber,
        )
        b.face(rim(a, 0.19, 0.944), rim(d, 0.19, 0.944), p(x, 0.32, s * 0.944), null, 0x989d9e)
      }
    }
  }
  b.box(u, v, 0.29, 0.68, h + 1.49, h + 1.715, 0xffbb29, 0, 0.132)
}

export function forecourt(
  b: Batch,
  course: Circuit,
  ground: (x: number, z: number) => number,
  lamps: XYZ[],
) {
  const grade = (u: number, v: number) => {
    const [x, , z] = world(u, 0, v)
    return ground(x, z)
  }
  b.level = 1
  for (const [i, [x, z]] of masts.entries()) {
    const [u, , v] = local(x - arena.x, 0, z - arena.z)
    flag(b, u, v, ground(x, z), i)
  }
  for (const [u, v] of [
    [-71, 99],
    [-52, 126],
    [-39, 146],
    [21, 137],
    [105, 128],
    [136, 124],
    [169, 120],
    [204, 118],
    [231, 111],
  ]) {
    const [x, , z] = world(u, 0, v)
    const y = ground(x, z)
    b.beam([u, y - 0.7, v], [u, y + 6.01, v], 0.152, steel)
    b.box(u, v, 0.32, 0.32, y + 6, y + 6.32, 0xe4ddca, light)
    b.box(u, v, 0.43, 0.43, y + 6.32, y + 6.46, 0x33393f)
    lamps.push({ x, y: y + 6.16, z })
  }
  b.level = 2
  landing(b, grade, -39, 33, 78, 61, 6)
  // The upper plaza fans out to the curved inner edge of the Jafféstraße
  // sidewalk. The last row stops just short of its separate pavement mesh.
  landing(b, grade, -50, 121, 73, 51, 3, 0.5, (u) => 168.75 + 0.178 * u - 0.0017 * u * u)
  landing(b, grade, 85, 118, 69, 11, 3.8)
  landing(b, grade, 154, 118, 65, 13.4, 3.8)
  landing(b, grade, 245, 105, 11.4, 20.2, 3.2)
  square(b, grade)
  for (const u of [-31, 24]) for (const v of [60, 64, 78, 82]) bench(b, u, v, grade(u, v) + 0.09)
  for (const u of [-44, -38, -33, 14, 19]) bench(b, u, 141, grade(u, 141) + 0.1)
  for (let i = 0; i < 10; i++) {
    const u = 248.18 + (i % 2) * 4.66,
      v = 108.3 + Math.floor(i / 2) * 2.8
    rack(b, u, v, grade(u, v) + 0.1)
  }
  for (let j = 0; j < 22; j++) {
    const u = 85 + 3.01 * j,
      v = 120.51,
      y = grade(u, v)
    b.box(u, v, 0.16, 0.16, y - 0.37, y + 0.74, steel)
    b.box(u, v, 0.18, 0.18, y + 0.7, y + 0.81, zinc)
  }
  for (const [j, u] of [167, 173.3, 179.6, 186.1, 194.7, 201.1].entries()) {
    const v = 129.68 - 0.134 * (u - 158)
    const [x, , z] = world(u, 0, v)
    if (course.project({ x, z }).separation > 12) taxi(b, u, v, grade(u, v) + 0.1, j === 1 || j === 4)
  }
}

// A small, jointed entrance landing sampled independently of the road.
// The boundary skirt closes the exposed edges on sloping terrain.
export function landing(
  b: Batch,
  grade: (u: number, v: number) => number,
  x: number,
  z: number,
  width: number,
  depth: number,
  step: number,
  skirt = 0.5,
  end: (u: number) => number = () => z + depth,
) {
  const nx = Math.ceil(width / step),
    nz = Math.ceil(depth / step)
  const point = (i: number, j: number): P => {
    const u = x + (width * i) / nx,
      v = z + ((end(u) - z) * j) / nz
    return [u, grade(u, v) + 0.097, v]
  }
  const edge = (a: P, d: P) =>
    b.face([a[0], a[1] - skirt, a[2]], [d[0], d[1] - skirt, d[2]], d, a, 0x939187)
  const rows = Array.from({ length: nz + 1 }, (_, j) =>
    Array.from({ length: nx + 1 }, (_, i) => point(i, j)),
  )
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++)
      b.face(rows[j + 1][i], rows[j + 1][i + 1], rows[j][i + 1], rows[j][i], 0xb8b3a9, paving)
    edge(rows[j][0], rows[j + 1][0])
    edge(rows[j + 1][nx], rows[j][nx])
  }
  for (let i = 0; i < nx; i++) {
    edge(rows[0][i], rows[0][i + 1])
    edge(rows[nz][i + 1], rows[nz][i])
  }
}

function square(b: Batch, grade: (u: number, v: number) => number) {
  // Free-standing signs bracket the top of the amphitheatre stairs.
  for (const u of [-36.5, 13]) {
    const y = grade(u, 124) + 0.08
    b.box(u, 124, 2.23, 0.54, y - 0.49, y + 4.25, 0x263e52)
    b.box(u, 124.29, 1.96, 0.14, y + 3.99, y + 4.13, 0xece9df, light)
    b.box(u, 124.29, 1.98, 0.11, y + 0.95, y + 2.63, 0xbdc7cb)
    b.box(u, 124.36, 1.19, 0.07, y + 1.43, y + 2.12, 0x56718a)
    b.box(u + 0.28, 124.42, 0.73, 0.067, y + 1.23, y + 1.69, 0xb97158)
    letters(b, 'SÜD', 0.48, 0xf4f3ef, (x, h) => [u + x, y + 3.14 + h, 124.33])
  }
  for (const x of [-43, 16]) {
    for (const z of [128, 138]) {
      const h = grade(x, z)
      b.box(x, z, 7.88, 1.86, h - 0.46, h + 0.54, 0xb4afa6, concrete)
      b.box(x, z, 7.64, 1.64, h + 0.54, h + 0.62, 0x493f33)
      for (let j = 0; j < 44; j++) {
        const u = x + 3.46 * Math.sin(j * 2.39),
          v = z + 0.55 * Math.cos(j * 2.67)
        const height = 0.98 + 0.32 * Math.sin(j * 1.12)
        const colour = [0x74713b, 0x969253, 0x505927, 0x939353][j % 4]
        b.face(
          [u - 0.22, h + 0.61, v],
          [u + 0.21, h + 0.61, v],
          [u + 0.26, h + height, v + 0.11],
          null,
          colour,
        )
        b.face(
          [u, h + 0.61, v - 0.21],
          [u, h + 0.61, v + 0.26],
          [u - 0.12, h + height + 0.05, v],
          null,
          colour,
        )
      }
    }
  }
  for (const u of [-49, -12, 16]) {
    const y = grade(u, 121) + 0.1
    for (const h of [0.45, 0.94]) b.box(u, 121, 6.6, 0.077, y + h, y + h + 0.073, steel)
    for (let i = -2; i <= 2; i++) b.box(u + i * 1.6, 121, 0.076, 0.076, y - 0.5, y + 1.01, steel)
  }
}
