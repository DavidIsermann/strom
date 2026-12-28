import { Builder, outline, type Vec, type Plan } from './geometry'

export const ivory = 0xfffcf2,
  enamel = 0xe7ede9,
  steel = 0x9daeb2,
  rubber = 0x192a34
export const teak = 0xac7751,
  orange = 0xf05a23

export function rail(b: Builder, points: Vec[], height = 1, paint = enamel) {
  if (!b.detail) return
  const raised = ([x, y, z]: Vec, h: number): Vec => [x, y + h, z]
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      c = points[i]
    b.beam(raised(a, height), raised(c, height), 0.057, paint)
    if (b.detail < 2) continue
    b.beam(raised(a, height * 0.52), raised(c, height * 0.52), 0.031, steel)
    const count = Math.ceil(Math.hypot(a[0] - c[0], a[2] - c[2]) / 2.45)
    for (let j = 0; j < count; j++) {
      const t = j / count
      const p: Vec = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t]
      b.beam(p, raised(p, height), 0.048, enamel)
    }
  }
  if (b.detail === 2) b.beam(points.at(-1)!, raised(points.at(-1)!, height), 0.048, enamel)
}

export function buoy(b: Builder, x: number, y: number, z: number) {
  if (b.detail < 2) return
  function rim(i: number): Vec {
    const a = (i * Math.PI) / 6
    return [x, y + Math.sin(a) * 0.31, z + Math.cos(a) * 0.31]
  }
  for (let i = 0; i < 12; i++) b.beam(rim(i), rim(i + 1), 0.098, i % 3 ? orange : ivory)
}

export function bollard(b: Builder, x: number, y: number, z: number, paint = rubber) {
  if (b.detail < 2) return
  b.beam([x, y, z], [x, y + 0.38, z], 0.16, paint, 6)
  b.box(x, y + 0.4, z, 0.36, 0.09, 0.53, paint)
}

/** A continuous strip of raked windows, with narrow recessed glazing bars. */
export function glazing(
  b: Builder,
  plan: Plan,
  sill: number,
  top: number,
  rake: number,
  spacing: number,
  level = 0.055,
) {
  const lower = outline(plan, sill)
  const upper = outline(plan, top, 1.035, 0, rake)
  const panes = [0x517888, 0x3f6474, 0x59808d, 0x4b6a77, 0x375661]
  for (let i = 0; i < lower.length; i++) {
    const j = (i + 1) % lower.length
    const a = lower[i],
      c = lower[j],
      d = upper[i],
      e = upper[j]
    const len = Math.hypot(c[0] - a[0], c[2] - a[2])
    const count = b.detail ? Math.max(1, Math.round(len / spacing)) : 1
    const edge = (p: Vec, q: Vec, t: number): Vec => [
      p[0] + (q[0] - p[0]) * t,
      p[1],
      p[2] + (q[2] - p[2]) * t,
    ]
    for (let k = 0; k < count; k++) {
      const l = edge(a, c, k / count),
        r = edge(d, e, k / count)
      const u = edge(a, c, (k + 1) / count),
        v = edge(d, e, (k + 1) / count)
      // Groups of tables, then a dark pair of panes behind a partition.
      const bay = (k + i + Math.floor(sill)) % 11
      const light = !b.detail ? 0.68 : bay > 8 ? 0.09 : bay < 4 ? 0.93 : 0.58
      b.pane(u, l, r, v, panes[(i + 3 * k) % panes.length], level * light)
      if (b.detail) b.beam(l, r, k % 3 === 0 ? 0.097 : 0.052, k % 3 === 0 ? enamel : rubber)
    }
  }
}

