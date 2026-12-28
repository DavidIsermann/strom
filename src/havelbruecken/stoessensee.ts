import { wash } from '../bridges/dusk'
import { mix, seeded, Path } from '../world/path'
import { eastAbutment, endFrame, sheeting } from './landpfeiler'
import { cross, handrail, lamp, pos, shift, sides, type Ground, type Site } from './model'
import survey from './survey.json'
import {
  at,
  axis,
  bow,
  chord,
  dark,
  edge,
  fillet,
  pitch,
  plate,
  ribs,
  teal,
  upper,
  web,
  type Point,
} from './tragwerk'

function arch(site: Site, d: number, sign: number) {
  const { core, detail, fine } = site
  const sections = 42
  function section(i: number) {
    const t = i / sections
    const s = sign * mix(0.45, pitch * 7, t ** 1.25)
    const h = bow(s)
    const slope = (sign * (bow(Math.abs(s) + 0.04) - bow(Math.abs(s) - 0.04))) / 0.08
    const size = mix(0.76, 0.36, t)
    // At the shoe itself the clamped curve has only half a difference.
    const rise = i ? slope : sign * 1.8
    const half = size / (2 * Math.hypot(1, rise))
    const f = at(s)
    return { top: pos(f, d, h + half, -rise * half), base: pos(f, d, h - half, rise * half) }
  }
  const across = pos(axis, 1).sub(pos(axis, 0))
  let a = section(0)
  for (let i = 1; i <= sections; i++) {
    const b = section(i)
    // One wide upper plate, but two separate lower flanges with an open slot.
    core.bar(a.top, b.top, 0.71, 0.1, edge, true)
    for (const side of sides) {
      const near = (p: typeof a.top, q = 0.215) => p.clone().addScaledVector(across, side * q)
      core.bar(near(a.base), near(b.base), 0.29, 0.1, edge, true)
      detail.bar(near(a.base, 0.29), near(b.top, 0.29), 0.075, 0.085, teal)
      fine.bar(near(b.base, 0.29), near(b.top, 0.29), 0.085, 0.09, edge)
    }
    a = b
  }
  for (let i = 1; i <= 5; i++) {
    const s = sign * pitch * i
    const y = bow(s)
    core.block(at(s), d, (y + chord(s)) / 2, 0.235, 0.47, chord(s) - y, teal, true)
    // Hollow-edged foot of the post on the rising flange.
    const slope = (bow(s + 0.04) - bow(s - 0.04)) / 0.08
    const node: Point = [s, y + 0.17 * Math.hypot(1, slope)]
    const room = Math.min(0.85, 0.62 * (chord(s) - node[1]))
    if (room > 0.12)
      for (const k of sides) {
        const run = (k * 0.62 * Math.min(1, room / 0.6)) / Math.hypot(1, slope)
        fillet(detail, d, 0.46, node, [run, run * slope], [0, room], teal)
      }
  }
}

/** Closed web plates between the five members, cast socket and ribbed base. */
function shoe(site: Site, d: number) {
  const { core, detail } = site
  const fan: Point[] = [
    [0.72, -16.25],
    [1.5, -15.05],
    [0.8, -14.7],
    [0.38, -14.6],
  ]
  plate(core, d, 0.6, [...fan, ...fan.map(([s, h]): Point => [-s, h]).reverse()], web)
  const cup: Point[] = [
    [0.26, -16.92],
    [0.6, -16.62],
    [0.77, -16.33],
    [0.77, -16.2],
  ]
  plate(core, d, 0.82, [...cup, ...cup.map(([s, h]): Point => [-s, h]).reverse()], teal)
  const p = (h: number) => pos(axis, d, h)
  core.tube(p(-17.52), p(-17.44), 0.8, dark, 16)
  core.tube(p(-17.44), p(-16.88), 0.44, dark, 10, 0.2)
  for (let i = 0; i < 4; i++) {
    // Four fins through the hub make the eight ribs on the drawing.
    const angle = (i * Math.PI) / 4
    const x = Math.cos(angle),
      z = Math.sin(angle)
    const q = (r: number, h: number, t: number) => pos(axis, d + r * z + t * x, h, r * x - t * z)
    const ring = (t: number) => [
      q(-0.76, -17.44, t),
      q(-0.2, -16.94, t),
      q(0.2, -16.94, t),
      q(0.76, -17.44, t),
    ]
    detail.sweep(ring(-0.035), ring(0.035), teal)
  }
}

