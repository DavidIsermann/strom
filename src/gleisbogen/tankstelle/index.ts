import { Matrix4, Mesh, Vector3 } from 'three'
import { streetLevel } from '../../eichkamp/pavement'
import { car } from '../../ferry/coachwork'
import { Builder } from '../../riverlife/geometry'
import { clamp, mix, offset, type Path, type XYZ } from '../../world/path'
import type { Ground } from '../mesh'
import { coating } from './material'
import { coat, Model } from './model'
import {
  along,
  bays,
  container,
  covers,
  drives,
  edge,
  front,
  kerb,
  paint as painted,
  place,
  rear,
  roof,
  shafts,
  shop,
  sign,
  slab,
  wash,
  type Frame,
} from './survey'

const white = 0xe8e7e1,
  pale = 0xc9c9c4,
  grey = 0x7c7e7e,
  taupe = 0x5b544c,
  cladding = 0x594e47,
  brick = 0x7d4a3f,
  dark = 0x2c3032,
  glass = 0x5d6f74,
  lime = 0x8aa832,
  red = 0xa8402f,
  concrete = 0x96938a,
  granite = 0xb1aca0
const stations = [edge[0][0], edge[edge.length - 1][0]] as const

/** Surveyed height of the asphalt from west to east. */
const slope = [
  [676, 31.12],
  [688, 31.1],
  [698, 30.95],
  [704, 30.86],
  [712, 30.78],
  [734, 30.72],
  [742, 30.56],
  [751, 30.2],
]

const smooth = (t: number) => t * t * (3 - 2 * t)
/** Width of the ramps from the sidewalk to the yard. */
const ramp = 7

/** Plan of the wash hall. */
export function indoors(x: number, z: number) {
  const u = x - wash.x,
    v = z - wash.z
  const a = u * wash.dx + v * wash.dz
  return a > -0.34 && a < 11.72 && Math.abs(v * wash.dx - u * wash.dz) < 2.96
}

/** The finished yard never dips below either relief. At the driveways it comes
 * down to the sidewalk, which stays as it is. */
export function yardLevel(course: Path, ground: Ground): Ground {
  const street = streetLevel(course, ground)
  return (x, z) => {
    // The relief rises below the wash hall, whose closed walls hide it.
    const around = (reach: number) => {
      let top = -Infinity
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const [a, b] = [x + i * reach, z + j * reach]
          if (!indoors(a, b)) top = Math.max(top, ground(a, b))
        }
      return top
    }
    const high = Math.max(along(slope, x, 1), around(1.1) + 0.055)
    const { distance, separation } = course.project({ x, z })
    const beside = Math.min(...drives.map(([a, b]) => Math.max(a - distance, distance - b, 0)))
    const near =
      (1 - smooth(clamp(beside / 6, 0, 1))) * (1 - smooth(clamp((separation - kerb) / ramp, 0, 1)))
    if (!near) return high
    const lip = offset(course.at(distance), kerb)
    return Math.max(mix(high, street(lip.x, lip.z) + 0.072, near), around(0.8) + 0.025)
  }
}

/** Forward and right in the frame of the shop. */
function local({ x, z }: Pick<XYZ, 'x' | 'z'>) {
  const u = x - shop.x,
    v = z - shop.z
  return [u * shop.dx + v * shop.dz, v * shop.dx - u * shop.dz]
}
/** Light from the roof on the ground and on the lower parts of the yard. */
function spill(p: XYZ) {
  const [u, v] = local(p)
  const d = Math.hypot(Math.max(roof.from - u, u - roof.to, 0), Math.max(roof.near - v, v - roof.far, 0))
  return 0.3 * Math.max(0, 1 - d / 8) ** 2
}

const pavement = 0x8b8983
const vacuums = [-6.325, -9.975]

/** Lays asphalt, concrete and paint. Returns the height of the asphalt and of
 * the finished surface, which everything on the yard stands on. */
