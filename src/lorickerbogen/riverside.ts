import { seeded } from '../world/path'
import { tile } from './atlas'
import { Place, pine, steel, zinc } from './place'

// The lower RCN junction, then the upper one on the way back. The two
// fingers point in opposite directions and their lettering faces the path.
export function guide(g: Place, at: number, side: number) {
  const f = g.frame(at, side, side < 0 ? 0.12 : Math.PI - 0.12)
  g.post(f, 0, 0, 3.04, 0.052, zinc)
  g.box(f, 0, -0.08, 0, 0.19, 0.3, 0.19, steel)
  g.box(f, 0, 3.04, 0, 0.135, 0.05, 0.135, steel)
  g.board(f.move(0.59, 0, 0.071), 1.18, 2.52, 0.38, tile.pool)
  g.board(f.move(-0.59, 0, 0.071), 1.18, 2.52, 0.38, tile.city)
  if (side < 0) g.board(f.move(-0.068, 0, -0.6, Math.PI / 2), 1.2, 2.1, 0.38, tile.branch)
  g.level = 1
  for (const s of [-1, 1]) {
    g.box(f, s * 0.28, 2.32, 0.074, 0.19, 0.2, 0.04, 0xf0f0dd)
    g.box(f, s * 0.28, 2.35, 0.098, 0.14, 0.14, 0.014, s < 0 ? 0x2a719c : 0xab4032)
  }
  g.level = 0
}

export function steamer(g: Place) {
  const f = g.frame(6119.5, 11.5, Math.PI - 0.51)
  for (const u of [-0.67, 0.67]) {
    g.post(f, u, 0, 2.41, 0.054, steel)
    g.box(f, u, 2.4, 0, 0.14, 0.055, 0.14, zinc)
  }
  g.board(f.move(0, 0, 0.079), 1.65, 1.22, 1.11, tile.steamer)
  g.box(f, 0, 2.33, 0.092, 1.7, 0.075, 0.14, 0x23637b)
}

export function bench(g: Place, s: number, side: number) {
  // Seat faces the Rhine. The two legs follow the ground independently.
  const f = g.frame(s, side, side < 0 ? Math.PI : 0)
  for (const u of [-0.71, 0.71]) {
    g.post(f, u, 0, 0.425, 0.078, 0x3e4843)
    g.box(f, u, 0.36, 0, 0.11, 0.08, 0.56, steel)
    g.beam(f.at(u, 0.38, -0.2), f.at(u, 0.95, -0.32), 0.041, steel)
  }
  for (let i = 0; i < 4; i++)
    g.box(f, 0, 0.44, i * 0.133 - 0.199, 1.97, 0.052, 0.115, i % 2 ? 0xa67042 : 0x996543)
  for (let i = 0; i < 3; i++)
    g.box(f, 0, 0.555 + i * 0.135, -0.185 - 0.03 * i, 1.97, 0.11, 0.055, 0x985e39)
}

// No conjectural number or distances on the weathered river stone.
export function stone(g: Place) {
  bench(g, 6486.5, 3.59)
  const f = g.frame(6489.2, 3.83)
  g.box(f, 0, -0.16, 0, 0.8, 0.36, 0.78, 0x787462)
  g.box(f, 0, 0.2, 0, 0.59, 1.06, 0.59, 0xc0ad8e)
  for (let j = 0; j < 4; j++) {
    const p = f.move(0, 0, 0, (j * Math.PI) / 2)
    g.quad(
      p.at(-0.295, 1.26, 0.295),
      p.at(0.295, 1.26, 0.295),
      p.at(0.045, 1.39, 0.045),
      p.at(-0.045, 1.39, 0.045),
      0xd2c3a9,
    )
    g.level = 1
    for (const y of [0.64, 0.79, 1.03]) g.face(p, -0.16, 0.16, y, y + 0.021, 0.296, 0x827561)
    g.level = 0
  }
  g.flat(f, -0.046, 0.046, 1.39, -0.046, 0.046, 0xd4c8ad)
}