function girder(site: Site, d: number) {
  const { core, detail, fine } = site
  core.box(at(-50), at(50), d, upper, 0.74, 0.43, teal, true, true)
  for (let i = -12; i <= 12; i++) {
    const s = pitch * i,
      f = at(s),
      y = chord(s)
    const width = i === 0 ? 0.54 : 0.26
    core.block(f, d, (y + upper) / 2, width, 0.45, upper - y, web, true)
    if (i === 0) {
      // The slender middle post is an open box, almost parallel-sided.
      const foot = -14.62
      for (const k of sides)
        core.bar(pos(f, d, foot, k * 0.35), pos(f, d, y, k * 0.27), 0.64, 0.1, edge, true)
      const panels = 11,
        step = (y - foot) / panels
      for (let j = 0; j < panels; j++) {
        const k = j % 2 ? 1 : -1
        const half = (n: number) => mix(0.33, 0.25, n / panels)
        for (const q of sides)
          detail.bar(
            pos(f, d + q * 0.27, foot + j * step, k * half(j)),
            pos(f, d + q * 0.27, foot + (j + 1) * step, -k * half(j + 1)),
            0.08,
            0.085,
            teal,
          )
      }
    }
    // Only the girder facing the approach needs its gussets from afar.
    const plates = d > 5 ? detail : fine
    // Diagonals meet at the lower chord in odd nodes and at the top in even ones.
    const odd = Math.abs(i) % 2 === 1
    const reach = Math.hypot(pitch, upper - y)
    const along = (k: number, a: number): Point => [
      (k * pitch * a) / reach,
      ((odd ? 1 : -1) * (upper - y) * a) / reach,
    ]
    const node: Point = [s, odd ? y : upper]
    const free = sides.filter((k) => Math.abs(i + k) <= 12)
    for (const k of free) fillet(plates, d, 0.61, node, [k * 1.25, 0], along(k, 1.25), web)
    if (free.length === 2) fillet(plates, d, 0.61, node, along(-1, 1.25), along(1, 1.25), web)
    if (Math.abs(i) <= 5 && i) {
      const depth = Math.min(odd ? 1.1 : 0.55, 0.8 * (y - bow(s)))
      if (depth > 0.15)
        for (const k of sides)
          fillet(plates, d, 0.6, [s, y], [k * (odd ? 0.78 : 0.5), 0], [0, -depth], web)
    }
    if (!odd) for (const k of free) fillet(plates, d, 0.6, [s, y], [k * 0.52, 0], [0, 0.6], web)
    if (i === 12) break
    const g = at(s + pitch),
      y2 = chord(s + pitch)
    core.bar(pos(f, d, y), pos(g, d, y2), 0.59, 0.37, teal, true)
    detail.bar(pos(f, d, y - 0.19), pos(g, d, y2 - 0.19), 0.73, 0.064, edge, true)
    detail.bar(pos(f, d, y + 0.19), pos(g, d, y2 + 0.19), 0.73, 0.064, edge)
    core.bar(pos(f, d, odd ? y : upper), pos(g, d, odd ? upper : y2), 0.37, 0.29, web, true)
    if (Math.abs(i) < 12)
      for (const k of sides)
        detail.block(f, d + k * 0.235, (y + upper) / 2, 0.32, 0.052, upper - y, edge, false)
  }
  // Double post at the upper-chord hinge of the western suspended span.
  const hinge = at(-7 * pitch)
  const lower = chord(hinge.distance)
  core.block(shift(hinge, -0.46), d, (upper + lower) / 2, 0.23, 0.45, upper - lower, web, true)
  detail.tube(pos(hinge, d - 0.47, upper, -0.23), pos(hinge, d + 0.47, upper, -0.23), 0.36, dark, 12)
  for (const k of sides) arch(site, d, k)
  shoe(site, d)
}