function yard(g: Model, course: Path, ground: Ground) {
  const laid: XYZ[][] = []
  const lay = (a: XYZ, b: XYZ, c: XYZ, d: XYZ) => laid.push([a, b, c], [a, c, d])
  /** Top of the triangles laid so far, as they are drawn. */
  const floor: Ground = (x, z) => {
    let top = -Infinity
    for (const [a, b, c] of laid) {
      const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)
      if (Math.abs(area) < 1e-6) continue
      const v = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area
      const w = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area
      if (v > -1e-6 && w > -1e-6 && v + w < 1 + 1e-6)
        top = Math.max(top, a.y + v * (b.y - a.y) + w * (c.y - a.y))
    }
    return top > -Infinity ? top : level(x, z)
  }
  const level = yardLevel(course, ground),
    street = streetLevel(course, ground)
  const walk = (p: XYZ) => street(p.x, p.z) + 0.092
  const at = (s: number, right: number) => offset(course.at(s), right)
  const cuts = new Set<number>(edge.map(([s]) => s))
  for (let s = Math.ceil(stations[0]); s < stations[1]; s += 2) cuts.add(s)
  const n = 15
  const rows = Array.from(cuts)
    .sort((a, b) => a - b)
    .map((s) => {
      const right = along(edge, s, 1)
      const a = at(s, right)
      const b = { x: along(rear, s, 1), z: along(rear, s, 2) }
      const line = Array.from({ length: n + 1 }, (_, i) => {
        const p = { x: mix(a.x, b.x, i / n), y: 0, z: mix(a.z, b.z, i / n) }
        p.y = level(p.x, p.z)
        return p
      })
      return { s, right, line, inner: at(s, kerb), stone: at(s, Math.max(kerb, right - 0.14)) }
    })
  const down = (p: XYZ) => ({ ...p, y: Math.min(p.y, ground(p.x, p.z)) - 0.45 })
  const up = (p: XYZ, y: number) => ({ ...p, y })
  const look = { coat: coat.asphalt }
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1],
      b = rows[i]
    for (let k = 1; k <= n; k++) {
      const cell = [a.line[k - 1], b.line[k - 1], b.line[k], a.line[k]] as const
      const covered = cell.every((p) => {
        const [u, v] = local(p)
        return u > 0 && u < front && v > -7.8 && v < 0
      })
      // The concrete below the roof replaces the asphalt.
      const paved = cell.every((p) => {
        const [u, v] = local(p)
        return u > slab.from && u < slab.to && v > slab.near && v < slab.far
      })
      if (covered || cell.every((p) => indoors(p.x, p.z))) continue
      lay(...cell)
      if (!paved) g.quad(...cell, 0x626365, look, cell.map(spill))
    }
    const [c, d] = [a.line[n], b.line[n]]
    g.quad(down(c), down(d), d, c, concrete)
    if (a.right <= kerb && b.right <= kerb) continue
    // Planted strip behind the sidewalk with a granite edge.
    const [e, f] = [a.line[0], b.line[0]]
    // It runs out flush with the sidewalk at the driveways.
    const heights = [a, b].map((r) => r.line[0].y + 0.12 * clamp((r.right - kerb) / 0.5, 0, 1))
    const [q, r] = [up(a.stone, heights[0]), up(b.stone, heights[1])]
    g.quad(up(a.inner, walk(a.inner) - 0.05), up(b.inner, walk(b.inner) - 0.05), r, q, 0x5b6438, {
      coat: coat.soil,
    })
    g.quad(q, r, up(f, heights[1]), up(e, heights[0]), granite)
    g.quad(up(e, e.y - 0.05), up(f, f.y - 0.05), up(f, heights[1]), up(e, heights[0]), 0x8f8b81)
  }
  for (const { line } of [rows[0], rows[rows.length - 1]])
    for (let k = 1; k <= n; k++) g.quad(down(line[k - 1]), down(line[k]), line[k], line[k - 1], concrete)

  /** Concrete laid into the asphalt, in cells that follow its height. */
  function plate(f: Frame, us: number[], vs: number[], paint: number, finish: 0 | 2 = coat.slabs) {
    const step = (a: number[]) => Math.ceil(Math.abs(a[1] - a[0]) / 2.4)
    const [m, l] = [step(us), step(vs)]
    const p = (i: number, j: number) => {
      const q = place(f, mix(us[0], us[1], i / m), mix(vs[0], vs[1], j / l))
      q.y = Math.max(level(q.x, q.z), floor(q.x, q.z)) + 0.028
      return q
    }
    const cells: [XYZ, XYZ, XYZ, XYZ][] = []
    for (let i = 0; i < m; i++)
      for (let j = 0; j < l; j++) cells.push([p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)])
    // Lift the whole plate where a crown of the asphalt would come through.
    let sunk = 0
    for (const [a, b, c, d] of cells)
      for (const [p, q] of [
        [a, c],
        [b, d],
        [a, b],
        [b, c],
        [c, d],
        [d, a],
      ])
        sunk = Math.max(sunk, floor((p.x + q.x) / 2, (p.z + q.z) / 2) + 0.016 - (p.y + q.y) / 2)
    for (const cell of cells) {
      for (const p of cell) p.y += sunk
      g.quad(...cell, paint, { coat: finish }, cell.map(spill))
      lay(...cell)
    }
  }
  plate(shop, [slab.from, slab.to], [slab.near, slab.far], pavement)
  // Filling point west of the roof, with a pale kerb.
  plate(shop, [26.4, 28.7], [10.2, 14.3], 0x74746f)
  plate(wash, [11.7, 19.2], [-1.75, 1.75], 0xa39c90)
  plate(container, [-2.6, 2.6], [-2.1, 2.1], 0xa8a59c)
  // Three red bays east of the shop, two vacuum cleaners between them.
  for (const u of [-4.5, -8.15, -11.8])
    plate(shop, [u - 1.6, u + 1.6], [-7.8, -3.9], 0x8f5549, coat.plain)
  /** Flat piece on the finished surface, lifted over any crown below it. */
  function decal(f: Frame, [u0, v0]: number[], [u1, v1]: number[], paint: number, lift: number) {
    const p = [place(f, u0, v0), place(f, u1, v0), place(f, u1, v1), place(f, u0, v1)] as const
    for (const q of p) q.y = floor(q.x, q.z) + lift
    const mid = place(f, (u0 + u1) / 2, (v0 + v1) / 2)
    const sunk = floor(mid.x, mid.z) + lift - Math.min(p[0].y + p[2].y, p[1].y + p[3].y) / 2
    if (sunk > 0) for (const q of p) q.y += sunk
    g.quad(...p, paint, {}, p.map(spill))
  }
  g.layer = 'fine'
  for (const [x, z, width, depth, lids, askew] of covers) {
    const f = { ...shop, x, z, ...(askew ? {} : { dx: 1, dz: 0 }) }
    const [w, d] = [width / 2, depth / 2]
    decal(f, [-w, -d], [w, d], 0xaaa595, 0.014)
    for (let i = 0; i < lids; i++) {
      const [a, b] = [-w + (width * i) / lids, -w + (width * (i + 1)) / lids]
      decal(f, [a + 0.33, 0.33 - d], [b - 0.33, d - 0.33], 0x4d5152, 0.026)
    }
  }
  for (const [x, z] of shafts) {
    const f = { ...shop, x, z }
    decal(f, [-0.3, -0.3], [0.3, 0.3], 0xaaa595, 0.014)
    decal(f, [-0.17, -0.17], [0.17, 0.17], 0x4d5152, 0.026)
  }
  for (const v of [11.2, 13.2]) decal(shop, [27.2, v - 0.35], [27.9, v + 0.35], 0x4d5152, 0.014)
  for (const line of painted)
    for (let i = 1; i < line.length; i++) {
      const [[x, z], [a, b]] = [line[i - 1], line[i]]
      const length = Math.hypot(a - x, b - z)
      const f = { x, y: 0, z, dx: (a - x) / length, dz: (b - z) / length }
      const parts = Math.ceil(length / 1.3)
      for (let k = 0; k < parts; k++)
        decal(f, [(length * k) / parts, -0.06], [(length * (k + 1)) / parts, 0.06], 0xd5d2c6, 0.016)
    }
  g.layer = 'base'
  g.box(shop, [28.75, 10.3, -0.4], [29.05, 14, 0.42], granite)

  // Dark screen fence on the inside of the bend.
  const posts: XYZ[] = []
  for (let s = 19400; s <= 19414; s += 1.75) {
    const right = along(edge, s, 1)
    const p = at(s, right - 0.07)
    const q = at(s, right)
    p.y = level(q.x, q.z) + 0.1
    posts.push(p)
  }
  posts.forEach((p, i) => {
    g.post({ ...p, dx: 1, dz: 0 }, 0, 0, -0.1, 1.24, 0.035, dark)
    if (!i) return
    const o = posts[i - 1]
    g.quad(up(o, o.y + 0.12), up(p, p.y + 0.12), up(p, p.y + 1.1), up(o, o.y + 1.1), 0x57534c)
    for (const h of [0.1, 1.12])
      g.quad(up(o, o.y + h), up(p, p.y + h), up(p, p.y + h + 0.05), up(o, o.y + h + 0.05), dark)
  })
  return { level, floor }
}

