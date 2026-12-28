import type { Frame } from '../kaiserufer/batch'
import { tile } from './atlas'
import { Place, steel } from './place'

function shade(g: Place, s: number, d: number, r: number, canvas: number) {
  const f = g.frame(s, d)
  g.box(f, 0, -0.16, 0, 0.72, 0.32, 0.72, 0x646563)
  g.beam(f.at(0, 0.1, 0), f.at(0, 3.04, 0), 0.052, 0xb38858, 0.043, 7)
  const rim = (i: number, scale: number, y: number) => {
    const a = (2 * Math.PI * i) / 10
    return f.at(Math.sin(a) * r * scale, y, Math.cos(a) * r * scale)
  }
  for (let i = 0; i < 10; i++) {
    const c = i % 2 ? canvas : 0xffe6ad
    const a = rim(i, 1, 2.34),
      b = rim(i + 1, 1, 2.34)
    g.quad(a, b, rim(i + 1, 0.085, 2.95), rim(i, 0.085, 2.95), c)
    g.quad(a, b, rim(i + 1, 1, 2.19), rim(i, 1, 2.19), c)
    g.quad(rim(i, 0.09, 2.94), rim(i + 1, 0.09, 2.94), rim(i + 1, 0.014, 3), rim(i, 0.014, 3), canvas)
    g.level = 2
    g.beam(f.at(0, 2.88, 0), a, 0.016, 0x715946)
    g.level = 0
  }
}

// A folded wooden X-frame with fabric sag between the two spreaders.
function lounger(g: Place, f: Frame, canvas: number) {
  const timber = 0xad7649
  for (const u of [-0.32, 0.32]) {
    const foot = (d: number) => f.at(u, g.floor(f, u, d) - 0.065, d)
    g.beam(foot(0.55), f.at(u, 1.08, -0.58), 0.039, timber)
    g.beam(foot(-0.47), f.at(u, 0.51, 0.4), 0.039, timber)
  }
  for (const [d, h] of [
    [-0.58, 1.08],
    [0.4, 0.51],
  ])
    g.beam(f.at(-0.34, h, d), f.at(0.34, h, d), 0.039, timber)
  const points = [
    [-0.58, 1.08],
    [-0.21, 0.55],
    [0.03, 0.37],
    [0.4, 0.51],
  ]
  for (let j = 1; j < points.length; j++) {
    const [a, y] = points[j - 1],
      [b, z] = points[j]
    const strip = (l: number, r: number, c: number, up: number) =>
      g.quad(f.at(l, y + up, a), f.at(r, y + up, a), f.at(r, z + up, b), f.at(l, z + up, b), c)
    strip(-0.302, 0.302, canvas, 0)
    g.level = 2
    for (const i of [-2, -1, 0, 1, 2]) strip(i * 0.116 - 0.023, i * 0.116 + 0.023, 0xffedc7, 0.008)
    g.level = 0
  }
}

function garland(g: Place) {
  const f = g.frame(8159.4, 4.35)
  const p = (u: number) => f.at(u, 2.85 + 0.014 * u * u, 0)
  for (const u of [-7, 7]) g.post(f, u, 0, 3.65, 0.065, steel)
  for (let i = -6; i <= 7; i++) {
    g.beam(p(i - 1), p(i), 0.013, steel)
    if (i === 7) continue
    const a = p(i)
    g.beam(a, { ...a, y: a.y - 0.13 }, 0.028, steel)
    const lamp = { ...a, y: a.y - 0.17 }
    g.box(f, i, lamp.y - f.origin.y - 0.052, 0, 0.104, 0.104, 0.104, 0xffebbd)
    g.pendants.push(lamp)
  }
}

export function lawn(g: Place) {
  const f = g.frame(8149, 4.4, Math.PI - 0.46)
  for (const u of [-1.03, 1.03]) g.post(f, u, 0, 1.74, 0.073, 0x795133)
  g.board(f.move(0, 0, 0.097), 2.29, 0.49, 1.1, tile.bar)
  garland(g)
  shade(g, 8155.5, 7.88, 2.08, 0xeb9933)
  shade(g, 8161, 9.46, 2.2, 0xf6b532)
  shade(g, 8170, 7.06, 1.94, 0xec992f)
  for (const [s, d, turn] of [
    [8153.8, 6.1, -0.28],
    [8155.1, 6.24, -0.07],
    [8157.1, 6.48, 0.29],
    [8159.5, 8.35, -0.3],
    [8161.35, 7.95, 0.05],
    [8162.72, 7.65, 0.3],
    [8169, 5.75, -0.4],
    [8170.6, 5.51, 0.19],
  ])
    lounger(g, g.frame(s, d, Math.PI + turn), s > 8166 ? 0x497e7e : 0xb74433)
  // Return behind the angled entrance sign so its lettering clears the rail.
  const recess = g.frame(8147.5, 5.31)
  const corner = g.frame(8153.1, 4.12)
  g.fence(g.frame(8144.3, 4.12), recess, 0.86, 0x635f4d)
  g.fence(recess, corner, 0.86, 0x635f4d)
  g.fence(corner, g.frame(8178, 4.12), 0.86, 0x635f4d)
  g.fence(g.frame(8178, 4.12), g.frame(8223.1, 3.86), 1.31, 0x476550)
}
