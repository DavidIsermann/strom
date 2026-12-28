import { type Frame, type Plan, type Yard, white } from './geometry'
import { Tile } from './paint'
import { stack } from './terminal'

const rubber = 0x202327,
  steel = 0x636b6e,
  ivory = 0xe6e5d9,
  navy = 0x295880,
  red = 0xb53f2b,
  amber = 0xec9e3b
function truck(f: Frame, cab: number, box: number, tank = false) {
  f.lod(2)
  f.box(0, 1.05, 0, 15.95, 0.42, 2.2, rubber)
  f.box(6.6, 1.33, 0, 2.88, 1.49, 2.33, cab)
  f.box(6.43, 2.68, 0, 2.46, 1.49, 2.39, cab)
  f.box(6.32, 3.54, 0, 2.36, 0.3, 2.33, cab)
  f.box(6.63, 3.31, 0, 2.65, 0.17, 2.48, rubber)
  f.box(7.87, 1.28, 0, 0.51, 1.44, 2.49, cab)
  f.quad(
    [8.08, 2, 1.18],
    [8.08, 2, -1.18],
    [7.76, 3.28, -1.18],
    [7.76, 3.28, 1.18],
    white,
    Tile.Windscreen,
  )
  f.box(7.96, 0.79, 0, 0.49, 0.42, 2.51, rubber)
  f.wall([8.16, 0.85], [8.16, -0.85], 0.86, 1.94, white, Tile.Grille)
  f.box(8.23, 0.76, 0, 0.06, 0.12, 0.55, ivory)
  if (tank) {
    f.beam([-8.1, 2.55, 0], [4.72, 2.55, 0], 1.29, ivory, 12)
    f.box(-1.69, 2.55, 0, 12.65, 0.23, 2.56, red)
    f.box(-1.69, 3.86, 0, 12.9, 0.12, 0.65, steel)
    for (const x of [-8.11, 4.72]) f.box(x, 2.55, 0, 0.22, 2.27, 2.27, steel, Tile.Metal)
  } else {
    f.box(-1.64, 2.63, 0, 12.9, 2.7, 2.5, box, Tile.Container, Tile.Doors)
  }
  for (const x of [-6.9, -5.64, -4.38, 2.55, 6.52]) {
    f.beam([x, 0.51, -1.19], [x, 0.51, 1.19], 0.54, rubber, 8)
    for (const s of [-1, 1])
      f.wall([x - 0.53 * s, 1.2 * s], [x + 0.53 * s, 1.2 * s], -0.02, 1.04, white, Tile.Wheel)
  }
  for (const s of [-1, 1]) {
    const back = 6.13,
      front = 8.05
    const a = s > 0 ? back : front,
      b = s > 0 ? front : back
    f.quad(
      [a, 2.03, 1.21 * s],
      [b, 2.03, 1.21 * s],
      [b - (s > 0 ? 0.31 : 0), 3.22, 1.21 * s],
      [a - (s < 0 ? 0.31 : 0), 3.22, 1.21 * s],
      white,
      Tile.Side,
    )
    f.box(8.21, 0.88, 1.04 * s, 0.1, 0.25, 0.35, 0xffefbf)
    f.box(-8.04, 0.91, 0.94 * s, 0.23, 0.22, 0.33, 0xea3531)
    f.lod(3)
    f.box(6.58, 1.16, 1.19 * s, 1.39, 0.14, 0.12, rubber)
    f.box(6.33, 1.71, 1.19 * s, 0.25, 0.08, 0.08, rubber)
    f.box(7.65, 0.58, 1.12 * s, 0.6, 0.11, 0.21, steel)
    f.box(7.65, 0.81, 1.22 * s, 0.6, 0.084, 0.11, steel)
    f.box(7.87, 2.52, 1.45 * s, 0.2, 0.52, 0.33, rubber)
    f.box(7.8, 2.86, 1.34 * s, 0.11, 0.08, 0.54, rubber)
    f.box(-1.57, 0.82, 1.12 * s, 4.6, 0.59, 0.19, steel, Tile.Metal)
    for (const x of [-7, -3, 1, 4]) f.box(x, 1.22, 1.25 * s, 0.23, 0.084, 0.06, amber)
    f.lod(2)
  }
}