function canopy(g: Model) {
  const { from, to, near, far, top, eaves } = roof
  const bright = { glow: 0.2 }
  const ceiling = eaves + 0.16
  const corners = [
    [from, near],
    [to, near],
    [to, far],
    [from, far],
  ]
  corners.forEach(([u, v], i) => {
    const [r, s] = corners[(i + 1) % 4]
    const wall = (lo: number, hi: number, out: number, paint: number, glow: number) => {
      const p = (a: number, b: number, y: number) =>
        place(shop, a + (a === from ? -out : out), b + (b === near ? -out : out), y)
      g.quad(p(u, v, lo), p(r, s, lo), p(r, s, hi), p(u, v, hi), paint, { glow })
    }
    wall(eaves, top, 0, white, 0.24)
    wall(eaves + 0.17, eaves + 0.31, 0.014, red, 0.2)
    wall(top - 0.05, top + 0.03, 0.03, 0x9da0a0, 0.05)
    // Return of the fascia and its inner face.
    wall(eaves, ceiling, -0.16, pale, 0.1)
  })
  const flat = (y: number, inset: number, paint: number, look: object) =>
    g.quad(
      place(shop, from + inset, near + inset, y),
      place(shop, to - inset, near + inset, y),
      place(shop, to - inset, far - inset, y),
      place(shop, from + inset, far - inset, y),
      paint,
      look,
    )
  flat(top, 0, 0xc9cac6, {})
  flat(ceiling, 0.1, 0xb3b7b8, { coat: coat.ribs, glow: 0.3 })
  // Joints of the edge sheets, 2.2 m apart as on the roof.
  g.layer = 'fine'
  const seam = (across: boolean, plane: number, at: number) => {
    const [lo, hi] = [eaves + 0.32, top - 0.06]
    g.panel(shop, across, plane, [at - 0.012, at + 0.012], [lo, hi], 0x8b8e8d, { glow: 0.06 })
  }
  for (let v = near + 2.2; v < far - 1; v += 2.2) seam(false, to + 0.008, v)
  for (let u = from + 2.2; u < to - 1; u += 2.2) seam(true, far + 0.008, u)
  g.layer = 'base'
  for (const u of bays) {
    // The rear beam rests on posts on the roof of the shop.
    g.box(shop, [u - 0.09, -0.24, 3.8], [u + 0.09, -0.06, ceiling - 0.2], white, {
      glow: 0.16,
      bare: true,
    })
    g.box(
      shop,
      [u - 0.14, near + 0.2, ceiling - 0.2],
      [u + 0.14, far - 0.2, ceiling],
      pale,
      bright,
      true,
    )
    for (const v of [4.6, 13.9]) {
      g.box(shop, [u - 0.2, v - 0.24, -0.35], [u + 0.2, v + 0.24, ceiling], white, {
        glow: 0.2,
        bare: true,
      })
      // Red safety sign over white pictograms, without lettering.
      g.layer = 'fine'
      for (const s of [-1, 1]) {
        g.panel(shop, false, u + s * 0.207, [v - 0.09, v + 0.09], [2.12, 2.42], red, { glow: 0.16 })
        g.panel(shop, false, u + s * 0.207, [v - 0.07, v + 0.07], [1.6, 2.06], 0xc9a9a2, { glow: 0.14 })
      }
      g.layer = 'base'
    }
    for (const side of [-1.85, 1.85])
      for (const v of [2.7, 7, 11.3, 15.6])
        g.quad(
          place(shop, u + side - 0.17, v - 0.62, ceiling - 0.03),
          place(shop, u + side + 0.17, v - 0.62, ceiling - 0.03),
          place(shop, u + side + 0.17, v + 0.62, ceiling - 0.03),
          place(shop, u + side - 0.17, v + 0.62, ceiling - 0.03),
          0xf3f1e8,
          { glow: 1 },
        )
  }
}

