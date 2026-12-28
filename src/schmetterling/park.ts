import type { P } from '../messe/geometry'
import { bramble } from './leaves'
import { seeded } from '../world/path'
import { timber, type Site } from './site'

export function stone(site: Site, s: number, r: number, width: number, white = false, lift = 0) {
  const { rand, body } = site
  const { p: local } = site.frame(s, r, rand() * 1.8)
  const p = (u: number, h: number, v: number) => local(u, h + lift, v)
  const n = white ? 4 : 7
  const rim: P[] = [],
    foot: P[] = [],
    cap: P[] = []
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n
    const u = Math.cos(a) * width * (0.47 + rand() * 0.16),
      v = Math.sin(a) * width * 0.46
    const h = white ? 0.37 : width * 0.38
    foot.push(p(u, -0.4 * width - 0.09, v))
    rim.push(p(u * 0.94, h * (0.48 + rand() * 0.32), v))
    cap.push(p(u * 0.67 + 0.07, h * (0.84 + rand() * 0.32), v * 0.73))
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    body.face(foot[i], foot[j], rim[j], rim[i], white ? 0x928c78 : 0x706459)
    body.face(rim[i], rim[j], cap[j], cap[i], white ? 0xd9d8c6 : i % 2 ? 0xa89885 : 0x978573)
    if (i > 0 && i < n - 1) body.face(cap[0], cap[i], cap[j], null, white ? 0xe4ddca : 0xb8a991)
  }
}

function rail(site: Site, s1: number, r1: number, s2: number, r2: number, n: number) {
  const { body, foot } = site
  let last: P | undefined
  for (let i = 0; i <= n; i++) {
    const [x, y, z] = foot(s1 + ((s2 - s1) * i) / n, r1 + ((r2 - r1) * i) / n)
    body.box(x, z, 0.154, 0.154, y - 0.38, y + 0.88, 0x6a543c, timber)
    const top: P = [x, y + 0.76, z]
    if (last) body.beam(last, top, 0.148, 0x917456, timber)
    last = top
    body.level = 2
    body.box(x, z, 0.168, 0.168, y + 0.872, y + 0.903, 0xc3a980)
    body.level = 0
  }
}

/** Orange litter baskets, with a hood over the slot and no branding.
 * Ground here is grass or soil. The 0.3 m skirts also cover the verge. */
function basket(site: Site, s: number, r: number) {
  const { box } = site.frame(s, r, 0.25)
  box(0, 0.16, 0.09, 0.094, -0.34, 1.22, 0x566162)
  box(0, 0, 0.41, 0.327, 0.32, 0.88, 0xe75a21)
  box(0, 0, 0.355, 0.29, 0.267, 0.328, 0xbb4925)
  box(0, 0.02, 0.38, 0.294, 0.88, 1.079, 0x292f2f)
  for (const u of [-0.181, 0.181]) box(u, 0.026, 0.052, 0.299, 0.866, 1.091, 0xd95623)
  box(0, 0, 0.44, 0.368, 1.06, 1.14, 0xf26c2e)
  box(0, -0.187, 0.176, 0.014, 1.07, 1.101, 0xf3dbbb)
  box(0, -0.17, 0.17, 0.015, 0.763, 0.808, 0xf8ebd1)
}

export function park(site: Site) {
  const { body } = site
  body.level = 0
  // Deliberately leave a view across the grass island to the shelter.
  stone(site, -8.58, 10.22, 1.74)
  stone(site, -11.6, 8.94, 0.89)
  rail(site, -16.2, 12.37, -8.3, 14.33, 4)
  rail(site, -27.5, 30.22, -20.3, 31.03, 3)
  rail(site, -12.1, 30.93, -3.3, 28.67, 4)
  rail(site, 7.36, 9.24, 18.34, 10.17, 5)
  rail(site, 21.14, 10.12, 26.24, 10.5, 2)
  stone(site, 7.14, 6.36, 0.48, true)
  stone(site, 18.76, 6.37, 0.55, true)
  stone(site, 21.64, 6.9, 0.45, true)
  basket(site, 9.71, 5.75)
  basket(site, -24.76, 30.18)
  basket(site, -59.2, 8.49)
  basket(site, -69.2, -7.2)
  for (const [s, r, h, w] of [
    [-8.8, 11.38, 1.22, 1.3],
    [-13.28, 12.24, 1.09, 1.31],
    [-17.77, 7.2, 0.73, 1.24],
    [7.74, 9.49, 0.68, 1.23],
    [10.49, 9.64, 0.8, 1.09],
    [21.98, 9.89, 0.97, 1.2],
    [26.5, 9.91, 1.16, 1.41],
  ])
    bramble(site, s, r, h, w, 12)
  // Low tufts and leaf litter soften the feet of the stones and rails.
  const rand = seeded(1929)
  for (const [s, r, n] of [
    [-20.2, 6.52, 10],
    [-12.6, 9.65, 14],
    [-9.05, 12.76, 11],
    [9.3, 7.21, 12],
    [15.4, 9.69, 18],
    [22, 7.81, 10],
    [-64, 8.48, 12],
  ]) {
    for (let i = 0; i < n; i++)
      bramble(
        site,
        s + (rand() - 0.5) * 5.5,
        r + (rand() - 0.5) * 1.61,
        0.22 + rand() * 0.32,
        0.32 + rand() * 0.61,
        6,
      )
  }
}

