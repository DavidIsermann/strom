import { white as neutral } from '../riverlife/beacons'
import { type Frame, type Plan, type Yard, white } from './geometry'
import { Tile } from './paint'

type Cargo = 'grain' | 'boxes' | 'tanker'
type Berth = [x: number, z: number, angle: number, length: number, bankSide: number, cargo: Cargo]
export const berths: Berth[] = [
  [-7721, -13070, 0.97, 73, -1, 'grain'],
  [-7632, -12814, 0.872, 96, 1, 'boxes'],
  [-7421, -12517, 1.35, 76, 1, 'grain'],
  [-7059, -12285, 0.58, 105, 1, 'grain'],
  [-6437, -12005, 0.49, 88, -1, 'tanker'],
]

type Point2 = { x: number; z: number }
function wet(x: number, z: number, ring: Point2[]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i],
      b = ring[j]
    if (a.z > z !== b.z > z && x < a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z)) inside = !inside
  }
  return inside
}

function barge(f: Frame, length: number, side: number, cargo: Cargo) {
  const half = length / 2,
    stern = -half + 8
  const trim = cargo === 'tanker' ? 0x26767d : cargo === 'boxes' ? 0x416594 : 0x9e442f
  const black = 0x242c32,
    ivory = 0xe5e6db
  // Waterline, rubbing strake, flared bow, sheer and deck.
  const stations = [
    [-half, 3.8, 0.46],
    [-half + 1.6, 5, 0.36],
    [-half + 5, 5.4, 0],
    [half - 10, 5.4, 0],
    [half - 6, 5.1, 0.38],
    [half - 2, 3.6, 0.72],
    [half, 1.5, 0.9],
  ]
  const upper: Plan[] = stations.map(([x, w]) => [x, w])
  const rim: Plan[] = [...upper, ...upper.map<Plan>(([x, z]) => [x, -z]).reverse()]
  for (let i = 0; i < rim.length; i++) {
    const j = (i + 1) % rim.length
    const [x, z] = rim[i],
      [a, b] = rim[j]
    const u = stations[Math.min(i, rim.length - 1 - i)][2],
      v = stations[Math.min(j, rim.length - 1 - j)][2]
    f.quad(
      [x * 0.953, -0.55, z * 0.84],
      [a * 0.953, -0.55, b * 0.84],
      [a, 1.36 + v, b],
      [x, 1.36 + u, z],
      black,
      Tile.Plain,
      0.48,
    )
    f.quad([x, 1.36 + u, z], [a, 1.36 + v, b], [a, 1.74 + v, b], [x, 1.74 + u, z], trim)
    f.quad([x, 1.74 + u, z], [a, 1.74 + v, b], [a, 1.9 + v, b], [x, 1.9 + u, z], ivory)
  }
  for (let i = 1; i < stations.length; i++) {
    const [x, z, u] = stations[i - 1],
      [a, b, v] = stations[i]
    f.quad([x, 1.9 + u, z], [a, 1.9 + v, b], [a, 1.9 + v, -b], [x, 1.9 + u, -z], 0x68665e)
  }
  // One pale mooring light on the fairway side, no running side lights.
  f.lens(stern + 1.3, 6.91, -side * 3.23, neutral, 654, 0.69, 7)
  f.box(stern, 2.95, 0, 11.1, 2.3, 8.5, ivory)
  f.box(stern, 4.14, 0, 11.6, 0.24, 8.95, trim)
  f.box(stern + 1.3, 4.79, 0, 4.6, 1.3, 6.2, ivory)
  f.box(stern + 1.3, 5.88, 0, 4.9, 1.47, 6.46, white, Tile.Glass)
  f.box(stern + 1.3, 6.68, 0, 5.45, 0.24, 6.98, ivory)
  f.box(half - 5, 2.73, 0, 5, 1.09, 5.7, trim)
  f.lod(1)
  f.box(stern, 3.35, 0, 9, 0.73, 8.6, white, Tile.Glass)
  const hold = length - 24
  if (cargo === 'boxes') {
    for (let i = 0; i < Math.floor(hold / 12.3); i++)
      for (let j = -1; j < 2; j++) {
        const n = (j + 5 * i + 2) % 3
        for (let k = 0; k <= n; k++) {
          const color = [0xa64532, 0xcac9b8, 0x345384, 0x267477][(i + j + 1 + k) % 4]
          f.box(
            -half + 21 + i * 12.3,
            3.2 + k * 2.6,
            j * 2.5,
            12.12,
            2.57,
            2.44,
            color,
            Tile.Container,
            Tile.Doors,
          )
        }
      }
  } else if (cargo === 'grain') {
    f.box(2.5, 2.52, 0, hold, 1.22, 8.74, trim)
    for (const s of [-1, 1]) {
      const x = hold * 0.5 * s,
        z = 4.5 * s
      f.quad(
        [2.5 - x, 3.11, z],
        [2.5 + x, 3.11, z],
        [2.5 + x, 3.56, 0],
        [2.5 - x, 3.56, 0],
        0xb0b9ba,
        Tile.Metal,
      )
    }
  } else {
    for (const z of [-2, -1, 1, 2])
      f.beam([2.5 - hold / 2, 2.43, z], [2.5 + hold / 2, 2.43, z], 0.245, 0xb3b4ad, 8)
    for (let i = -3; i <= 3; i++) f.drum(i * 9 + 2, 1.89, 0, 1.27, 1.27, trim, 1.27, 10)
  }
  f.lod(2)
  f.beam([stern, 6.7, 0], [stern, 9.12, 0], 0.115, ivory)
  f.beam([stern, 8.45, -1.7], [stern, 8.45, 1.7], 0.116, ivory)
  f.beam([half - 4, 2.6, 0], [half - 4, 7.3, 0], 0.112, ivory)
  f.box(stern - 3, 4.9, 2, 1.18, 2.35, 0.9, black)
  f.box(stern - 3, 5.42, 2, 1.23, 0.57, 0.97, trim)
  for (const s of [-1, 1]) {
    const x = (half - 7) * s
    f.beam([x, 2.3, side * 4.4], [x - 3 * s, 4.35, side * 8.15], 0.067, 0x8c7555)
    f.drum(x - 3 * s, -0.65, side * 8.15, 0.48, 5.22, 0x493d31, 0.48, 8)
    f.drum(x - 3 * s, 4, side * 8.15, 0.5, 0.5, ivory, 0.5, 8)
    for (const i of [-1, 1]) f.box(x, 2.48, 4.1 * i, 0.39, 0.69, 0.38, black)
    f.wall([stern - s * 5.45, s * 4.46], [stern + s * 5.45, s * 4.46], 4.24, 5.18, white, Tile.Guard)
  }
}