const products = [0xc9971c, 0xb96a28, 0xe4e4de, 0xe4e4de, 0x27497e]
/** White portal of the hydrogen pump: two towers, a console and a display, with
 * a plain blue field in place of its lettering. Form from the photos of 2017. */
function hydrogen(g: Model, u: number, v: number) {
  const coated = { coat: coat.lacquer, glow: 0.13, bare: true }
  for (const s of [-1, 1])
    g.box(shop, [u + s * 0.51 - 0.17, v - 0.27, 0.17], [u + s * 0.51 + 0.17, v + 0.27, 3], white, coated)
  g.box(shop, [u - 0.34, v - 0.24, 0.17], [u + 0.34, v + 0.24, 1], pale, coated)
  g.box(shop, [u - 0.34, v - 0.16, 1.42], [u + 0.34, v + 0.2, 2.1], white, coated, true)
  g.box(
    shop,
    [u - 0.34, v - 0.2, 2.66],
    [u + 0.34, v + 0.2, 2.98],
    taupe,
    { glow: 0.06, bare: true },
    true,
  )
  g.layer = 'fine'
  g.panel(shop, true, v + 0.206, [u - 0.2, u + 0.2], [1.6, 1.98], dark, { glow: 0.1 })
  g.panel(shop, true, v + 0.277, [u + 0.37, u + 0.65], [1.62, 1.9], 0x2766a0, { glow: 0.3 })
  // Hose on the outer cheek, facing the riders from the west.
  const hang = (right: number, out: number, y: number) => place(shop, u + 0.68 + out, right, y)
  g.ribbon(
    [hang(v, 0.02, 2.9), hang(v + 0.03, 0.1, 0.5), hang(v + 0.12, 0.06, 1.3)],
    { x: shop.dz * -0.024, y: 0, z: shop.dx * 0.024 },
    grey,
  )
  g.layer = 'base'
}