function bracing(site: Site) {
  const { core, detail, fine } = site
  for (let i = -12; i <= 12; i++) {
    const s = i * pitch,
      f = at(s)
    core.block(f, 0, -0.96, 0.28, 23.96, 0.56, teal, true)
    detail.block(f, 0, -1.26, 0.4, 23.96, 0.07, edge)
    for (const k of sides) {
      const outer = 8.775 * k,
        inner = 2.925 * k
      const mid = (inner + outer) / 2
      // Curved brackets under the projecting walks.
      let prev = pos(f, outer, -3.23)
      for (let j = 1; j <= 6; j++) {
        const angle = (j * Math.PI) / 12
        const next = pos(f, k * (8.775 + 3.1 * (1 - Math.cos(angle))), -3.23 + 2.56 * Math.sin(angle))
        detail.bar(prev, next, 0.207, 0.185, edge, true)
        prev = next
      }
      if (i === 12) continue
      const g = at(s + pitch),
        h = chord(s),
        h2 = chord(s + pitch)
      detail.bar(pos(f, outer, h), pos(g, inner, h2), 0.13, 0.14, dark)
      detail.bar(pos(f, inner, h), pos(g, outer, h2), 0.13, 0.14, dark)
      detail.bar(pos(f, outer, h), pos(f, inner, h), 0.17, 0.23, teal)
      for (const d of [outer, inner]) {
        detail.bar(pos(f, d, h + 0.2), pos(f, mid, upper - 0.18), 0.17, 0.16, teal)
        if (Math.abs(i) <= 5) {
          const y = i ? bow(s) : -14.6
          if (d === outer && i) detail.bar(pos(f, outer, y), pos(f, inner, y), 0.16, 0.19, web)
          fine.bar(pos(f, d, y), pos(f, mid, (h + y) / 2), 0.105, 0.12, edge)
          fine.bar(pos(f, d, h), pos(f, mid, (h + y) / 2), 0.105, 0.12, edge)
        }
      }
      if (i >= -6 && i < 6) {
        // Follow the arch ring, not a straight diagonal through its flange.
        const m = at(s + pitch / 2)
        for (const [a, b] of [
          [inner, outer],
          [outer, inner],
        ]) {
          detail.bar(pos(f, a, bow(s)), pos(m, mid, bow(m.distance)), 0.128, 0.128, web)
          detail.bar(pos(m, mid, bow(m.distance)), pos(g, b, bow(g.distance)), 0.128, 0.128, web)
        }
      }
    }
  }
  for (let i = -5; i <= 5; i++) {
    core.box(at(-50), at(50), i * 1.49, -0.56, 0.156, 0.38, dark)
    detail.box(at(-50), at(50), i * 1.49, -0.75, 0.28, 0.05, teal)
  }
  // Lattice tie just above the shoes, curved into the sockets.
  for (const k of sides) {
    const p = (d: number, h: number) => pos(axis, k * d, h)
    core.bar(p(3.2, -15.72), p(8.5, -15.72), 0.24, 0.1, teal, true)
    core.bar(p(4.2, -16.27), p(7.5, -16.27), 0.24, 0.1, teal, true)
    for (const [d, q] of [
      [3.2, 1],
      [8.5, -1],
    ]) {
      detail.bar(p(d, -16.62), p(d + q * 0.36, -16.38), 0.24, 0.09, teal)
      detail.bar(p(d + q * 0.36, -16.38), p(d + q, -16.27), 0.24, 0.09, teal)
    }
    for (let i = 0; i < 6; i++) {
      const d = 4.2 + i * 0.55
      detail.bar(p(d, -16.27), p(d, -15.72), 0.1, 0.08, edge)
      detail.bar(p(d, i % 2 ? -15.72 : -16.27), p(d + 0.55, i % 2 ? -16.27 : -15.72), 0.1, 0.08, edge)
    }
  }
  // Utility pipes slung between the paired trusses.
  for (const k of sides) {
    const d = k * 5.85
    detail.tube(pos(at(-50), d, -2.16), pos(at(50.75), d, -2.16), 0.42, 0x405655, 10)
    for (let i = -11; i < 12; i++) {
      const f = at(i * pitch)
      fine.tube(pos(f, d, -2.16, -0.065), pos(f, d, -2.16, 0.065), 0.47, 0x75837b)
      fine.block(f, d, -1.49, 0.14, 0.12, 0.6, teal)
    }
  }
}