// On the historic waterfront the quay has a vertical face. Follow the supplied
// water polygon so the coping joins the actual game shoreline at both ends.
function quay(yard: Yard, a: Point2, b: Point2, ring?: Point2[]) {
  const x = (a.x + b.x) * 0.5,
    z = (a.z + b.z) * 0.5
  const w = Math.hypot(b.x - a.x, b.z - a.z)
  if (w < 4) return
  const angle = Math.atan2(b.z - a.z, b.x - a.x)
  const dx = -Math.sin(angle),
    dz = Math.cos(angle)
  const side = ring && wet(x + dx, z + dz, ring) ? 1 : -1
  const f = yard.at(x, z, angle, 0).lod(1)
  const depth = ring ? 9 : x < -7695 ? 10.4 : 20
  const h = ring ? yard.ground(x - dx * side * depth, z - dz * side * depth) : yard.ground(-7464, -12930)
  if (h < 1) return
  const runs = Math.ceil(w / 12),
    step = w / runs
  for (let i = 0; i < runs; i++) {
    const p = (i * step - w / 2) * side,
      q = p + step * side
    f.wall([p, 0.38 * side], [q, 0.38 * side], -0.7, h, 0x8d7462, Tile.Quay)
    if (i % 2 === 0) {
      f.box(p, h / 2 - 0.4, 0.51 * side, 0.6, h + 0.8, 0.53, 0x514539)
      f.box(p, h + 0.2, -0.44 * side, 0.5, 0.66, 0.48, 0x282e31)
    }
  }
  f.box(0, h - 0.54, (0.36 - depth / 2) * side, w + 0.32, 1, depth, 0xa69d91, Tile.Concrete)
  f.box(0, h, 0.04 * side, w, 0.32, 1.03, 0xc6bbae)
  if (!ring && x < -7695) {
    // Close the exposed end where the two quays converge at the harbour office.
    f.wall([-w / 2, -0.37], [-w / 2, depth - 0.34], -0.63, h, 0x927c6a, Tile.Quay)
    f.box(-w / 2, h, depth / 2 - 0.37, 0.82, 0.29, depth, 0xc6bbae)
  }
}

export function waterside(yard: Yard, basins: Point2[][], westBank: Point2[] = []) {
  for (let i = 1; i < westBank.length; i++) {
    const a = westBank[i - 1],
      b = westBank[i]
    if (a.x > -7724 && a.x < -7360 && a.z < -12890 && a.z > -13115) quay(yard, a, b)
  }
  for (const [x, z, a, l, side, cargo] of berths) {
    const c = Math.cos(a),
      s = Math.sin(a)
    if (
      !basins.some((r) =>
        [-l / 2, 0, l / 2].every((u) =>
          [-5.5, 5.5].every((v) => wet(x + c * u - s * v, z + s * u + c * v, r)),
        ),
      )
    )
      continue
    barge(yard.at(x, z, a, 0), l, side, cargo)
  }
  for (const ring of basins)
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        b = ring[(i + 1) % ring.length]
      const x = (a.x + b.x) / 2,
        z = (a.z + b.z) / 2
      if (
        (x > -7720 && x < -7440 && z < -12760 && z > -13100) ||
        (x > -7490 && x < -7445 && z > -12642 && z < -12565)
      )
        quay(yard, a, b, ring)
    }
}