function pumps(g: Model) {
  for (const u of bays) {
    g.box(shop, [u - 0.6, 3.5, -0.3], [u + 0.6, 15.3, 0.17], granite, { glow: 0.1, bare: true })
    for (const v of [7.2, 11.3]) {
      g.box(shop, [u - 0.3, v - 0.52, 0.17], [u + 0.3, v + 0.52, 0.5], dark, { glow: 0.03, bare: true })
      g.box(shop, [u - 0.27, v - 0.5, 0.5], [u + 0.27, v + 0.5, 2.02], pale, {
        glow: 0.11,
        bare: true,
        coat: coat.lacquer,
      })
      g.box(shop, [u - 0.29, v + 0.5, 0.5], [u + 0.29, v + 0.72, 2.12], grey, { glow: 0.08, bare: true })
      g.layer = 'fine'
      for (const s of [-1, 1]) {
        const plane = u + s * 0.285
        g.panel(shop, false, plane, [v - 0.4, v + 0.4], [1.42, 1.86], dark, { glow: 0.04 })
        g.panel(shop, false, plane + s * 0.006, [v - 0.3, v + 0.1], [1.56, 1.78], 0xa9c0a5, {
          glow: 0.55,
        })
        for (let i = 0; i < 4; i++) {
          const r = v - 0.36 + i * 0.22
          const paint = [0x23262a, 0xb58a1d, 0x23262a, 0x3f6c4a][i]
          // Front and the two cheeks, the rest lies against the pump.
          g.panel(shop, false, plane + s * 0.05, [r - 0.045, r + 0.045], [0.78, 1.24], paint)
          for (const c of [-0.045, 0.045])
            g.panel(shop, true, r + c, [plane, plane + s * 0.05], [0.78, 1.24], paint)
        }
        // Two hoses on the side towards the riders, from the head down and back up.
        if (s > 0)
          for (const r of [v - 0.25, v + 0.19]) {
            const hang = (right: number, out: number, y: number) =>
              place(shop, plane + s * out, right, y)
            g.ribbon(
              [hang(r, 0.01, 1.96), hang(r + 0.05, 0.13, 0.62), hang(r - 0.11, 0.075, 0.8)],
              { x: shop.dz * -0.017, y: 0, z: shop.dx * 0.017 },
              dark,
            )
          }
      }
      g.layer = 'base'
    }
    // Gate over the island. Fuel grades are plain colours without lettering.
    const [a, b] = [3.95, 14.95]
    // The hydrogen pump takes the place of one sign.
    const signs = u === bays[2] ? [b] : [a, b]
    if (u === bays[2]) hydrogen(g, u, a)
    for (const v of signs)
      for (const s of [-0.5, 0.5])
        g.box(shop, [u + s - 0.045, v - 0.15, 0.17], [u + s + 0.045, v + 0.15, 3.12], taupe, {
          glow: 0.07,
          bare: true,
        })
    for (const s of [-0.5, 0.5])
      g.box(shop, [u + s - 0.045, a, 3], [u + s + 0.045, b, 3.12], taupe, { glow: 0.08 }, true)
    for (const v of signs) {
      g.box(
        shop,
        [u - 0.46, v - 0.1, 1.95],
        [u + 0.46, v + 0.1, 3.06],
        taupe,
        { glow: 0.06, bare: true },
        true,
      )
      products.forEach((paint, i) => {
        const low = 2.84 - i * 0.215
        g.panel(shop, true, v + 0.106, [u - 0.45, u + 0.45], [low, low + 0.2], paint, { glow: 0.3 })
        // One bar stands for the name of the grade.
        g.layer = 'fine'
        const ink = i === 4 ? white : i > 1 ? 0x3f6c4a : dark
        g.panel(shop, true, v + 0.112, [u - 0.2, u + 0.2], [low + 0.075, low + 0.125], ink, {
          glow: 0.2,
        })
        g.layer = 'base'
      })
    }
    g.box(shop, [u - 0.3, 9, 0.17], [u + 0.3, 9.5, 1.02], taupe, { glow: 0.05, bare: true })
  }
}

/** Encloses the generic footprint of the city model with its brick walls. */
function store(g: Model) {
  const [l, r, back, face] = [-0.32, front + 0.32, -8.32, 0.38]
  g.box(shop, [l, back, -1.2], [r, face, 3.72], cladding)
  g.box(shop, [l - 0.06, back - 0.06, 2.92], [r + 0.06, face + 0.07, 3.86], white, { glow: 0.07 }, true)
  const panes = 9,
    start = 4.2,
    w = 1.52
  g.panel(shop, true, face + 0.012, [start, start + panes * w], [-0.2, 0.28], dark)
  // Brick plinth below the panels.
  for (const range of [
    [l, start],
    [start + panes * w, r],
  ])
    g.panel(shop, true, face + 0.02, range, [-0.2, 0.92], brick, { coat: coat.brick, glow: 0.05 })
  g.panel(shop, false, r + 0.012, [back, face], [-0.2, 0.92], brick, { coat: coat.brick })
  for (let i = 0; i < panes; i++) {
    const u = start + i * w
    const door = i === 4 || i === 5
    const low = door ? 0.05 : 0.42
    // Shelves and tills read as darker bands behind the glass.
    g.panel(shop, true, face + 0.02, [u + 0.04, u + w - 0.04], [low, 2.76], glass, {
      glow: 0.75,
      coat: coat.glass,
    })
    g.layer = 'fine'
    if (!door) {
      const h = [1.3, 1.52, 1.12, 1.4, 0, 0, 0.98, 1.44, 1.24][i]
      g.panel(shop, true, face + 0.026, [u + 0.12, u + w - 0.12], [low, h], 0x3b4343, { glow: 0.42 })
      g.panel(shop, true, face + 0.03, [u + 0.2, u + w - 0.25], [h - 0.3, h - 0.05], 0x8a6f4c, {
        glow: 0.55,
      })
    }
    g.panel(shop, true, face + 0.03, [u + 0.12, u + w - 0.12], [2.5, 2.58], white, { glow: 1 })
    g.layer = 'base'
    g.box(shop, [u - 0.035, face, 0.05], [u + 0.035, face + 0.07, 2.84], dark)
  }
  const end = start + panes * w
  g.box(shop, [end - 0.035, face, 0.05], [end + 0.035, face + 0.07, 2.84], dark)
  g.box(shop, [start, face, 2.76], [end, face + 0.08, 2.86], dark)
  // Side door and joints of the cladding on the wall towards the entrance.
  g.layer = 'fine'
  for (const u of [1.9, 18.7, 20.6, 21.8])
    g.panel(shop, true, face + 0.014, [u, u + 0.025], [0.92, 2.9], 0x3c3530)
  g.panel(shop, false, r + 0.014, [-2, -1.975], [0.92, 2.9], 0x3c3530)
  // Single window in the closed part of the front.
  g.panel(shop, true, face + 0.02, [19.1, 20.24], [0.98, 2.24], dark)
  g.panel(shop, true, face + 0.03, [19.2, 20.14], [1.08, 2.14], glass, { glow: 0.6, coat: coat.glass })
  g.panel(shop, false, r + 0.016, [-1.75, -0.8], [0, 2.1], dark)
  g.panel(shop, false, r + 0.022, [-1.63, -0.92], [1, 1.98], glass, { glow: 0.6 })
  g.box(shop, [r, -1.42, 2.28], [r + 0.16, -1.13, 2.4], white, { glow: 1 }, true)
  g.layer = 'base'
}

