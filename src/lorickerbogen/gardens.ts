import { seeded } from '../world/path'
import { tile } from './atlas'
import { Place, pine, zinc } from './place'

// The first group has open vegetable plots. The second boundary returns into
// the gardens on either side of the service gate, leaving the track unplanted.
export function hedge(g: Place, start: number, end: number, side: number, height: number, tint: number) {
  const rand = seeded(Math.round(start * 100))
  const n = Math.ceil((end - start) / 1.7)
  const point = (i: number) => g.frame(start + ((end - start) * i) / n, side + 0.12 * Math.sin(i * 0.62))
  let p = point(0)
  let h = height
  const cap = () =>
    g.quad(
      p.at(0, -0.18, -0.34),
      p.at(0, -0.18, 0.34),
      p.at(0, h, 0.28),
      p.at(0, h, -0.28),
      tint,
      tile.thorn,
    )
  cap()
  for (let i = 1; i <= n; i++) {
    const q = point(i)
    const k = height + 0.12 * (rand() - 0.5) + 0.055 * Math.sin(0.53 * i)
    for (const d of [-1, 1])
      g.quad(
        p.at(0, -0.18, d * 0.34),
        q.at(0, -0.18, d * 0.34),
        q.at(0, k, d * 0.28),
        p.at(0, h, d * 0.28),
        tint,
        tile.thorn,
      )
    g.quad(p.at(0, h, -0.28), p.at(0, h, 0.28), q.at(0, k, 0.28), q.at(0, k, -0.28), tint, tile.thorn)
    g.level = 1
    for (let j = 0; j < 5; j++) {
      const t = rand()
      const f = g.frame(
        start + ((end - start) * (i - t)) / n,
        side + (rand() - 0.5) * 0.57,
        rand() * 2.5,
      )
      const y = k - 0.35 * rand()
      g.face(f, -0.49, 0.49, y - 0.38, y + 0.29, 0, tint, tile.leaves)
    }
    g.level = 0
    p = q
    h = k
  }
  cap()
}

function lattice(g: Place, at: number, end: number, side: number) {
  const n = Math.ceil((end - at) / 2)
  const f = g.frame((at + end) / 2, side)
  const span = (end - at) / 2
  for (let i = 0; i <= n; i++) g.post(f, -span + (i * 2 * span) / n, 0, 1.14, 0.055, 0x765844)
  for (const y of [0.29, 0.88]) g.box(f, 0, y, 0, span * 2, 0.1, 0.065, 0x765641)
  g.level = 1
  const count = Math.floor((span * 2) / 0.193)
  for (let j = 0; j < count; j++) {
    const u = ((j + 0.5) * span * 2) / count - span
    const top = 1.05 + 0.028 * Math.sin(u * 19)
    const c = [0xcfb695, 0xc3a77a, 0xb89c73, 0xb79a73][j % 4]
    g.face(f, u - 0.046, u + 0.046, 0.11, top, 0.049, c, tile.wood)
    g.level = 2
    g.quad(
      f.at(u - 0.046, 0.11, 0.049),
      f.at(u - 0.046, 0.11, 0.025),
      f.at(u - 0.046, top, 0.025),
      f.at(u - 0.046, top, 0.049),
      0xb69271,
    )
    g.level = 1
  }
  g.level = 0
}

function beds(g: Place, at: number, side: number) {
  const f = g.frame(at, side)
  const rand = seeded(at)
  for (const d of [-0.54, 0.54]) {
    const b = g.floor(f, 0, d)
    g.box(f, 0, b - 0.35, d, 3.8, 0.72, 0.95, 0x71533d)
    g.flat(f, -1.82, 1.82, b + 0.38, d - 0.4, d + 0.4, 0x36261d)
    g.level = 1
    for (let i = 0; i < 8; i++) {
      const v = f.move(i * 0.46 - 1.6, b + 0.37, d, rand() - 0.5)
      for (const a of [0, 1.63])
        g.face(
          v.move(0, 0, 0, a),
          -0.39,
          0.39,
          -0.07,
          0.42 + rand() * 0.32,
          0,
          d < 0 ? 0x92ad4d : 0xf9fcf0,
          d < 0 ? tile.leaves : tile.bloom,
        )
    }
    g.level = 0
  }
  // Bean poles share a ridge pole. Both ends of every pair go down into a bed.
  for (const u of [-1.6, -0.52, 0.62, 1.6]) {
    for (const d of [-0.54, 0.54]) g.beam(f.at(u, 0.14, d), f.at(u, 2.18, -d * 0.1), 0.027, 0xbb9763)
  }
  g.beam(f.at(-1.83, 1.99, 0), f.at(1.83, 1.99, 0), 0.035, 0xb59665)
}

