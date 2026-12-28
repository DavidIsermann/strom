import { BufferAttribute } from 'three'
import { Builder, type Vec } from '../riverlife/geometry'
import { clamp, mix } from '../world/path'
import { fall, lane, level, point, surface, type Ground, type Row } from './alignment'
import { gantries } from './survey'
import type { fence } from './fence'
import { crossings, junction } from './junction'
import { fittings } from './stern'
import type { Circuit } from '../world/course'

const steel = 0x929896,
  zinc = 0xb7b9b1,
  iron = 0x595f60
const paint = 0xd5d4c7

function pavement(b: Builder, a: Row, c: Row, side: number) {
  const A = (r: number, h = 0) => surface(a, r * side, h)
  const C = (r: number, h = 0) => surface(c, r * side, h)
  const three = a.u < (side > 0 ? 1968 : 1974)
  const concrete = three && side < 0
  b.quad(A(a.inside), A(a.edge), C(c.edge), C(c.inside), concrete ? 0x888684 : 0x68696a)
  const line = (s: number, w: number) => {
    b.quad(
      A(a.inside + s, 0.019),
      A(a.inside + s + w, 0.019),
      C(c.inside + s + w, 0.019),
      C(c.inside + s, 0.019),
      paint,
    )
  }
  line(0.22, 0.15)
  line(0.35 + lane * (three ? 3 : 2), 0.16)
  if (a.u % 18 === (side > 0 ? 0 : 6)) {
    line(0.27 + lane, 0.15)
    if (three) line(0.27 + 2 * lane, 0.15)
  }
  // Two low median rails with a green bed between them.
  const metal = (r: Row, h: number) => surface(r, side * (r.inside - 0.34), h)
  b.quad(metal(a, 0.35), metal(c, 0.35), metal(c, 0.77), metal(a, 0.77), steel, 0.52, 1.08)
  if (a.u % 12 === 0)
    b.quad(
      metal(a, 0.06),
      surface(a, side * (a.inside - 0.48), 0.06),
      surface(a, side * (a.inside - 0.48), 0.59),
      metal(a, 0.59),
      iron,
    )
  b.quad(A(0, 0.045), A(a.inside, 0.005), C(c.inside, 0.005), C(0, 0.045), 0x6a7141, 0.96, 0.8)
}

function shoulder(b: Builder, a: Row, c: Row, side: number, ground: Ground) {
  const raised = crossings.some((v) => a.u >= v.from && a.u < v.to)
  const sand = raised ? 0x94948c : 0x887d66
  const rim = (f: Row, d: number, h = 0) => surface(f, side * (f.edge + d), h + d * fall)
  b.quad(rim(a, 0), rim(a, 1.04, -0.045), rim(c, 1.04, -0.045), rim(c, 0), sand)
  if (!raised) {
    // The DGM already contains the bulk of each bank. Continue the
    // weathered lip to a buried toe, including on the fallback terrain.
    const toe = (f: Row) => {
      const r = f.mid + side * (f.edge + 1.04)
      const height = f.y - fall * f.edge
      const spread = clamp(1.65 * (height - level(ground, f.u, r)) + 1.1, 1.3, 4.4)
      const v = r + side * spread
      return point(f.u, v, Math.min(height - 0.17, level(ground, f.u, v) - 0.33))
    }
    const aa = toe(a),
      cc = toe(c)
    b.quad(
      aa,
      cc,
      rim(c, 1.04, -0.045),
      rim(a, 1.04, -0.045),
      a.u % 30 === 0 ? 0x737342 : 0x6d7044,
      0.55,
      0.98,
    )
  }
  // Leave the gore open where the western slip road branches and rejoins.
  if (side > 0 && ((a.u >= 1950 && a.u < 2064) || (a.u >= 2496 && a.u < 2586))) return
  const rail = (d: number, h: number, q: number, k: number, tint: number) =>
    b.quad(rim(a, d, h), rim(c, d, h), rim(c, q, k), rim(a, q, k), tint)
  if (side > 0) {
    // Fluted steel W profile, seen from the reverse.
    rail(0.54, 0.42, 0.65, 0.53, iron)
    rail(0.65, 0.53, 0.56, 0.63, steel)
    rail(0.56, 0.63, 0.66, 0.76, steel)
    rail(0.66, 0.76, 0.49, 0.79, zinc)
  } else rail(0.52, 0.39, 0.56, 0.78, steel)
  const upright = (t: number) => {
    const at = (d: number, h: number, f = 0) => {
      const p = rim(a, d, h),
        q = rim(c, d, h)
      return point(
        mix(a.u, c.u, t) + f,
        mix(a.mid + a.edge * side, c.mid + c.edge * side, t) + side * d,
        mix(p[1], q[1], t),
      )
    }
    b.quad(
      at(0.77, -0.08, -0.06),
      at(0.77, -0.08, 0.06),
      at(0.77, 0.74, 0.06),
      at(0.77, 0.74, -0.06),
      iron,
      0.57,
      1,
    )
    if (side > 0) b.quad(at(0.57, -0.08), at(0.77, -0.08), at(0.77, 0.74), at(0.57, 0.74), steel)
  }
  upright(0)
  if (side > 0) upright(0.5)
  if (a.u % 48 === 0) {
    const post = (d: number, h: number, lift = 0) => {
      const p = rim(a, d, h)
      p[0] += lift
      return p
    }
    b.quad(post(0.68, 0.75), post(0.9, 0.75), post(0.9, 1.22), post(0.68, 1.17), paint)
    b.quad(
      post(0.66, 0.9, 0.016),
      post(0.91, 0.92, 0.016),
      post(0.91, 1.12, 0.016),
      post(0.66, 1.06, 0.016),
      0x262b2c,
    )
    b.quad(
      post(0.772, 0.95, 0.032),
      post(0.837, 0.95, 0.032),
      post(0.837, 1.07, 0.032),
      post(0.772, 1.07, 0.032),
      0xfff3cb,
    )
  }
}