/** Flat-roofed store room west of the shop. Plan from the aerial photo, height
 * from the length of its shadow compared with that of the roof. */
function shed(g: Model) {
  g.box(shop, [23.75, -7.8, -1], [26.6, -2.5, 2.78], 0x8f8e88, { bare: true })
  g.box(shop, [23.68, -7.87, 2.7], [26.67, -2.43, 2.9], 0xa9a59b, { bare: true }, true)
  g.panel(shop, true, -2.485, [24.2, 26.15], [0.02, 2.25], grey)
}

function washHall(g: Model) {
  const [n, s, w, e] = [-0.34, 11.72, 2.96, -2.96]
  const top = 4.42
  g.box(wash, [n, e, -1.3], [s, w, top], white, { glow: 0.035 })
  g.box(wash, [n - 0.05, e - 0.05, top - 0.24], [s + 0.05, w + 0.05, top + 0.07], 0x8e9292, {}, true)
  for (const [plane, sign_] of [
    [n, -1],
    [s, 1],
  ]) {
    const p = (d: number) => plane + sign_ * d
    g.panel(wash, false, p(0.012), [e, w], [-0.3, 0.55], grey)
    g.panel(wash, false, p(0.02), [-1.86, 1.86], [-0.05, 3.42], dark)
    // Sectional door in four translucent fields.
    for (let i = 0; i < 5; i++)
      g.panel(wash, false, p(0.03), [-1.72, 1.72], [0.04 + i * 0.66, 0.65 + i * 0.66], 0x9fb1b3, {
        glow: i ? 0.42 : 0.2,
      })
    g.panel(wash, false, p(0.022), [2.16, 2.62], [0.55, top - 0.24], lime, { glow: 0.12 })
    g.layer = 'fine'
    g.box(wash, [Math.min(p(0), p(0.12)), -2.55, 1.2], [Math.max(p(0), p(0.12)), -2.2, 1.9], 0xc2452f, {
      glow: 0.2,
    })
    for (const v of [-1.98, 1.98]) g.post(wash, p(0.42), v, -0.1, 1.02, 0.07, 0xc49a22)
    g.layer = 'base'
  }
  for (const [plane, sign_] of [
    [e, -1],
    [w, 1],
  ]) {
    const p = (d: number) => plane + sign_ * d
    g.panel(wash, true, p(0.012), [n, s], [-0.3, 0.55], grey)
    for (let i = 0; i < 4; i++) {
      const u = 0.55 + i * 2.72
      g.panel(wash, true, p(0.014), [u, u + 2.2], [2.28, 3.3], dark)
      g.panel(wash, true, p(0.02), [u + 0.06, u + 1.07], [2.34, 3.24], 0x8fa3a7, { glow: 0.4 })
      g.panel(wash, true, p(0.02), [u + 1.13, u + 2.14], [2.34, 3.24], 0x98abae, { glow: 0.4 })
      g.panel(wash, true, p(0.01), [u - 0.28, u - 0.25], [0.55, top - 0.24], 0xaaaeac)
    }
    g.panel(wash, true, p(0.016), [n, n + 0.42], [0.55, top - 0.24], lime, { glow: 0.08 })
  }
  // Small roof and step at the side door towards Jafféstraße.
  g.box(wash, [3.2, -3.56, 3.4], [5.34, e, 3.78], 0x8e9292)
  g.box(wash, [3.2, -3.56, -0.7], [5.34, e, -0.04], concrete)
}