/** A few low bundles of coppice wood on the forest side. Each log has two
 * real cut ends. Follow both contact points independently on the hillside. */
function stack(site: Site, s: number, r: number) {
  const { foot, body, rand } = site
  for (let i = 0; i < 5; i++) {
    const along = s + (rand() - 0.5) * 0.84
    const side = r + ((i % 3) + (i >= 3 ? 0.5 : 0)) * 0.322
    const len = 2.2 + rand() * 1.85
    const a = foot(along - len * 0.5, side),
      b = foot(along + len * 0.5, side)
    const height = i < 3 ? 0.076 : 0.31
    const radius = 0.124 + rand() * 0.062
    const dx = (b[0] - a[0]) / len,
      dz = (b[2] - a[2]) / len
    const end = (p: P, j: number, scale: number): P => {
      const t = (j * Math.PI) / 3
      return [
        p[0] - dz * Math.cos(t) * radius * scale,
        p[1] + height + Math.sin(t) * radius * scale,
        p[2] + dx * Math.cos(t) * radius * scale,
      ]
    }
    for (let j = 0; j < 6; j++) {
      const l = end(a, j, 1),
        q = end(a, j + 1, 1),
        u = end(b, j, 1),
        v = end(b, j + 1, 1)
      body.face(l, q, v, u, i % 2 ? 0x655240 : 0x554539, timber)
      body.face(l, q, end(a, j + 1, 0.85), end(a, j, 0.85), 0x554c3e)
      body.face(end(a, j, 0.85), end(a, j + 1, 0.85), end(a, 0, 0), null, 0xd1a063)
      body.face(u, v, end(b, 0, 0), null, 0xb78f57)
    }
  }
}

export function avenue(site: Site, from: number, to: number) {
  // Waldgrund starts beyond the avenue. Seed loose clumps here, leaving
  // gaps along the foot of the wall and the strip beside the right kerb.
  const grass = seeded(1936 + from)
  site.body.level = 2
  for (let s = Math.max(-56, from) + 0.4; s < to - 0.7; s += 0.43 + grass() * 1.23) {
    const right = s > 9 && grass() < 0.34
    const side = right ? 5.85 + 1.55 * grass() : -7.2 + 0.12 * grass()
    const { p } = site.frame(s, side)
    const length = 0.16 + 0.32 * grass() ** 2
    for (let i = 0; i < 7; i++) {
      const u = (grass() - 0.5) * 0.63
      const v = (grass() - 0.5) * 0.15
      const color = [0x697136, 0x82934e, 0x98954a, 0x6a843b, 0xc0ad66][Math.floor(grass() * 5)]
      const [x, y, z] = p(u, 0, v)
      const h = site.ground(x, z) - y
      site.body.face(
        p(u - 0.024, h - 0.052, v),
        p(u + 0.023, h - 0.044, v),
        p(u + 0.24 * (grass() - 0.37), h + length * (0.55 + 0.54 * grass()), v + 0.17 * (grass() - 0.5)),
        null,
        color,
      )
    }
  }
  for (const [s, r] of [
    [40.1, 8.18],
    [83.3, 7.73],
    [122.5, 8.48],
    [179, 7.7],
    [216.7, 7.53],
    [267.7, 7.13],
    [287.8, 7.84],
  ]) {
    if (s < from || s >= to) continue
    site.body.level = 2
    stack(site, s, r)
    bramble(site, s + 1.6, r, 0.84, 1.09, 10)
  }
  const { rand } = site
  for (let i = Math.max(29, from + 2); i < to - 2; i += 6 + rand() * 9) {
    const wide = 1 + rand() * 0.8
    for (let k = 0; k < 4; k++)
      bramble(site, i + k * 1.65 - 2, 8.2 + rand() * 2.75, 0.56 + rand() * 1.4, wide, 10)
  }
}