// A broken edge of bramble and willow scrub. Clumps point in different
// directions rather than facing the camera. The substrate remains visible.
export function thicket(g: Place, from: number, to: number, side: number, h: number, reed = false) {
  const rand = seeded(from)
  for (let s = from; s < to; s += 0.65 + rand() * 1.45) {
    const d = Math.min(-5.65, side + (rand() - 0.5) * 1.6 + Math.sin(s * 0.37) * 0.5)
    const amplitude = h * (0.51 + rand() * 0.46 + 0.23 * Math.sin(s * 0.24))
    const f = g.frame(s, d, rand() * 3)
    const w = 1.38 + rand() * 0.57
    const tint = reed ? 0xdfd5ad : [0x8d9f55, 0xa2b456, 0x7e9858, 0xb9c064][Math.floor(rand() * 4)]
    for (let i = 0; i < 5; i++) {
      g.level = i < 2 ? 0 : 1
      const a = i * 2.4
      const p = f.move(Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35, a)
      const floor = g.floor(p, 0, 0)
      g.face(
        p,
        -w,
        w,
        floor - 0.31,
        floor + amplitude * (0.7 + rand() * 0.39),
        0,
        tint,
        reed ? tile.reeds : tile.leaves,
      )
    }
    g.level = 0
  }
}

// The little footbridge across the weir has been widened with the simulated
// path. Its cheek walls sit outside the shoulder and carry both rails.
export function weir(g: Place) {
  for (const side of [-1, 1]) {
    const f = g.frame(7782, side * 4.12)
    for (const u of [-5, 5]) {
      g.box(f, u, -0.58, 0, 0.64, 1.22, 0.65, 0x948b79)
      g.box(f, u, 0.64, 0, 0.73, 0.11, 0.71, 0xb7ad99)
      g.box(f, u, 0.75, 0, 0.57, 0.11, 0.54, 0x726b5b)
    }
    g.box(f, 0, -0.57, 0, 9.45, 0.78, 0.42, 0x827d71)
    g.box(f, 0, 0.21, 0, 9.48, 0.085, 0.48, 0xb1a99a)
    for (let i = -3; i <= 3; i++) {
      const u = i * 1.52
      g.box(f, u, 0.245, 0, 0.095, 1.08, 0.095, 0x435655)
      g.box(f, u, 0.29, 0, 0.19, 0.064, 0.17, zinc)
    }
    for (const y of [0.52, 0.88, 1.3])
      g.box(f, 0, y, 0, 9.25, y > 1 ? 0.086 : 0.046, 0.075, y > 1 ? 0x71928b : 0x556e6a)
    g.level = 2
    for (let j = -17; j <= 17; j++) g.box(f, j * 0.26, 0.53, 0, 0.024, 0.77, 0.024, 0x485a58)
    g.level = 0
  }
}

export function harbour(g: Place) {
  // The mapped fence turns towards the garden. Stop before its intersection
  // with the idealised bend of the ride.
  g.fence(g.frame(7875, -9), g.frame(7913, -7.75), 1.47)
  g.fence(g.frame(7913, -7.75), g.frame(7933, -6.76), 1.47)
  const f = g.frame(7982.6, 9, Math.PI - 0.67)
  for (const u of [-2.1, 2.1]) {
    g.post(f, u, 0, 1.62, 0.116, pine)
    g.box(f, u, 1.62, 0, 0.26, 0.061, 0.26, zinc)
  }
  for (const y of [0.32, 1.31]) g.box(f, 0, y, 0, 4.16, 0.095, 0.092, 0x315e62)
  g.beam(f.at(-2, 0.36, 0), f.at(2, 1.34, 0), 0.062, 0x315e62)
  g.level = 1
  for (let i = -12; i <= 12; i++) g.box(f, i * 0.155, 0.32, 0, 0.035, 1.06, 0.039, 0x3f6367)
  g.level = 0
  g.board(f.move(0, 0, 0.059), 1.62, 0.55, 0.72, tile.harbour)
}