/** Low retractable bridge, with projecting roof and wrap-around windscreen. */
export function pilotHouse(b: Builder, z: number, y: number, halfWidth: number, trim: number) {
  const cabin: Plan = [
    [z - 2, halfWidth - 0.45],
    [z - 1.6, halfWidth],
    [z + 1.15, halfWidth],
    [z + 2, halfWidth - 1.1],
  ]
  b.band(cabin, y, y + 0.83, 1, 1, ivory)
  b.band(cabin, y + 0.83, y + 0.96, 1.025, 1.025, trim)
  glazing(b, cabin, y + 0.96, y + 2.03, 0.26, 1.4)
  const roof: Plan = cabin.map(([p, w]) => [p + 0.26 + (p < z ? -0.19 : 0.19), w + 0.32])
  b.deck(roof, y + 2.03, steel, 1, 0, true)
  b.band(roof, y + 2.03, y + 2.22, 1, 1, enamel)
  b.deck(roof, y + 2.22, ivory)
  if (b.detail) {
    b.beam([0, y + 2.2, z], [0, y + 2.72, z], 0.19, steel, 6)
    b.box(0, y + 2.78, z, 2.1, 0.14, 0.26, ivory)
    b.beam([1, y + 2.2, z - 1], [1, y + 3.45, z - 1], 0.036, rubber)
    b.beam([-1, y + 2.2, z - 1], [-1, y + 3.2, z - 1], 0.036, rubber)
    for (const side of [-1, 1]) {
      b.box(
        side * (halfWidth + 0.21),
        y + 2.27,
        z + 0.38,
        0.22,
        0.24,
        0.4,
        side > 0 ? 0xbd271d : 0x148b64,
      )
    }
  }
}

export function ensign(b: Builder, z: number, y: number) {
  if (!b.detail) return
  b.beam([0, y, z], [0, y + 2.65, z - 0.6], 0.046, steel)
  for (const sign of [-1, 1]) {
    for (const [j, paint] of [0x201f23, 0xba281c, 0xe6a923].entries()) {
      const h = y + 2.59 - j * 0.23
      const a: Vec = [0, h, z - 0.55],
        c: Vec = [0.19, h - 0.13, z - 2.02]
      const d: Vec = [0.19, h - 0.36, z - 2.02],
        e: Vec = [0, h - 0.23, z - 0.55]
      if (sign > 0) b.quad(a, c, d, e, paint)
      else b.quad(e, d, c, a, paint)
    }
  }
}

/** Small silhouettes for the open terrace. Seats face the bow. At the rail
 * the standing figures look outboard, elbows resting on the handrail. */
export function guest(b: Builder, x: number, z: number, shirt: number, standing = false) {
  const side = Math.sign(x)
  const hip = standing ? 0.9 : 0.55
  const p = (right: number, h: number, forward: number): Vec =>
    standing ? [x + side * forward, 6.38 + h, z - side * right] : [x + right, 6.38 + h, z + forward]
  const skin = z > 0 ? 0x9a5d40 : 0xd4966b
  const hair = x < -2 ? 0x503626 : 0x332525
  b.beam(p(0, hip - 0.04, 0), p(0, hip + 0.5, 0.12), 0.2, shirt, 6)
  b.beam(p(0, hip + 0.51, 0.15), p(0, hip + 0.77, 0.16), 0.138, skin, 6)
  b.beam(p(0, hip + 0.68, 0.14), p(0, hip + 0.81, 0.12), 0.15, hair, 6)
  for (const sign of [-1, 1]) {
    const knee = p(sign * 0.12, 0.49, standing ? 0 : 0.45)
    const elbow = p(sign * 0.24, hip + 0.17, 0.25)
    b.beam(p(sign * 0.1, hip, 0), knee, 0.1, 0x354556)
    b.beam(knee, p(sign * 0.13, 0.04, standing ? -0.07 : 0.38), 0.088, 0x354556)
    b.beam(p(sign * 0.17, hip + 0.46, 0.1), elbow, 0.086, shirt)
    b.beam(elbow, p(sign * 0.16, hip + 0.22, 0.49), 0.068, skin)
  }
}