// Seven segments as x0, y0, x1, y1 in a digit of one by two units.
const bar = 0.17
const segments = [
  [0, 2 - bar, 1, 2],
  [1 - bar, 1, 1, 2],
  [1 - bar, 0, 1, 1],
  [0, 0, 1, bar],
  [0, 0, bar, 1],
  [0, 1, bar, 2],
  [0, 1 - bar / 2, 1, 1 + bar / 2],
]
const digits = ['012345', '12', '01346', '01236', '1256', '02356', '023456', '012', '0123456', '012356']
// Invented prices without the names of the products.
const prices = ['179', '176', '169', '163', '172', '118', '099']

function priceSign(g: Model, ground: Ground) {
  const f = { ...sign, y: ground(sign.x, sign.z) + 0.1 }
  g.box(f, [-0.19, 0.6, -0.5], [0.19, 0.95, 6.15], taupe)
  g.box(f, [-0.15, -0.95, 1.05], [0.15, 0.6, 5.2], 0x443f3a, {}, true)
  g.box(f, [-0.19, -0.98, 5.36], [0.19, 0.62, 6.98], white, { glow: 0.55 }, true)
  g.box(f, [-0.12, 0.95, 3.42], [0.12, 2.35, 5.28], white, { glow: 0.45 }, true)
  g.box(f, [-0.125, 0.95, 4.32], [0.125, 2.35, 4.37], taupe, {}, true)
  for (const side of [-1, 1]) {
    // Reading direction runs south for riders arriving from the west.
    const text = (centre: number, x: number) => centre - side * x
    const mark = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      paint: number,
      plane: number,
      glow = 0,
    ) => g.panel(f, false, side * plane, [text(-0.18, x0), text(-0.18, x1)], [y0, y1], paint, { glow })
    // Generic pump symbol in place of a brand.
    mark(-0.36, 5.62, 0.16, 6.72, 0x31506e, 0.197, 0.2)
    mark(-0.25, 6.24, 0.05, 6.58, white, 0.203, 0.5)
    mark(0.16, 5.86, 0.36, 5.93, 0x31506e, 0.197, 0.2)
    mark(0.29, 5.93, 0.36, 6.5, 0x31506e, 0.197, 0.2)
    g.layer = 'prices'
    prices.forEach((price, row) => {
      const y = 4.72 - row * 0.52
      if (row) mark(-0.7, y + 0.41, 0.7, y + 0.425, 0x7d756b, 0.153)
      for (let i = 0; i < 4; i++) {
        const small = i === 3
        const [w, x, lift] = small ? [0.085, 0.22, 0.13] : [0.145, -0.62 + i * 0.25 + (i ? 0.06 : 0), 0]
        for (const c of digits[small ? 9 : Number(price[i])]) {
          const [a, b, c1, d] = segments[Number(c)]
          mark(x + a * w, y + lift + b * w, x + c1 * w, y + lift + d * w, 0xf1efe6, 0.156, 0.95)
        }
      }
      mark(-0.43, y, -0.395, y + 0.035, 0xf1efe6, 0.156, 0.95)
      mark(0.38, y + 0.06, 0.7, y + 0.24, products[row % 5], 0.156, 0.3)
    })
    g.layer = 'base'
  }
}

/** Hydrogen plant of the station with its two vent pipes. */
function plant(g: Model, level: Ground) {
  const f = { ...container, y: level(container.x, container.z) + 0.03 }
  g.box(f, [-1.75, -1.35, 0], [1.75, 1.35, 0.16], concrete)
  g.box(f, [-1.6, -1.2, 0.16], [1.6, 1.2, 2.72], white)
  g.box(f, [-1.2, -0.9, 2.72], [0.9, 0.9, 3.16], pale)
  g.post(f, 1.3, 0.7, 2.7, 6.9, 0.035, grey)
  g.post(f, 1.12, 0.7, 2.7, 5, 0.05, grey)
  g.layer = 'fine'
  for (const s of [-1, 1]) {
    for (const u of [-1.5, -0.42, 0.64, 1.5])
      g.panel(f, true, s * 1.21, [u - 0.012, u + 0.012], [0.25, 2.62], 0x8b8e8e)
    g.panel(f, true, s * 1.214, [0.84, 1.32], [1.72, 2.02], 0xc6a02a)
    for (const v of [-0.012, 0.6]) g.panel(f, false, s * 1.61, [v, v + 0.024], [0.25, 2.62], 0x8b8e8e)
  }
  for (const u of [-2.3, -3]) g.post(f, u, 1.7, -0.1, 1.05, 0.085, 0xc49a22)
  g.layer = 'base'
}

function gabions(g: Model, ground: Ground) {
  // Low basket wall towards the station, west of the plant.
  const a = { x: 680.4, z: -2041.6 },
    b = { x: 682.9, z: -2037.2 }
  const d = Math.hypot(b.x - a.x, b.z - a.z)
  const f = { ...a, y: ground(a.x, a.z), dx: (b.x - a.x) / d, dz: (b.z - a.z) / d }
  g.box(f, [0, -0.25, -0.8], [d, 0.25, 0.74], 0x77776f, { coat: coat.stones })
}