function gate(g: Place) {
  const f = g.frame(5568.9, -4.06)
  for (const s of [-1, 1]) {
    g.post(f, 1.82 * s, 0, 1.89, 0.089, pine)
    g.box(f, 1.82 * s, 1.89, 0, 0.209, 0.045, 0.209, zinc)
    for (const y of [0.22, 1.34]) g.box(f, 0.91 * s, y, 0, 1.79, 0.084, 0.085, pine)
    for (const u of [0.048, 1.74]) g.box(f, u * s, 0.22, 0, 0.074, 1.19, 0.084, pine)
    g.level = 1
    g.beam(f.at(s * 1.72, 0.26, 0), f.at(0.05 * s, 1.39, 0), 0.045, pine)
    for (let j = 0; j < 11; j++)
      g.box(f, (j * 0.143 + 0.18) * s, 0.15, 0.058, 0.103, 1.42, 0.033, j % 2 ? 0x758275 : 0x667867)
    g.level = 0
  }
  g.box(f, 0, 0.95, 0.092, 0.35, 0.08, 0.04, zinc)
  g.board(f.move(0.91, 0, 0.099), 1.04, 0.81, 0.58, tile.garden)
}

// Trellis and flowering climbers behind the slats. Keep the centre opening
// of the access track clear all the way toward the rear plots.
function trellis(g: Place, s: number, side: number, width: number, colour: number) {
  const f = g.frame(s, side)
  const rand = seeded(s)
  const end = width / 2
  for (const u of [-end, 0, end]) g.post(f, u, 0, 2.52, 0.07, 0x806344)
  for (const y of [0.53, 1.42, 2.32]) g.box(f, 0, y, 0, width + 0.44, 0.11, 0.095, 0x9a7755)
  for (let i = 0; i < width * 3; i++) {
    const u = i / 3 - end
    g.level = 1
    g.beam(f.at(u, 0.56, 0), f.at(u, 2.34, 0), 0.017, 0x9e845c)
    g.level = 0
    const top = 1.6 + 0.96 * rand()
    for (let j = 0; j < 4; j++) {
      const v = f.move(u, (top * (j + 0.48)) / 4, 0.06 + rand() * 0.1, rand() * 2.2 - 1.1)
      g.face(v, -0.68, 0.68, -0.54, 0.56, 0, colour, tile.leaves)
      if (j >= 2 && rand() < 0.64)
        g.face(v.move(0, 0, 0.24), -0.49, 0.49, -0.41, 0.4, 0, 0xffffff, tile.bloom)
    }
  }
}

export function gardens(g: Place) {
  hedge(g, 5262, 5299, -4.95, 1.47, 0x809943)
  lattice(g, 5299, 5324, -4.72)
  beds(g, 5307, -7.3)
  beds(g, 5316, -6.7)
  trellis(g, 5313, -9.6, 6.1, 0x809952)
  hedge(g, 5304, 5327, -13.1, 1.86, 0x68934d)
  hedge(g, 5324, 5364, -4.65, 1.12, 0x93a455)
}

export function allotmentGate(g: Place) {
  hedge(g, 5516, 5545, -4.49, 1.34, 0x6a8c44)
  lattice(g, 5545, 5567.08, -4.06)
  beds(g, 5554, -6.32)
  trellis(g, 5562, -6.8, 5.1, 0x93aa50)
  hedge(g, 5548, 5565, -12.4, 1.93, 0x668745)
  gate(g)
  hedge(g, 5570.72, 5590, -4.25, 1.74, 0x779642)
  g.fence(g.frame(5590, -4.25), g.frame(5614, -4.1), 1.26)
}

// Short rear boundaries on the landward foot of the dyke. The low ground
// and the break beside the stairs are left open as on the orthophoto.
export function lowerGardens(g: Place) {
  hedge(g, 9010, 9032, 22.9, 1.87, 0x678442)
  hedge(g, 9035, 9054, 22.15, 1.68, 0x809442)
  hedge(g, 9056, 9077, 22.5, 2.12, 0x527546)
  hedge(g, 9083, 9100, 23.05, 1.92, 0x718842)
}

export function rearPlots(g: Place) {
  hedge(g, 9211, 9228, 21.98, 1.83, 0x769358)
  hedge(g, 9232, 9261, 22.34, 1.77, 0x577642)
  hedge(g, 9272, 9289, 22.56, 1.67, 0x6a8845)
  hedge(g, 9300, 9318, 22.91, 1.98, 0x577747)
}