function shunter(f: Frame) {
  f.lod(1).box(0, 1.12, 0, 11.8, 0.82, 3.05, rubber)
  f.box(0, 1.62, 0, 12, 0.32, 3.11, red)
  f.box(-2.87, 2.51, 0, 5.57, 1.75, 2.08, red)
  f.box(0.92, 2.9, 0, 2.65, 2.69, 2.91, red)
  f.box(0.92, 3.56, 0, 2.72, 1.07, 2.96, white, Tile.Glass)
  f.box(0.92, 4.33, 0, 3.05, 0.19, 3.16, ivory)
  f.box(3.79, 2.39, 0, 2.92, 1.56, 1.98, red)
  f.box(-1.7, 3.79, 0, 0.43, 1.24, 0.43, steel)
  f.lod(2)
  for (const side of [-1, 1]) {
    f.box(5.9 * side, 1.06, 0, 0.27, 0.68, 2.96, white, Tile.Stripes)
    f.wall([-4.9 * side, side * 1.52], [4.9 * side, side * 1.52], 1.73, 2.59, white, Tile.Guard)
    f.wall(
      [-3.31 - 1.6 * side, side * 1.08],
      [-3.31 + 1.6 * side, side * 1.08],
      2,
      3,
      white,
      Tile.Grille,
    )
  }
  for (const x of [-3.6, 0, 3.6]) f.beam([x, 0.61, -1.2], [x, 0.61, 1.2], 0.54, rubber, 10)
}

function hopper(f: Frame) {
  f.lod(1)
  f.box(0, 1.07, 0, 12.2, 0.43, 2.66, rubber)
  f.box(0, 3.05, 0, 11.85, 2.47, 2.95, 0xa3593c, Tile.Hopper)
  f.box(0, 4.31, 0, 12, 0.22, 3.07, 0x673c33)
  for (const x of [-4, 0, 4]) f.box(x, 1.55, 0, 2.69, 0.67, 2.28, steel)
  f.lod(2)
  for (const x of [-4, 4]) f.box(x, 0.57, 0, 2.94, 0.83, 2.37, 0x303334)
}

// Selected sidings in plan coordinates. The ballast and sleepers are one
// textured strip per 7 m, with two raised rail heads following the terrain.
const tracks: Plan[][] = [
  [
    [-7699, -13081],
    [-7652, -13058],
    [-7523, -12987],
    [-7357, -12901],
    [-7334, -12885],
    [-7263, -12823],
    [-7236, -12807],
    [-7035, -12713],
    [-6977, -12688],
  ],
  [
    [-7085, -12732],
    [-7036, -12709],
    [-6981, -12686],
    [-6988, -12689],
  ],
  [
    [-7906, -13129],
    [-7881, -13096],
    [-7782, -12948],
    [-7730, -12885],
    [-7537, -12652],
  ],
  [
    [-7769, -12924],
    [-7715, -12861],
    [-7587, -12704],
    [-7553, -12671],
  ],
  [
    [-7588, -12517],
    [-7561, -12520],
    [-7506, -12538],
    [-7471, -12547],
  ],
  [
    [-7449, -12419],
    [-7398, -12388],
    [-7292, -12312],
    [-7239, -12303],
    [-7154, -12298],
    [-7068, -12267],
    [-6843, -12118],
  ],
  [
    [-7101, -12400],
    [-6811, -12209],
    [-6596, -12159],
    [-6462, -12055],
    [-6360, -12008],
    [-6210, -11909],
    [-5921, -11579],
  ],
  [
    [-8063, -13002],
    [-7991, -13006],
    [-7954, -13002],
    [-7919, -12996],
    [-7834, -12970],
    [-7801, -12951],
    [-7785, -12939],
    [-7730, -12885],
  ],
]

