import { Vector3 } from 'three'
import { clamp, mix, seeded } from '../world/path'
import { sides, type Batch, type Ground, type Site } from './model'
import {
  at,
  axis,
  chord,
  dark,
  edge,
  face,
  level,
  pitch,
  plate,
  ribs,
  teal,
  upper,
  web,
} from './tragwerk'

// East abutment after sheet 29/30, figures 1 and 18 to 20, in the Zeitschrift
// für Bauwesen, 1911. Heights are NHN − 29.38 m. Width in plan 26.05 m, split
// into 5.00 | 4.35 | 1.50 | 4.35 | 1.50 | 4.35 | 5.00 m.
export const cap = 16.54
export const piers = [
  [-13.025, -8.025],
  [-3.675, -2.175],
  [2.175, 3.675],
  [8.025, 13.025],
]
export const bays = [-5.85, 0, 5.85]
const radius = 4.35 / 2
const outer = 13.025
const inner = 8.025
const back = 52.29
const wall = 50.69
// The face flares towards the foot, in three steps.
const flare = [
  [cap, 49.24],
  [11.18, 48.43],
  [9.01, 47.83],
  [6.1, 46.57],
  [2.3, 44.71],
]
export function front(y: number) {
  let i = 1
  while (i < flare.length - 1 && flare[i][0] > y) i++
  const [y0, s0] = flare[i - 1],
    [y1, s1] = flare[i]
  return mix(s0, s1, clamp((y - y0) / (y1 - y0), 0, 1))
}

const granite = [0x817968, 0x8c8a83, 0x827565, 0x8b8880, 0x72695e]
const boulders = [0x817968, 0x8c8a83, 0x656765, 0x998e7c, 0x72695e, 0x80817c, 0x827565]
const concrete = 0x747877
const joint = 0x656765
const dressed = 0xa49f94

const east = new Vector3(axis.dx, 0, axis.dz)
const west = east.clone().negate()
const south = new Vector3(-axis.dz, 0, axis.dx)
const up = new Vector3(0, 1, 0)
const down = new Vector3(0, -1, 0)
type Surface = (u: number, v: number) => Vector3

/** A rock-faced stone with sloping margins on an otherwise closed wall. */
function boss(g: Batch, corners: Vector3[], n: Vector3, raise: number, bevel: number, paint: number) {
  const [a, b, c, d] = corners
  const ring = b.clone().sub(a).cross(c.clone().sub(a)).dot(n) < 0 ? [a, d, c, b] : corners
  const mid = a.clone().add(b).add(c).add(d).multiplyScalar(0.25)
  const crown = ring.map((p) => {
    const v = mid.clone().sub(p)
    return p
      .clone()
      .addScaledVector(v, Math.min(0.4, bevel / v.length()))
      .addScaledVector(n, raise)
  })
  g.quad(crown[0], crown[1], crown[2], crown[3], paint)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    g.quad(ring[i], ring[j], crown[j], crown[i], paint)
  }
}

/** Coursed blocks from the top down, with staggered joints. */
function courses(
  g: Batch,
  random: () => number,
  surface: Surface,
  n: Vector3,
  range: (y: number) => [number, number],
  top: number,
  bottom: number,
  visible: (p: Vector3) => boolean,
) {
  for (let y = top, row = 0; y > bottom; row++) {
    const low = y - 0.5 - 0.14 * random()
    const [from, to] = range((y + low) / 2)
    const count = Math.max(1, Math.round((to - from) / 1.12 + (row % 2 ? 0.5 : -0.1)))
    let u = 0
    for (let i = 1; i <= count; i++) {
      const v = i === count ? 1 : (i + 0.32 * (random() - 0.5)) / count
      const span = (t: number, h: number) => {
        const [a, b] = range(h)
        return surface(mix(a, b, t), h)
      }
      const gap = 0.012 / (to - from)
      const q = [
        span(u + gap, low + 0.012),
        span(v - gap, low + 0.012),
        span(v - gap, y - 0.012),
        span(u + gap, y - 0.012),
      ]
      const paint = granite[Math.floor(random() * granite.length)]
      const raise = 0.05 + 0.07 * random()
      if (visible(q[2]) || visible(q[3])) boss(g, q, n, raise, 0.085, paint)
      u = v
    }
    y = low
  }
}

