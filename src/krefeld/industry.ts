import { amber, red, white as neutral } from '../riverlife/beacons'
import { type Frame, type Plan, type Yard, white } from './geometry'
import { Tile } from './paint'

const metal = 0x9ca8a9,
  steel = 0x5e6b6d,
  cream = 0xe0ded3,
  warm = 0x9c5e40

// The tank fields and the few tall, distinct stacks get their own footprints.
// Most sheds, workshops and production buildings remain in the LoD2 layer.
const fields = [
  // x, z, direction of rows, columns, rows, radius, height
  [-7139, -12252, 0.46, 2, 2, 6.45, 27],
  [-7247, -12282, 0.56, 2, 1, 6.85, 23],
  [-7307, -12296, 0.56, 3, 1, 4.6, 22],
  [-6418, -12113, -0.818, 3, 3, 7.22, 17.1],
  [-7829, -12985, 0.87, 3, 1, 4.8, 14],
  [-6552, -11743, 0.37, 4, 2, 6.1, 29],
  [-5422, -11461, 0.48, 3, 1, 4.8, 20],
]
const chimneys = [
  [-7288, -12242, 65, 2.4],
  [-7295, -12247, 46, 1.42],
  [-7218, -12232, 49, 1.46],
  [-5398, -11438, 39, 1.47],
]
export const plantSites = [
  ...fields.map(([x, z, , n, m, r]) => ({ x, z, radius: Math.hypot(n * r, m * r) + 1 })),
  ...chimneys.map(([x, z, , r]) => ({ x, z, radius: r + 1.5 })),
]

function vessels(f: Frame, n: number, m: number, r: number, h: number) {
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const x = (i - (n - 1) / 2) * (r * 2 + 2),
        z = (j - (m - 1) / 2) * (r * 2 + 2)
      const color = (i + j) % 3 === 1 ? 0xc2c5bd : cream
      f.lod(0).drum(x, -1.7, z, r, h + 1.7, color, r, 16, Tile.Fluting)
      f.drum(x, h, z, r + 0.21, 1.45, metal, r * 0.28, 16)
      f.lod(1)
      f.drum(x, h + 1.43, z, 1.42, 0.84, steel, 1.42, 8)
      f.box(x + r * 0.86, h * 0.55, z, r * 0.32, 1.9, 1.38, 0x985442)
      if (i === n - 1) {
        f.beam([x + r + 0.39, 0.25, z], [x + r + 0.39, h + 0.64, z], 0.41, metal, 6)
        f.beam([x + r + 0.39, h + 0.64, z], [x + r * 0.3, h + 1.61, z], 0.44, metal, 6)
      }
    }
  for (const s of [-1, 1]) {
    const x = s * (n - 1) * (r + 1)
    f.lens(x, h + 3.75, 1.06, neutral, 661, 0.74, 12)
  }
  f.lod(1).box(0, h + 2.4, 0, (n - 1) * (2 * r + 2) + 5, 0.64, 2, steel)
  f.wall([-n * r, 1.05], [n * r, 1.05], h + 2.71, h + 3.75, white, Tile.Guard)
  f.wall([n * r, -1.05], [-n * r, -1.05], h + 2.71, h + 3.75, white, Tile.Guard)
}

function manifold(yard: Yard, [x, z]: Plan, [u, v]: Plan, h: number) {
  const w = Math.hypot(u - x, v - z)
  const f = yard.at(x, z, Math.atan2(v - z, u - x)).lod(1)
  for (const i of [-1, 0, 1]) {
    const y = h + (i === 0 ? 1 : 0)
    const tint = i < 0 ? 0xb0926a : i === 0 ? cream : metal
    f.beam([0, y, i * 1.04], [w, y, i * 1.04], 0.56, tint, 8)
    for (const a of [0, w]) f.beam([a, 1, i * 1.04], [a, y + 0.1, i * 1.04], 0.55, tint, 8)
  }
  for (let j = 0, m = Math.ceil(w / 17); j <= m; j++) {
    const a = (w * j) / m
    if (j % 3 === 1) f.lens(a, h - 1.1, 1.95, amber, 522, 0.74, 15)
    f.box(a, h - 0.7, 0, 0.54, 0.56, 4.35, steel)
    for (const side of [-1.85, 1.85]) f.box(a, h / 2 - 0.59, side, 0.37, h + 0.7, 0.4, steel)
    f.lod(2)
    f.beam([a, h - 3.68, 1.85], [a, h - 0.67, -1.85], 0.17, warm)
    f.lod(1)
  }
}

export function industry(yard: Yard) {
  for (const [x, z, a, n, m, r, h] of fields) vessels(yard.at(x, z, a), n, m, r, h)
  for (const [x, z, h, r] of chimneys) {
    const f = yard.at(x, z)
    f.drum(0, -2, 0, r * 1.26, h * 0.78 + 2, 0xa1907e, r, 12, Tile.Concrete)
    for (let i = 0; i < 4; i++)
      f.drum(0, h * (0.78 + i * 0.055), 0, r, h * 0.055, i % 2 ? 0xa13d28 : cream, r, 12)
    f.lens(0, h + 0.64, -r, red, 1195, 1.05)
    f.drum(0, h, 0, r + 0.18, 0.42, 0x3c3934, r + 0.18, 12)
    f.lod(1).drum(0, h * 0.72, 0, r + 0.71, 0.39, steel, r + 0.71, 12)
  }
  manifold(yard, [-7370, -12331], [-7257, -12257], 17)
  manifold(yard, [-7257, -12257], [-7153, -12202], 12)
  manifold(yard, [-7180, -12224], [-7144, -12276], 9.5)
  manifold(yard, [-6419, -12057], [-6442, -12082], 6.9)
  manifold(yard, [-6442, -12082], [-6387, -12144], 9.3)
  manifold(yard, [-5456, -11457], [-5408, -11430], 12.1)
  manifold(yard, [-7872, -13004], [-7831, -12993], 6.1)
}