/** Rough-hewn bearing stones on the slender battered pier at the water. */
function middlePier(site: Site) {
  const { core, detail } = site
  const random = seeded(2434)
  const y = (n: number) => n - axis.y
  const section = (d: number, half: number, foot: number) => [
    pos(axis, d, y(2.12), -half),
    pos(axis, d, y(2.12), half),
    pos(axis, d, y(-1.7), foot),
    pos(axis, d, y(-1.7), -foot),
  ]
  core.sweep(section(10.4, 1.42, 1.86), section(-10.4, 1.42, 1.86), 0x817968)
  core.block(axis, 0, y(1.98), 3, 21, 0.3, 0x98958d)
  for (const d of ribs) {
    const n = 14
    const rings = [
      [2.08, 1.24],
      [2.5, 1.27],
      [2.78, 1.2],
      [2.96, 1.04],
    ].map(([h, r], j) =>
      Array.from({ length: n }, (_, i) => {
        const t = (i * 2 * Math.PI) / n,
          q = r + (j < 3 ? 0.13 : 0.03) * (random() - 0.5)
        return pos(axis, d + q * Math.sin(t), y(h), q * Math.cos(t))
      }),
    )
    const middle = pos(axis, d, y(2.96))
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      for (let k = 0; k < 3; k++) {
        const paint = [0x827565, 0x817968, 0x8b8880][(i + 2 * k) % 3]
        core.quad(rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i], paint)
      }
      if (i % 2 === 0) core.quad(middle, rings[3][i], rings[3][j], rings[3][(i + 2) % n], 0x98958d)
    }
  }
  // Ashlar joints of the granite facing, seen across the water and the bank.
  for (const k of sides)
    for (let row = 0; row < 3; row++)
      for (let d = -10.2 + (row % 2) * 0.6; d < 10.1; d += 1.2) {
        const h = 1.62 - row * 0.52
        detail.block(
          shift(axis, k * mix(1.42, 1.86, (2.12 - h) / 3.82)),
          d + 0.55,
          y(h),
          0.1 + 0.07 * random(),
          1.17,
          0.49,
          [0x8c8a83, 0x827565, 0x817968][Math.floor(random() * 3)],
        )
      }
}

/** Embankment end, across the navigable channel. */
function westAbutment(site: Site, ground: Ground) {
  const { core, detail, fine } = site
  const random = seeded(1909)
  const k = -1
  const f = at(k * 50),
    h = chord(50)
  const base = Math.min(ground(f.x, f.z) - 2, 6) - f.y
  const cap = h - 1.11
  core.block(shift(f, 5.5 * k), 0, (cap + base) / 2, 14.4, 24.6, cap - base, 0x817968)
  core.block(shift(f, 7.36 * k), 0, cap / 2, 12.7, 24.5, -cap, 0xa89880)
  core.block(f, 0, cap - 0.12, 3.8, 24.84, 0.32, 0xcac8c0)
  for (const d of ribs) {
    core.block(f, d, h - 0.57, 1.38, 1.28, 1.15, dark)
    detail.block(f, d, h - 0.83, 1.7, 1.51, 0.19, teal, true)
    detail.block(f, d, h - 0.34, 1.68, 1.47, 0.2, edge, true)
  }
  // Split granite courses on the face and two flanking buttresses.
  const facing = cross(shift(f, -1.716 * k))
  for (let i = 0; i < 18; i++) {
    const y = cap - 0.65 - i * 0.65
    for (let x = -12.3; x < 12.28;) {
      const width = Math.min(12.3 - x, 0.88 + random() * 1.14)
      if (width > 0.05)
        fine.block(
          shift(facing, x + width / 2),
          0,
          y,
          width - 0.024,
          0.09 + random() * 0.12,
          0.624,
          [0x989588, 0x998e7c, 0x8c8a83, 0x96948a, 0x827565][Math.floor(random() * 5)],
        )
      x += width
    }
  }
  for (const d of sides) {
    const end = shift(f, 1.37 * k, 11.46 * d)
    core.block(end, 0, (base + 1.23) / 2, 6.52, 1.93, 1.23 - base, 0x989588)
    core.block(end, 0, 1.26, 6.77, 2.19, 0.25, 0xcac8c0)
    for (let i = 0; i < 21; i++)
      detail.block(
        end,
        0,
        0.7 - i * 0.76,
        6.58 + random() * 0.12,
        2 + random() * 0.08,
        0.737,
        i % 3 ? 0xa89880 : 0x998e7c,
      )
  }
}