/** Irregular fieldstones share jittered corners, so joints never cross. */
function fieldstones(
  g: Batch,
  random: () => number,
  surface: Surface,
  n: Vector3,
  [u0, u1]: number[],
  [v0, v1]: number[],
  keep: (u: number, v: number) => boolean,
  size = 0.66,
  raise = 0.07,
) {
  const nx = Math.max(1, Math.round((u1 - u0) / size)),
    ny = Math.max(1, Math.round((v1 - v0) / size))
  const nodes: [number, number][][] = []
  for (let j = 0; j <= ny; j++) {
    nodes.push([])
    for (let i = 0; i <= nx; i++) {
      const jitter = (k: number, n: number) => (k && k < n ? 0.52 * (random() - 0.5) : 0)
      nodes[j].push([
        mix(u0, u1, (i + jitter(i, nx) + (j % 2 && i && i < nx ? 0.24 : 0)) / nx),
        mix(v0, v1, (j + jitter(j, ny)) / ny),
      ])
    }
  }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const paint = boulders[Math.floor(random() * boulders.length)]
      const height = raise * (0.65 + 0.7 * random())
      const q = [nodes[j][i], nodes[j][i + 1], nodes[j + 1][i + 1], nodes[j + 1][i]]
      if (!q.every(([u, v]) => keep(u, v))) continue
      const u = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4,
        v = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4
      const p = q.map(([a, b]) => surface(mix(a, u, 0.055), mix(b, v, 0.055)))
      boss(g, p, n, height, 0.13, paint)
    }
}

/** Four free-standing stone supports, with an open vaulted bay between each pair. */
function supports(site: Site, ground: Ground) {
  const { core, detail } = site
  const random = seeded(1911)
  const buried = (p: Vector3) => p.y > ground(p.x, p.z) - 0.12
  for (const [a, b] of piers) {
    const d = (a + b) / 2,
      width = b - a
    let foot = Infinity
    for (const q of [a, d, b])
      for (const s of [45, 47, 49]) {
        const p = level(s, q, 0)
        foot = Math.min(foot, ground(p.x, p.z))
      }
    foot = Math.max(1, foot - 1.4)
    // The flared outline is concave. Keep each extruded tier convex.
    const tiers = [cap - 0.3, ...flare.slice(1, -1).map(([y]) => y), foot].filter((y) => y >= foot)
    for (let i = 1; i < tiers.length; i++) {
      const h = (s: number, y: number): [number, number] => [s, y - at(s).y]
      const [y0, y1] = [tiers[i], tiers[i - 1]]
      if (y1 - y0 < 1e-6) continue
      plate(core, d, width, [h(front(y0), y0), h(back, y0), h(back, y1), h(front(y1), y1)], joint)
    }
    // Dressed bearing course below the steelwork.
    const s0 = front(cap) - 0.07
    const slab = (s: number, y: number): [number, number] => [s, y - at(s).y]
    plate(
      core,
      d,
      width + 0.14,
      [slab(s0, cap - 0.3), slab(back, cap - 0.3), slab(back, cap), slab(s0, cap)],
      dressed,
    )
    courses(
      detail,
      random,
      (u, y) => level(front(y), u, y),
      west,
      () => [a, b],
      cap - 0.32,
      foot,
      buried,
    )
    // The ride always looks north here, so only these flanks can be seen.
    courses(
      detail,
      random,
      (u, y) => level(u, b, y),
      south,
      (y) => [front(y), back],
      cap - 0.32,
      foot,
      buried,
    )
  }
}