export const parked = [
  // Forward and right in the frame of the shop, direction, van, paint.
  [10.05, 8.6, 1, 0, 0xb9bdbd],
  [17.1, 11.2, -1, 0, 0xd8d7d0],
  [6.55, 10.4, 1, 0, 0x2f4a63],
] as const
function cars(g: Model, floor: Ground) {
  // The white car is being filled. Its filler is behind the rear side window.
  g.layer = 'fine'
  const [u0, v0] = parked[1]
  const hose = [
    [u0 + 1.79, v0 + 0.02, 0.98],
    [u0 + 1.5, v0 + 0.4, 0.42],
    [u0 + 1.2, v0 + 0.85, 0.34],
    [u0 + 1.03, v0 + 1.2, 0.62],
    [u0 + 0.9, v0 + 1.3, 0.84],
  ].map(([a, b, y]) => {
    const p = place(shop, a, b)
    return { ...p, y: floor(p.x, p.z) + y }
  })
  g.ribbon(hose, { x: 0, y: 0.02, z: 0 }, dark)
  g.ribbon(hose, { x: shop.dz * -0.02, y: 0, z: shop.dx * 0.02 }, dark)
  g.layer = 'base'
  parked.forEach(([u, v, way, van, paint], n) => {
    const at = (a: number, b: number) => {
      const p = place(shop, u + b * way, v + a * way)
      // The tyres reach 15 mm below the origin of the car.
      p.y = floor(p.x, p.z) + 0.006
      return new Vector3().copy(p)
    }
    const [head, tail, one, two] = [at(1.4, 0), at(-1.4, 0), at(0, 0.8), at(0, -0.8)]
    const nose = head.clone().sub(tail).normalize()
    const across = one.sub(two).normalize()
    const up = nose.clone().cross(across).normalize()
    if (up.y < 0) {
      up.negate()
      across.negate()
    }
    across.crossVectors(up, nose)
    const matrix = new Matrix4()
      .makeBasis(across, up, nose)
      .setPosition(head.add(tail).multiplyScalar(0.5))
    // The car at the pump gets its full detail nearby.
    for (const detail of n === 1 ? ([1, 2] as const) : ([1] as const)) {
      g.layer = n !== 1 ? 'base' : detail === 1 ? 'far' : 'fine'
      const b = new Builder(detail)
      car(b, paint, !!van)
      const part = b.finish()
      g.adopt(part, matrix, 0.16)
      part.dispose()
    }
    // Shade under the car, fading into the colour of the concrete.
    g.layer = 'fine'
    const p = (i: number, j: number) => {
      const q = place(shop, u + [-1.2, -0.7, 0.7, 1.2][i], v + [-2.5, -1.85, 1.85, 2.5][j])
      q.y = floor(q.x, q.z) + 0.008
      return q
    }
    const tone = (i: number, j: number) => (i % 3 && j % 3 ? 0x4b4a47 : pavement)
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        const cell = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)] as const
        const tones = [tone(i, j), tone(i + 1, j), tone(i + 1, j + 1), tone(i, j + 1)]
        g.quad(...cell, tones, { coat: coat.slabs }, cell.map(spill))
      }
    g.layer = 'base'
  })
}

/** Filling station on the corner of Heerstraße and Jafféstraße. A single mesh
 * in one draw call, plus the same mesh in the shadow pass. */
export function createTankstelle(course: Path, ground: Ground) {
  const g = new Model()
  const { level, floor } = yard(g, course, ground)
  canopy(g)
  pumps(g)
  store(g)
  shed(g)
  washHall(g)
  priceSign(g, level)
  plant(g, level)
  gabions(g, ground)
  cars(g, floor)
  for (const u of vacuums) {
    g.box(shop, [u - 0.2, -7.4, -0.5], [u + 0.2, -3.9, 0.14], concrete)
    g.box(shop, [u - 0.18, -5.8, 0.14], [u + 0.18, -5.3, 1.62], pale, { glow: 0.02 })
    g.box(shop, [u - 0.22, -5.84, 1.62], [u + 0.22, -5.26, 1.86], red, { glow: 0.1 })
  }
  const { geometry, near, past, far } = g.build()
  const { material, dusk } = coating()
  const mesh = new Mesh(geometry, material)
  mesh.name = 'Heerstraße · Tankstelle am Abzweig'
  mesh.matrixAutoUpdate = false
  mesh.castShadow = mesh.receiveShadow = true
  const { center, radius } = geometry.boundingSphere!
  return {
    mesh,
    ranges: { near, past, far },
    update(x: number, z: number) {
      const d = Math.hypot(center.x - x, center.z - z) - radius
      mesh.visible = d < 210
      if (!mesh.visible) return false
      // The digits measure under six pixels beyond 70 m.
      const legible = Math.hypot(sign.x - x, sign.z - z) < 70
      geometry.setDrawRange(...(d >= 45 ? far : legible ? near : past))
      return true
    },
    setDusk(enabled: boolean) {
      dusk.value = Number(enabled)
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