// The narrow climbing path along the abutment is set into the measured slope.
function hillside(site: Site, ground: Ground) {
  const pts = survey.hillside.slice(1).map(([x, z]) => ({ x, z, y: ground(x, z) + 0.13 }))
  const path = new Path(pts, false)
  const count = Math.ceil(path.length / 1.76)
  for (let i = 0; i < count; i++) {
    const a = path.at((i * path.length) / count, 1.8),
      b = path.at(((i + 1) * path.length) / count, 1.8)
    for (const f of [a, b]) f.y = ground(f.x, f.z) + 0.125
    site.detail.box(a, b, 0, -0.24, 1.52, 0.46, 0x998e7c, true)
    site.detail.box(a, b, 0.75, -0.568, 0.21, 1.27, 0x817968, true)
    site.detail.block(a, 0.75, 0.49, 0.067, 0.069, 1.01, 0x484f48)
    handrail(site.detail, pos(a, 0.75, 0.994), pos(b, 0.75, 0.994), 0x414f49, 0.039)
    handrail(site.fine, pos(a, 0.75, 0.524), pos(b, 0.75, 0.524), 0x4c554d, 0.028)
  }
}

function roadway(site: Site) {
  const { core, detail, fine } = site
  core.box(at(-60), at(84), 0, -0.225, 24.3, 0.41, 0x55575a, true)
  for (let n = -2; n <= 2; n++) {
    if (!n) continue
    for (let s = -53; s < 65; s += 9)
      detail.box(
        at(s),
        at(s + 3),
        Math.sign(n) * (Math.abs(n) - 0.5) * 3.2,
        -0.01,
        0.135,
        0.022,
        0xd3cfc3,
      )
  }
  for (const k of sides) {
    core.box(at(-59), at(76), k * 10.08, 0.025, 4.14, 0.23, 0x989588, true)
    const d = k * 12
    core.box(at(-50), at(50), d, -0.66, 0.25, 0.13, teal)
    core.box(at(-50), at(50), d, -0.14, 0.25, 0.14, edge)
    core.box(at(-50), at(50), d, 1.26, 0.116, 0.111, teal)
    detail.box(at(-50), at(50), d, 0.24, 0.082, 0.084, teal)
    for (let i = 0; i <= 24; i++) {
      const s = -50 + i * pitch
      core.block(at(s), d, 0.48, 0.12, 0.18, 1.68, teal)
      if (i === 24) continue
      for (let j = 0; j < 9; j++) {
        const f = at(s + (j * pitch) / 9)
        for (const q of sides)
          detail.bar(
            pos(f, d, -0.4 + q * 0.229),
            pos(f, d, -0.4 - q * 0.229, pitch / 9),
            0.088,
            0.057,
            edge,
          )
      }
      for (let j = 1; j < 24; j++) fine.block(at(s + (j * pitch) / 24), d, 0.72, 0.035, 0.038, 1, web)
    }
    for (let i = 0; i < 290; i++)
      fine.block(at(-49.94 + i * 0.345), k * 10.4, -0.491, 0.097, 3.09, 0.135, dark)
    for (const s of [-33, 0, 33]) lamp(site, at(s), k * 8.52, -k * 2.15, 8.35)
  }
  // Inspection catwalk below the tie, with a projecting refuge.
  const walk = cross(at(15))
  detail.block(walk, 0, -4.18, 20.68, 1.08, 0.12, dark)
  for (const k of sides) {
    for (let i = -10; i <= 10; i += 2)
      fine.block(shift(walk, i), k * 0.49, -3.69, 0.06, 0.065, 1.09, teal)
    for (const y of [-3.61, -3.14])
      handrail(fine, pos(walk, k * 0.49, y, -10.31), pos(walk, k * 0.49, y, 10.31), edge, 0.033)
  }
}

export function stoessensee(site: Site, course: Path, ground: Ground) {
  roadway(site)
  middlePier(site)
  westAbutment(site, ground)
  eastAbutment(site, ground)
  sheeting(site)
  hillside(site, ground)
  site.core.light.use(wash(3, 14, true), () => {
    for (const d of ribs) girder(site, d)
    bracing(site)
    endFrame(site)
  })
  // Independent light on the lower road. The deck lamps are too high for the rider.
  const middle = site.center.distance
  for (const k of sides) {
    const f = course.at(middle + k * 10)
    const foot = pos(f, -6.84)
    const bottom = Math.min(ground(foot.x, foot.z) - 0.15, foot.y - 0.2)
    site.detail.tube(pos(f, -6.84, bottom - foot.y), pos(f, -6.84, 0.46), 0.175, 0x505c58)
    lamp(site, f, -6.84, 2.35, 6.82)
  }
}
