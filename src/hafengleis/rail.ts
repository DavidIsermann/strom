import { Frame, type Harbour, type Plan, type Point, white } from './geometry'
import { Skin } from './surfaces'

// OpenStreetMap ways 196964361 and 261314457 end at the existing rails in
// krefeld/freight. Complete the short length between there and the two stops.
// At the crossings the flangeways sink into the paving before the bike path.
function track(site: Harbour, station: number, points: Plan[], embedded = false) {
  const samples: Plan[] = []
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1],
      [u, v] = points[i]
    const n = Math.ceil(Math.hypot(u - x, v - z) / 2.45)
    for (let k = 0; k < n; k++) samples.push([x + ((u - x) * k) / n, z + ((v - z) * k) / n])
  }
  samples.push(points[points.length - 1])
  const b = site.batch(station)
  const edges = samples.map(([x, z], i) => {
    const [a, c] = samples[Math.max(i - 1, 0)],
      [d, e] = samples[Math.min(i + 1, samples.length - 1)]
    const len = Math.hypot(d - a, e - c),
      dx = (c - e) / len,
      dz = (d - a) / len
    const level = site.ground(x, z) + 0.078
    // The cut bank can fall away appreciably on the river side. Keep the
    // running faces level and tie the edge of the bed back to the terrain.
    return (r: number, h: number): Point => {
      const u = x + dx * r,
        v = z + dz * r
      const y = Math.abs(r) > 1 ? site.ground(u, v) + 0.059 : level
      return [u, y + h, v]
    }
  })
  for (let i = 1; i < edges.length; i++) {
    const a = edges[i - 1],
      d = edges[i]
    const bed = embedded ? Skin.Concrete : Skin.Track
    const v = i % 2 ? 0.5 : 1
    // Drop just the two shoulders, keeping both steel webs seated on
    // the same sleeper even where the bank begins to slope very sharply.
    for (const r of [-1.6, -1, 1, 1.6]) {
      const u = (r + 1.6) / 3.2
      const n = b.vertex(a(r, 0), white, bed, u, v - 0.5, 0.82)
      b.vertex(d(r, 0), white, bed, u, v, 0.82)
      if (r > -1.6) b.link(n - 2, n, n + 1, n - 1)
    }
    for (const s of [-1, 1]) {
      const r = s * 0.752,
        h = embedded ? 0.042 : 0.1
      b.face(a(r - 0.043, h), a(r + 0.043, h), d(r + 0.043, h), d(r - 0.043, h), 0xb6b5ad)
      b.level = 1
      b.face(
        a(r - 0.095, 0.016),
        a(r + 0.095, 0.016),
        d(r + 0.095, 0.016),
        d(r - 0.095, 0.016),
        0x483a32,
      )
      for (const k of [-1, 1]) {
        const p = r + 0.032 * k
        if (k > 0) b.face(a(p, 0), d(p, 0), d(p, h), a(p, h), 0x734835)
        else b.face(d(p, 0), a(p, 0), a(p, h), d(p, h), 0x734835)
      }
      b.level = 0
    }
    for (const s of [-1, 1]) {
      const l = s * 1.6,
        r = s * 1.78
      const toe = (p: Point): Point => [p[0], site.ground(p[0], p[2]) - 0.08, p[2]]
      if (s > 0) b.face(toe(a(r, 0)), toe(d(r, 0)), d(l, 0), a(l, 0), 0x877967)
      else b.face(toe(d(r, 0)), toe(a(r, 0)), a(l, 0), d(l, 0), 0x877967)
    }
  }
}