/** Upper wall, relieving arches and the concrete skins in the three bays. */
function vaults(site: Site, ground: Ground) {
  const { core, detail, fine } = site
  const random = seeded(1909)
  const top = at(wall).y - 0.43
  for (const [a, b] of piers) {
    const crown = b === outer || a === -outer ? at(wall).y + 0.14 : top
    core.block(
      { ...at(0), ...level((wall + back) / 2, 0, 0) },
      (a + b) / 2,
      (cap + crown) / 2,
      back - wall,
      b - a,
      crown - cap,
      joint,
    )
  }
  for (const d of bays) {
    const n = 14
    const arc = (i: number, r = radius) => {
      const t = Math.PI * (1 - i / n)
      return [d + r * Math.cos(t), cap + r * Math.sin(t)]
    }
    for (let i = 0; i < n; i++) {
      const [d0, y0] = arc(i),
        [d1, y1] = arc(i + 1)
      face(
        core,
        [level(wall, d0, y0), level(wall, d1, y1), level(wall, d1, top), level(wall, d0, top)],
        west,
        joint,
      )
      face(
        core,
        [level(wall, d0, y0), level(wall, d1, y1), level(back, d1, y1), level(back, d0, y0)],
        level(wall, d, cap).sub(level(wall, (d0 + d1) / 2, (y0 + y1) / 2)),
        concrete,
      )
    }
    // Radial granite facing around the upper arch.
    for (let i = 0; i < 13; i++) {
      const p = (k: number, r: number) => {
        const [q, y] = arc((k * n) / 13, r)
        return level(wall, q, y)
      }
      const o = radius + (i % 2 ? 0.5 : 0.57)
      boss(
        detail,
        [p(i + 0.03, radius + 0.01), p(i + 0.97, radius + 0.01), p(i + 0.97, o), p(i + 0.03, o)],
        west,
        0.09,
        0.05,
        granite[i % 3],
      )
    }
    // Sloping skin above, thin barrel below. Its soffit falls towards the hill.
    const half = radius + 0.02
    const h = (s: number, y: number): [number, number] => [s, y - at(s).y]
    plate(core, d, 2 * half, [h(48.98, 13.1), h(49.3, 13.02), h(52.5, 18.6), h(52.18, 18.8)], concrete)
    const m = 10
    const soffit = (i: number, s: number) => {
      const x = (2 * i) / m - 1
      return level(s, d + x * half, mix(12.2, 11.6, (s - 48.94) / (back - 48.94)) + 0.6 * (1 - x * x))
    }
    for (let i = 0; i < m; i++) {
      const q = [soffit(i, 48.94), soffit(i + 1, 48.94), soffit(i + 1, back), soffit(i, back)]
      face(core, q, down, concrete)
      const crest = q.slice(0, 2).map((p) => new Vector3(p.x, 13.1, p.z))
      face(core, [q[0], q[1], crest[1], crest[0]], west, joint)
      const inset = (p: Vector3, k: number) => p.clone().lerp(i < m / 2 ? q[1] : q[0], k)
      boss(
        detail,
        [
          inset(q[0], 0.03),
          inset(q[1], 0.03),
          inset(q[1], 0.03).setY(13.08),
          inset(q[0], 0.03).setY(13.08),
        ],
        west,
        0.08,
        0.04,
        granite[(i + 1) % 3],
      )
    }
  }

  // Rock-faced corners and multicoloured spandrels behind the steelwork.
  const facing: Surface = (d, y) => level(wall, d, y)
  for (const k of sides)
    courses(
      detail,
      random,
      facing,
      west,
      () => (k < 0 ? [-outer, -8.64] : [8.64, outer]),
      at(wall).y + 0.1,
      cap,
      () => true,
    )
  fieldstones(
    detail,
    random,
    facing,
    west,
    [-8.6, 8.6],
    [cap, top],
    (d, y) => bays.every((q) => Math.hypot(d - q, y - cap) > radius + 0.6),
    0.6,
  )

  // Fieldstone pitching, one in one below the barrels, then flush with the
  // measured bank. The bank carries the path a few metres further down.
  const hill = (s: number, d: number) => {
    const p = level(s, d, 0)
    return ground(p.x, p.z)
  }
  const bank = (s: number, d: number) => {
    const y = hill(s, d)
    return Math.abs(d) < inner ? Math.max(y + 0.05, 12 - 1.05 * (back - s)) : y + 0.05
  }
  const n = new Vector3().copy(west).add(up).normalize()
  const cells = 9
  for (const d of bays)
    for (let i = 0; i < cells; i++)
      for (let j = 0; j < 4; j++) {
        const s = (k: number) => mix(45.6, back, k / cells),
          q = (k: number) => d - radius + (k * radius) / 2
        const p = (a: number, b: number) => level(s(a), q(b), bank(s(a), q(b)))
        face(core, [p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j)], n, joint)
      }
  fieldstones(
    fine,
    random,
    (d, s) => level(s, d, bank(s, d) - 0.015),
    n,
    [-12.6, 12.6],
    [44.8, 51.9],
    (d, s) => {
      const taken = piers.some(([a, b]) => d > a - 0.12 && d < b + 0.12)
      if (taken && s > front(hill(s, d)) - 0.1) return false
      // Feather the lower edge into the grass.
      return s > 45.35 + 0.55 * Math.sin(d * 1.7) + 0.35 * Math.sin(d * 4.1)
    },
    0.68,
    0.1,
  )
}