// Map the steel frames at the surveyed locations. The observer sees
// principally the backs and braces of the inbound sign panels.
function gantry(b: Builder, f: Row, u: number, sign: number) {
  const at = (r: number, y: number, d = 0) => point(u + d, f.mid + sign * r, f.y + y)
  const post = f.edge + 1.39
  for (const r of [f.inside - 0.92, post]) {
    b.beam(at(r, -0.48), at(r, 6.42), 0.34, steel)
    b.beam(at(r, -0.51), at(r, 0.38), 0.53, 0x95928a)
  }
  for (const h of [5.91, 6.46]) b.beam(at(f.inside - 1.19, h), at(post + 0.29, h), 0.175, zinc)
  for (let i = 0; i < 14; i++) {
    const r = f.inside - 0.92 + (i * (post - f.inside + 0.92)) / 14
    b.beam(at(r, 5.91), at(r + 0.53, 6.46), 0.065, iron)
  }
  const exit = sign === 1
  const r = exit ? f.edge - 5.8 : f.inside + 1.4
  const w = exit ? 5.56 : 7.74
  const face = (x: number, y: number) => at(r + x, y, -0.28 * sign)
  b.quad(face(0, 5.62), face(w, 5.62), face(w, 7.92), face(0, 7.92), 0x345f89)
  const back = (x: number, y: number) => at(r + x, y, -0.218 * sign)
  b.quad(back(0, 5.62), back(w, 5.62), back(w, 7.92), back(0, 7.92), 0x7d8480)
  for (let j = 0; j <= 4; j++) b.beam(back((j * w) / 4, 5.62), back((j * w) / 4, 7.92), 0.062, zinc)
  if (exit) {
    // White perimeter and a right arrow. No fictitious destinations.
    for (const y of [5.68, 7.86]) b.beam(face(0.06, y), face(w - 0.06, y), 0.043, paint)
    for (const x of [0.06, w - 0.06]) b.beam(face(x, 5.68), face(x, 7.86), 0.043, paint)
    const end = face(w - 0.62, 7.37)
    b.beam(face(w - 1.97, 6.03), end, 0.113, paint)
    b.beam(face(w - 1.4, 7.37), end, 0.12, paint)
    b.beam(face(w - 0.62, 6.61), end, 0.12, paint)
  }
}

export function road(
  rows: Row[],
  first: number,
  last: number,
  ground: Ground,
  posts: ReturnType<typeof fence>['posts'],
  course: Circuit,
) {
  const b = new Builder(1)
  for (let i = first; i < last; i++) {
    const a = rows[i],
      c = rows[i + 1]
    for (const side of [-1, 1]) {
      pavement(b, a, c, side)
      shoulder(b, a, c, side, ground)
    }
    for (const [u, sign] of gantries) if (a.u <= u && c.u > u) gantry(b, a, u, sign)
  }
  junction(b, rows, first, last, ground)
  if (rows[first].u <= 2299 && rows[last].u > 2299) fittings(b, course, ground)
  posts(b, rows[first].u, rows[last].u)
  const geo = b.finish()
  geo.deleteAttribute('glazing')
  geo.deleteAttribute('warm')
  // Only centimetre positions require full precision.
  const color = geo.getAttribute('color'),
    normal = geo.getAttribute('normal')
  const rgb = new Uint8Array(color.array.length),
    xyz = new Int8Array(normal.array.length)
  for (let j = 0; j < rgb.length; j++) {
    rgb[j] = Math.min(255, Math.round(255 * color.array[j]))
    xyz[j] = Math.round(127 * normal.array[j])
  }
  geo.setAttribute('color', new BufferAttribute(rgb, 3, true))
  geo.setAttribute('normal', new BufferAttribute(xyz, 3, true))
  return geo
}
