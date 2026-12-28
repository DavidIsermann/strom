import { seat as chairHeight } from '../promenade-people/rig'
import type { Pedestrian } from '../promenade-people'
import { Batch } from './batch'
import { seatPad, type Patch, type Picnic, type Point } from './sites'

const linen = 0xf0dfbb,
  leather = 0x79492c,
  alloy = 0xd5cfba

function blanket(g: Batch, site: Patch, kind: Picnic) {
  // Drape the checks over the actual triangles. Each woven block has its own
  // colour at the seam. The shallow folds die out towards the centre.
  const [ink, mid, base] =
    kind === 'basket'
      ? [0xa63931, 0xcd7962, linen]
      : kind === 'tea'
        ? [0x274d61, 0x53848d, 0xe6d4ad]
        : [0xdc9743, 0xe4bd7b, 0x344c61]
  const nx = 24,
    nz = 20
  function hem(i: number, j: number): Point {
    const u = i / nx - 0.5,
      v = j / nz - 0.5
    const x = 2.48 * u + 0.022 * Math.sin(v * 17) * u
    const z = 2.08 * v + 0.035 * Math.cos(u * 14 + v * 5) * v
    const fold = 0.005 * (Math.cos(29 * u + 11 * v) + 1) * (u ** 4 + v ** 4) * 8
    return [x, site.floor(x, z) + 0.014 + fold, z]
  }
  const points = Array.from({ length: nz + 1 }, (_, j) =>
    Array.from({ length: nx + 1 }, (_, i) => hem(i, j)),
  )
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const check = (Math.floor(i / 2) % 2) + (Math.floor(j / 2) % 2)
      const edge = Math.min(i, nx - 1 - i, j, nz - 1 - j)
      const colour =
        kind === 'basket'
          ? [ink, mid, base][check]
          : kind === 'tea'
            ? [ink, base, mid, mid, base, ink, ink, ink, mid, mid][Math.min(j, nz - 1 - j)]
            : edge === 1
              ? base
              : edge === 2
                ? linen
                : (i + j) % 6 === 1
                  ? mid
                  : ink
      g.panel(
        points[j][i],
        points[j + 1][i],
        points[j + 1][i + 1],
        points[j][i + 1],
        colour,
        0.96 + 0.04 * Math.sin(i + 3 * j),
      )
    }
}

function stool(g: Batch, site: Patch, x: number, z: number, yaw: number, colour: number) {
  const seat = site.floor(x, z) + seatPad + chairHeight
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const p = (u: number, v: number, h?: number): Point => {
    const a = x + c * u + s * v,
      b = z - s * u + c * v
    return [a, h === undefined ? site.floor(a, b) + 0.014 : seat + h, b]
  }
  // Two folding X-frames, dark rubber ferrules and a slung canvas seat.
  for (const side of [-1, 1]) {
    for (const dir of [-1, 1]) {
      const u = side * (0.222 + dir * 0.012)
      const foot = p(u, dir * 0.185)
      g.rod(foot, p(u, -dir * 0.17, 0.002), 0.014, alloy)
      g.oval(foot, 0.021, 0.015, 0.021, 0x39362f, 0, 5)
    }
    g.rod(p(-0.23, 0.17 * side, 0), p(0.23, 0.17 * side, 0), 0.014, alloy)
    g.rod(p(side * 0.213, 0.17, 0), p(side * 0.213, 0.26, 0.38), 0.012, alloy)
  }
  g.panel(p(-0.241, -0.185, 0), p(-0.241, 0.185, 0), p(0.241, 0.185, 0), p(0.241, -0.185, 0), colour)
  for (const [a, b, tint] of [
    [0.132, 0.29, colour],
    [0.29, 0.315, linen],
    [0.315, 0.38, colour],
  ]) {
    const edge = (u: number, h: number) => p(u, 0.17 + 0.235 * h, h)
    g.panel(edge(-0.23, a), edge(-0.23, b), edge(0.23, b), edge(0.23, a), tint)
  }
  return site.guest(x, z, yaw, true)
}