/** The 12.9 m side vaults and the first metres of the retaining walls. */
function flanks(site: Site, ground: Ground) {
  const { core, detail, fine } = site
  const random = seeded(1908)
  const start = 52.4,
    end = 65.3,
    centre = (start + end) / 2
  const spring = 14.4,
    rise = 18.64 - spring
  const top = (s: number) => at(s).y + 0.14
  const arc = (t: number, r = 0) => [
    centre - ((end - start) / 2 + r) * Math.cos(t),
    spring + (rise + r) * Math.sin(t),
  ]
  for (const k of sides) {
    const out = south.clone().multiplyScalar(k)
    const d = outer * k
    const n = 22
    for (let i = 0; i < n; i++) {
      const [s0, y0] = arc((i * Math.PI) / n),
        [s1, y1] = arc(((i + 1) * Math.PI) / n)
      face(
        core,
        [level(s0, d, y0), level(s1, d, y1), level(s1, d, top(s1)), level(s0, d, top(s0))],
        out,
        joint,
      )
      face(
        core,
        [level(s0, d, y0), level(s1, d, y1), level(s1, inner * k, y1), level(s0, inner * k, y0)],
        level(centre, d, spring).sub(level((s0 + s1) / 2, d, (y0 + y1) / 2)),
        concrete,
      )
    }
    for (const [s, n] of [
      [start, east],
      [end, west],
    ] as const)
      face(
        core,
        [level(s, d, 6), level(s, inner * k, 6), level(s, inner * k, spring), level(s, d, spring)],
        n,
        concrete,
      )
    // Narrow reveal between the support and the springing.
    face(
      core,
      [level(back, d, 4), level(start, d, 4), level(start, d, top(start)), level(back, d, top(back))],
      out,
      joint,
    )
    // The bank passes below the vault and closes it against the road embankment.
    const slope = (s: number, q: number) => {
      const p = level(s, q * k, 0)
      return Math.max(ground(p.x, p.z) + 0.05, 18.7 - (q - inner))
    }
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 6; j++) {
        const p = (a: number, b: number) => {
          const s = mix(start, end, a / 12),
            q = mix(inner, outer - 0.1, b / 6)
          return level(s, q * k, slope(s, q))
        }
        face(core, [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)], up, joint)
      }
    if (k > 0) {
      const n = out.clone().add(up).normalize()
      fieldstones(
        fine,
        random,
        (s, q) => level(s, q, slope(s, q) - 0.015),
        n,
        [start, end],
        [inner, outer - 0.15],
        () => true,
        0.72,
        0.09,
      )
    }
  }

  // Rock-faced voussoirs, corner pier and multicoloured spandrels.
  for (let i = 0; i < 21; i++) {
    const t = (k: number) => ((i + k) * Math.PI) / 21
    const p = (k: number, r: number) => {
      const [s, y] = arc(t(k), r)
      return level(clamp(s, back, 67), outer, y)
    }
    boss(
      detail,
      [p(0.03, 0.02), p(0.97, 0.02), p(0.97, 0.7), p(0.03, 0.7)],
      south,
      0.09,
      0.06,
      granite[i % 4],
    )
  }
  const facing: Surface = (s, y) => level(s, outer, y)
  const open = (p: Vector3) => p.y > ground(p.x, p.z) - 0.1
  courses(detail, random, facing, south, () => [wall, back], 20.55, cap, open)
  courses(detail, random, facing, south, () => [66.05, 67.7], 20.5, 12.6, open)
  fieldstones(
    detail,
    random,
    facing,
    south,
    [52.35, 66],
    [spring, 20.6],
    (s, y) =>
      y > spring + 0.3 &&
      ((s - centre) / ((end - start) / 2 + 0.74)) ** 2 + ((y - spring) / (rise + 0.74)) ** 2 > 1,
    0.72,
  )
  fieldstones(
    detail,
    random,
    facing,
    south,
    [67.75, 78],
    [13.5, 20.6],
    (s, y) => open(facing(s, y)),
    0.8,
  )
}