function track(yard: Yard, [x, z]: Plan, [u, v]: Plan) {
  const length = Math.hypot(u - x, v - z),
    n = Math.ceil(length / 7),
    w = length / n
  const dx = (u - x) / n,
    dz = (v - z) / n
  for (let i = 0; i < n; i++) {
    const a = x + i * dx,
      b = z + i * dz
    const f = yard.at(a, b, Math.atan2(dz, dx), 0).lod(2)
    const p = yard.ground(a, b) + 0.046,
      q = yard.ground(a + dx, b + dz) + 0.046
    f.quad([0, p, 1.7], [w, q, 1.7], [w, q, -1.7], [0, p, -1.7], 0xd4cfc5, Tile.Track)
    for (const s of [-0.72, 0.72]) {
      f.quad(
        [0, p + 0.107, s + 0.061],
        [w, q + 0.107, s + 0.061],
        [w, q + 0.107, s - 0.061],
        [0, p + 0.107, s - 0.061],
        0xa6a7a5,
      )
      f.lod(3)
      f.quad(
        [0, p, s + 0.03],
        [w, q, s + 0.03],
        [w, q + 0.11, s + 0.03],
        [0, p + 0.11, s + 0.03],
        0x725440,
      )
      f.quad(
        [w, q, s - 0.03],
        [0, p, s - 0.03],
        [0, p + 0.11, s - 0.03],
        [w, q + 0.11, s - 0.03],
        0x654730,
      )
      f.lod(2)
    }
  }
}

export function freight(yard: Yard) {
  for (const line of tracks) for (let i = 1; i < line.length; i++) track(yard, line[i - 1], line[i])
  shunter(yard.at(-7200, -12790, 0.437))
  for (let i = 1; i <= 6; i++) hopper(yard.at(-7200 + 11.66 * i, -12790 + 5.45 * i, 0.437))
  for (let i = 0; i < 4; i++) {
    const dx = 4 + 8.2 * i
    hopper(yard.at(-7730 + dx, -12885 + (dx * 233) / 193, 0.879))
  }
  const parking: [number, number, number, number, number, boolean?][] = [
    [-7361, -12782, -0.38, ivory, red],
    [-7341, -12789, -0.27, navy, ivory],
    [-7318, -12793, 3.06, ivory, navy],
    [-7274, -12796, 3.13, red, ivory, true],
    [-7478, -12885, 0.51, amber, navy],
    [-7437, -12863, 0.51, red, ivory],
    [-7565, -12662, 2.45, ivory, 0x587974],
    [-7589, -12641, 2.45, red, navy],
    [-7857, -12961, 1.87, navy, ivory, true],
    [-7871, -12965, 1.87, ivory, red],
    [-6808, -12518, -1.18, red, ivory],
    [-6838, -12528, -1.18, ivory, navy],
    [-6154, -12203, 0.76, ivory, red],
    [-6139, -12194, 0.76, navy, ivory],
    [-6071, -12119, 0.76, red, ivory, true],
    [-6367, -12416, 0.42, ivory, navy],
    [-5517, -11686, 0.54, amber, navy],
    [-5644, -11746, -1.05, red, ivory],
    [-5113, -11465, 0.51, ivory, navy],
    [-5268, -11545, 0.51, navy, ivory],
  ]
  for (const [x, z, a, c, b, t] of parking) truck(yard.at(x, z, a), c, b, t)
  // Recycling and transshipment yards interspersed with the loading gates.
  for (const [x, z, a, n] of [
    [-5334, -11570, 0.501, 3],
    [-5546, -11699, 0.51, 2],
    [-5647, -11730, -1.06, 3],
    [-6200, -12288, 0.76, 2],
    [-6298, -12365, 0.68, 3],
    [-6501, -12476, 0.367, 4],
    [-6765, -12564, 0.36, 3],
    [-7502, -12933, 0.481, 2],
    [-7685, -12578, -0.675, 3],
    [-7813, -12667, 0.93, 2],
    [-7846, -12938, -0.55, 2],
  ]) {
    const f = yard.at(x, z, a)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 2; j++)
        stack(f, 12.46 * (i - (n - 1) / 2), j * 2.7, ((i + j) % 3) + 1, Math.abs(x) + 2 * i + 6 * j)
  }
}