function basket(g: Batch, site: Patch, x: number, z: number) {
  const base = site.floor(x, z) + 0.016
  const p = (a: number, h: number, b: number): Point => [x + a, base + h, z + b]
  const wicker = 0xc28b51
  // Tapered willow body with two leather handles, fruit and a baguette.
  for (let i = 0; i < 16; i++) {
    const rim = (k: number, h: number) =>
      p(
        (0.222 + 0.16 * h) * Math.cos((k * Math.PI) / 8),
        h,
        (0.14 + 0.13 * h) * Math.sin((k * Math.PI) / 8),
      )
    g.panel(rim(i, 0), rim(i, 0.225), rim(i + 1, 0.225), rim(i + 1, 0), i % 2 ? wicker : 0xb87a3d)
    g.rod(rim(i, 0.225), rim(i + 1, 0.225), 0.013, leather)
    if (i % 2 === 0) g.rod(rim(i, 0), rim(i, 0.225), 0.008, 0xe1ad69)
  }
  g.oval(p(0, 0.19, 0), 0.248, 0.027, 0.154, linen)
  for (const v of [-0.076, 0.076]) {
    const handle = (i: number) =>
      p(0.164 * Math.cos((i * Math.PI) / 10), 0.22 + 0.184 * Math.sin((i * Math.PI) / 10), v)
    for (let i = 0; i < 10; i++) g.rod(handle(i), handle(i + 1), 0.012, leather)
  }
  g.oval(p(0.13, 0.293, 0.02), 0.049, 0.185, 0.049, 0xe3aa64, 0.44)
  for (let i = 0; i < 4; i++)
    g.oval(
      p(-0.13 + 0.068 * i, 0.235 + (i % 2) * 0.014, -0.044),
      0.046,
      0.044,
      0.045,
      i % 2 ? 0xaaba45 : 0xc04326,
    )
}

function flask(g: Batch, site: Patch, x: number, z: number, colour: number) {
  const base = site.floor(x, z) + 0.017
  const p = (h: number): Point => [x, base + h, z]
  g.rod(p(0), p(0.228), 0.048, colour, 0.048, 10)
  g.rod(p(0.228), p(0.248), 0.048, alloy, 0.033, 10)
  g.rod(p(0.248), p(0.302), 0.04, 0x323d42, 0.04, 10)
  g.oval(p(0.302), 0.04, 0.008, 0.04, alloy)
  g.rod(p(0.032), p(0.041), 0.049, linen, 0.049, 10)
}

function badminton(g: Batch, site: Patch) {
  // A pair of rackets laid diagonally beside the rolled windbreaker.
  for (const side of [-1, 1]) {
    const x = 0.25 + side * 0.18,
      z = -0.45
    const p = (a: number, b: number): Point => {
      const u = x + 0.91 * a + side * 0.41 * b,
        v = z - 0.41 * side * a + 0.91 * b
      return [u, site.floor(u, v) + 0.035, v]
    }
    const edge = (i: number) =>
      p(0.106 * Math.cos((i * Math.PI) / 9), 0.139 * Math.sin((i * Math.PI) / 9))
    const colour = side < 0 ? 0xc85542 : 0x326079
    for (let i = 0; i < 18; i++) g.rod(edge(i), edge(i + 1), 0.008, colour)
    for (let i = -3; i <= 3; i++) {
      const d = Math.sqrt(1 - (i / 4) ** 2)
      g.rod(p(0.026 * i, -d * 0.138), p(0.026 * i, d * 0.138), 0.0025, linen, 0.0025, 4)
      g.rod(p(0.105 * d, 0.034 * i), p(-0.105 * d, 0.034 * i), 0.0025, linen, 0.0025, 4)
    }
    g.rod(p(0, 0.139), p(0, 0.43), 0.008, alloy)
    g.rod(p(0, 0.43), p(0, 0.58), 0.016, colour)
  }
  const h = site.floor(-0.51, -0.47)
  g.oval([-0.51, h + 0.127, -0.47], 0.24, 0.13, 0.159, 0x476267)
  for (const x of [-0.65, -0.38]) g.oval([x, h + 0.127, -0.47], 0.031, 0.115, 0.134, 0x293a41)
}

export function picnic(site: Patch, kind: Picnic, people: Pedestrian[]) {
  const g = new Batch()
  blanket(g, site, kind)
  if (kind === 'match') {
    people.push(site.guest(-1.61, -0.58, -1.84), site.guest(1.63, 0.43, 1.25))
  } else {
    people.push(stool(g, site, -0.59, 0.38, -0.72, kind === 'basket' ? 0x375850 : 0xac5534))
    people.push(
      kind === 'basket' ? stool(g, site, 0.63, 0.24, 0.89, 0x3f515d) : site.guest(1.48, -0.31, 1.9),
    )
  }
  const distant = g.count
  if (kind === 'match') badminton(g, site)
  else basket(g, site, kind === 'tea' ? 0.64 : -0.53, -0.64)
  flask(g, site, 0.04, -0.55, kind === 'basket' ? 0x36554d : 0x984938)
  if (kind === 'tea') {
    // An open paperback, spine down, near the free corner.
    const h = site.floor(-0.69, -0.47) + 0.023
    for (const side of [-1, 1]) {
      const x = -0.69 + 0.14 * side
      g.panel([-0.69, h, -0.58], [-0.69, h, -0.36], [x, h + 0.034, -0.36], [x, h + 0.034, -0.58], linen)
    }
  }
  return { geometry: g.build(), distant }
}