function parapet(site: Site) {
  const { core, detail } = site
  core.box(at(65.3), at(91), 0, -4.47, 2 * outer, 8.15, joint, true)
  core.box(at(84), at(91), 0, -0.25, 24.35, 0.46, 0x55575a, true)
  for (const k of sides) {
    // Close the strip between the narrower modelled deck and the stone face.
    core.box(at(wall), at(91), k * 12.57, -0.14, 0.91, 0.56, joint, true)
    core.box(at(wall), at(87), k * 12.57, 0.64, 0.72, 1, 0x8c8a83, true)
    core.box(at(wall - 0.04), at(87), k * 12.57, 1.2, 0.95, 0.17, dressed, true)
    core.block(at(51.24), k * 12.5, 0.82, 1.1, 1.12, 1.6, 0x817968)
    core.block(at(51.24), k * 12.5, 1.7, 1.28, 1.3, 0.2, dressed)
  }
  // String course and battlement panels on the face towards the approach.
  detail.box(at(wall - 0.06), at(80), 13.09, 0.09, 0.2, 0.16, dressed, true)
  for (let s = 53, i = 0; s < 80; s += 1.2, i++)
    detail.block(
      at(s),
      12.96,
      i % 4 ? 0.66 : 0.76,
      i % 4 ? 0.84 : 0.62,
      0.14,
      i % 4 ? 0.62 : 0.98,
      granite[i % 3],
    )
}

/** Rocker bearings and the arched end girder between the main trusses. */
export function endFrame(site: Site) {
  const { core, detail } = site
  const f = at(50)
  const seat = cap - f.y
  for (const d of ribs) {
    core.block(f, d, seat + 0.05, 0.74, 1.16, 0.1, dark)
    detail.tube(level(50, d - 0.5, cap + 0.21), level(50, d + 0.5, cap + 0.21), 0.115, 0x525857, 10)
    core.block(f, d, chord(50) - 0.27, 0.46, 0.86, 0.19, dark)
    detail.block(f, d, chord(50) + 0.02, 0.62, 0.72, 0.42, teal)
  }
  const ends = 2.55,
    crown = -1.85,
    foot = -3.72
  for (const d of bays) {
    const p = (t: number) =>
      level(49.95, d - ends * Math.cos(t), f.y + foot + (crown - foot) * Math.sin(t))
    const n = 12
    for (let i = 0; i < n; i++)
      core.bar(p((i * Math.PI) / n), p(((i + 1) * Math.PI) / n), 0.32, 0.09, edge, true)
    core.block(f, d, upper - 0.2, 0.3, 5.4, 0.1, teal)
    for (const k of sides) {
      // The two open rings in the haunches appear on the 1:200 drawing.
      const ring = (i: number) => {
        const t = (i * Math.PI) / 6
        return level(49.95, d + k * 2.02 + 0.44 * Math.cos(t), f.y - 1.82 + 0.44 * Math.sin(t))
      }
      for (let i = 0; i < 12; i++) detail.bar(ring(i), ring(i + 1), 0.16, 0.075, edge)
      const top = (q: number) => level(49.95, d + k * q, f.y + upper - 0.2)
      detail.bar(top(1.5), p(Math.PI / 2 + k * 0.34), 0.13, 0.1, web)
      detail.bar(top(0.35), p(Math.PI / 2 + k * 0.34), 0.13, 0.1, web)
    }
  }
}

export function eastAbutment(site: Site, ground: Ground) {
  supports(site, ground)
  vaults(site, ground)
  flanks(site, ground)
  parapet(site)
}

/** Steel deck sheeting at the documented 350 mm spacing, over the road only. */
export function sheeting(site: Site) {
  for (let s = -2 * pitch; s < 49.8; s += 0.35) site.fine.block(at(s), 0, -0.475, 0.16, 15.9, 0.1, dark)
}