// Fixed steel stop, timber beam, Sh 2 plate on the track-facing side.
function stop(site: Harbour, s: number, x: number, z: number, angle: number) {
  const f = new Frame(site.batch(s), site.ground, x, z, angle)
  f.box(0, 1.12, 0, 0.32, 0.36, 2.7, 0x71442d)
  f.box(0.18, 1.13, 0, 0.085, 0.29, 2.62, 0x403e39)
  for (const r of [-0.752, 0.752]) {
    f.box(-0.19, 0.55, r, 0.18, 1.38, 0.19, 0x634537)
    f.box(0.91, 0.18, r, 2.63, 0.19, 0.2, 0x574236)
    for (const q of [-1, 1]) {
      const l = r + q * 0.087,
        a = q < 0 ? 2.16 : -0.12,
        c = q < 0 ? -0.12 : 2.16
      const lo = q < 0 ? 0.12 : 0.87,
        hi = 0.99 - lo
      f.face([a, lo, l], [c, hi, l], [c, hi + 0.21, l], [a, lo + 0.21, l], 0x835338)
    }
    f.face(
      [-0.12, 1.08, r + 0.09],
      [2.16, 0.33, r + 0.09],
      [2.16, 0.33, r - 0.09],
      [-0.12, 1.08, r - 0.09],
      0x8c604b,
    )
  }
  f.box(0, 1.6, 0, 0.085, 0.84, 0.082, 0x423e38)
  f.box(0, 1.86, 0, 0.09, 0.55, 0.79, 0xcac9be)
  f.box(0, 1.86, 0, 0.1, 0.445, 0.69, 0xb73228)
  f.b.level = 2
  for (const r of [-1, -0.48, 0.48, 1]) f.box(0, 1.14, r, 0.52, 0.06, 0.06, 0x9a9281)
}

function crossing(site: Harbour, s: number, r: number) {
  const f = site.at(s, r)
  f.post(0, 0, -0.21, 3.8, 0.065, 0x797e7a)
  // Narrow boards set at 60 degrees in an X. Red ends, white middle.
  for (const k of [-1, 1]) {
    const panel = (a: number, b: number, color: number) => {
      const p = (u: number, v: number): Point => [
        k * 0.031,
        3.1 + u * 0.866 - v * k * 0.5,
        u * k * 0.5 + v * 0.866,
      ]
      f.face(p(a, -0.087), p(a, 0.087), p(b, 0.087), p(b, -0.087), color)
      f.face(p(a, 0.087), p(a, -0.087), p(b, -0.087), p(b, 0.087), 0x9c9e97)
    }
    panel(-0.77, -0.44, 0xbc3027)
    panel(-0.44, 0.44, 0xf5f2e7)
    panel(0.44, 0.77, 0xbc3027)
  }
}

export function harbourRail(site: Harbour) {
  track(site, 16263, [
    [-6921, -12657.4],
    [-6981, -12686],
  ])
  track(site, 16263, [
    [-6920, -12661],
    [-6977, -12688],
  ])
  stop(site, 16233, -6922.6, -12658.2, -2.69)
  stop(site, 16234, -6921.8, -12661.85, -2.69)
  // Approach to the active terminal turnout, either side of the right of way.
  track(
    site,
    16312,
    [
      [-6976.3, -12625.4],
      [-6993.7, -12653.4],
      [-7001.3, -12665.2],
      [-7008.8, -12673.3],
      [-7017, -12682],
    ],
    true,
  )
  track(
    site,
    16352,
    [
      [-7029.65, -12694.58],
      [-7036.1, -12700.3],
      [-7050.3, -12711.3],
      [-7063, -12721.1],
    ],
    true,
  )
  crossing(site, 16321, -4.45)
  // Second dead end at the western abutment. The first is already modelled.
  stop(site, 16902, -7537.3, -12652.32, -2.25)
  track(site, 16912, [
    [-7541.9, -12643.2],
    [-7547.4, -12649.7],
    [-7556.2, -12660.1],
  ])
  stop(site, 16912, -7541.91, -12643.2, -2.27)
  // Follow the outside of the eased bend around Hafenstraße. The simulator
  // replaces several level crossings and the switch with a single curved road.
  track(
    site,
    17112,
    [
      [-7588, -12517],
      [-7599, -12516.7],
      [-7620.3, -12518],
      [-7657.6, -12521.1],
      [-7668, -12520.4],
      [-7681, -12517.2],
      [-7697, -12511.8],
      [-7707, -12510.1],
      [-7717, -12510.4],
      [-7727, -12512.2],
      [-7743.8, -12519.35],
      [-7759.5, -12520.7],
      [-7772.5, -12521.4],
      [-7793.9, -12522.9],
      [-7816.3, -12525.9],
      [-7827.8, -12528.5],
      [-7840, -12532.5],
    ],
    true,
  )
  crossing(site, 17087, -4.81)
  crossing(site, 17161, -4.5)
}
