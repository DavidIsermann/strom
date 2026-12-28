import { Color, Vector3 } from 'three'
import type { XYZ } from '../world/path'
import { seeded } from '../world/path'
import { tile } from './atlas'
import { hedge } from './gardens'
import type { Place } from './place'

const bark = 0x6b5b4a
const up = new Vector3(0, 1, 0)
const golden = Math.PI * (3 - Math.sqrt(5))
const ink = new Color()
const shade = (hex: number, k: number) => ink.setHex(hex).multiplyScalar(k).getHex()

// Opaque and dark, inside the boughs. Keeps the sky from showing through
// without the many layers of cards that a closed crown would need.
function heart(g: Place, base: Vector3, rings: [number, number][], hex: number) {
  const sides = 7
  const p = ([y, r]: [number, number], i: number) => {
    const a = (2 * Math.PI * (i % sides)) / sides
    const wobble = r * (1 + 0.13 * Math.sin(a * 3 + y * 1.7))
    return new Vector3(base.x + Math.cos(a) * wobble, base.y + y, base.z + Math.sin(a) * wobble)
  }
  for (let j = 1; j < rings.length; j++)
    for (let i = 0; i < sides; i++) {
      const a = p(rings[j - 1], i),
        b = p(rings[j - 1], i + 1),
        c = p(rings[j], i + 1),
        d = p(rings[j], i)
      g.quad(a, b, c, d, hex, tile.mass)
    }
}

/** Height and radius in metres. `low` is the underside of the crown. */
export function broadleaf(
  g: Place,
  s: number,
  d: number,
  height: number,
  radius: number,
  tint: number,
  low = 0.2,
) {
  const f = g.frame(s, d)
  const base = new Vector3().copy(f.origin)
  const rand = seeded(Math.round(s * 10 + d * 1000))
  const shrub = height < 6.5
  const ry = (height * (1 - low)) / 2
  const centre = base.clone().addScaledVector(up, height - ry)
  g.level = 0
  if (!shrub) {
    const r = 0.05 + height * 0.014
    g.beam(f.at(0, -0.3, 0), f.at(0, height * 0.6, 0), r, bark, r * 0.45, 5)
    for (let i = 0; i < 4; i++) {
      const a = i * golden + rand()
      g.beam(
        f.at(0, height * (0.24 + i * 0.06), 0),
        f.at(Math.cos(a) * radius * 0.6, height * (0.5 + i * 0.07), Math.sin(a) * radius * 0.6),
        r * 0.42,
        bark,
        r * 0.15,
      )
    }
  }
  const rings = [-0.99, -0.62, 0, 0.6, 0.97].map((y): [number, number] => [
    height - ry + y * ry * 0.83,
    radius * 0.72 * Math.sqrt(1 - y * y),
  ])
  heart(g, base, rings, shade(tint, 0.62))
  const n = Math.round(shrub ? 20 + radius * 13 : 58 + radius * 17)
  for (let i = 0; i < n; i++) {
    const y = 1 - (1.84 * (i + 0.5)) / n
    const a = i * golden
    const ring = Math.sqrt(1 - y * y)
    const out = new Vector3(Math.cos(a) * ring, y, Math.sin(a) * ring)
    // A few deep lobes break up the outline of the ellipsoid.
    const lobe = 0.76 + 0.17 * Math.sin(a * 2 + y * 4 + s) + 0.16 * rand()
    const at = centre
      .clone()
      .add(
        new Vector3(out.x * radius * lobe, out.y * ry * (0.86 + 0.08 * rand()), out.z * radius * lobe),
      )
    const side = new Vector3(-Math.sin(a), 0, Math.cos(a))
    // Alternate cards along the shell and cards pointing out of it. The latter
    // draw the ragged edge against the sky.
    const plane =
      i % 2 ? out.clone().addScaledVector(side, rand() - 0.5) : side.addScaledVector(up, rand() - 0.5)
    const u = new Vector3().crossVectors(plane.normalize(), i % 4 > 1 ? up : out)
    if (u.lengthSq() < 0.05) u.set(1, 0, 0)
    u.normalize()
    const v = new Vector3().crossVectors(plane, u).normalize()
    const w = 0.34 + radius * (0.16 + 0.1 * rand())
    const normal = out.clone().addScaledVector(up, 0.35).normalize()
    g.level = i % 5 < 2 ? 0 : i % 5 < 4 ? 1 : 2
    const k = 0.7 + 0.26 * (y * 0.5 + 0.5) + 0.2 * rand()
    g.leaf(at, u.multiplyScalar(w), v.multiplyScalar(w * 0.74), normal, shade(tint, k), tile.crown)
  }
  g.level = 0
}

/** Layered boughs around one leader. `flat` widens the top of an old cedar. */
export function conifer(
  g: Place,
  s: number,
  d: number,
  height: number,
  radius: number,
  tint: number,
  flat = 0,
) {
  const f = g.frame(s, d)
  const base = new Vector3().copy(f.origin)
  const rand = seeded(Math.round(s * 10 + d * 1000))
  const spread = (t: number) =>
    radius * Math.min(1, 0.62 + t * 1.7) * Math.max(0.09, (1 - t) ** (0.95 - flat * 0.5))
  g.level = 0
  const r = 0.08 + height * 0.017
  g.beam(f.at(0, -0.3, 0), f.at(0, height * 0.94, 0), r, bark, 0.04, 5)
  const rings = [0.1, 0.24, 0.45, 0.68, 0.93].map((t): [number, number] => [
    height * t,
    spread(t) * (t === 0.1 ? 0.12 : 0.56),
  ])
  heart(g, base, rings, shade(tint, 0.6))
  const tiers = Math.round(height / 0.9)
  for (let j = 0; j < tiers; j++) {
    const t = 0.13 + (0.84 * j) / (tiers - 1)
    const boughs = t > 0.86 ? 5 : 9
    for (let i = 0; i < boughs; i++) {
      const a = (2 * Math.PI * (i + rand() * 0.5)) / boughs + j * golden
      // Old trees lose their regular tiers and carry a few boughs well beyond.
      const reach = spread(t) * (0.66 - 0.14 * flat + (0.46 + 0.2 * flat) * rand())
      const pitch = t > 0.9 ? 0.75 : 0.16 - 0.3 * (1 - t) + 0.22 * rand()
      const out = new Vector3(
        Math.cos(a) * Math.cos(pitch),
        Math.sin(pitch),
        Math.sin(a) * Math.cos(pitch),
      )
      const side = new Vector3(-Math.sin(a), 0, Math.cos(a))
      const top = new Vector3().crossVectors(side, out)
      if (top.y < 0) top.negate()
      const at = base
        .clone()
        .addScaledVector(up, height * t - 0.1)
        .addScaledVector(out, reach * 0.56)
      const normal = new Vector3(out.x * 0.75, 0.62, out.z * 0.75).normalize()
      const k = 0.72 + 0.27 * t + 0.17 * rand()
      // Two leaning blades per bough. Seen level from the dyke, a single
      // horizontal one would vanish into its own edge.
      for (const lean of [-1, 1]) {
        const v = side
          .clone()
          .multiplyScalar(0.8)
          .addScaledVector(top, lean * (0.5 + 0.24 * rand()))
          .normalize()
          .multiplyScalar(0.2 + reach * 0.21)
        g.level = lean > 0 ? (i % 2 ? 0 : 1) : i % 3 ? 1 : 2
        g.leaf(at, out.clone().multiplyScalar(reach * 0.47), v, normal, shade(tint, k), tile.needles)
      }
    }
  }
  g.level = 0
}

// Clipped party hedge from the dyke towards the house, across the ride.
function party(g: Place, s: number, near: number, far: number, height: number, tint: number) {
  const n = Math.ceil((far - near) / 2.2)
  const at = (i: number) => g.frame(s, near + ((far - near) * i) / n)
  for (let i = 0; i < n; i++) {
    const a = at(i),
      b = at(i + 1)
    const p = (f: typeof a, u: number, y: number): XYZ => f.at(u, y, 0)
    for (const u of [-0.42, 0.42])
      g.quad(
        p(a, u, -0.2),
        p(b, u, -0.2),
        p(b, u * 0.9, height),
        p(a, u * 0.9, height),
        tint,
        tile.thorn,
      )
    g.quad(
      p(a, -0.38, height),
      p(a, 0.38, height),
      p(b, 0.38, height),
      p(b, -0.38, height),
      tint,
      tile.thorn,
    )
    if (i === 0)
      g.quad(
        p(a, -0.42, -0.2),
        p(a, 0.42, -0.2),
        p(a, 0.38, height),
        p(a, -0.38, height),
        tint,
        tile.thorn,
      )
  }
}

/** Gardens between Walbecker and Kalkarer Straße. Stations and distances from
 * the orthophoto, heights above ground from DOM1 minus DGM1. Species are read
 * from colour and outline only. */
export function grove(g: Place) {
  // Seen from the crest the bank hides everything below about 7 m, so the
  // lawns, ponds and terraces behind the boundary are left out.
  hedge(g, 9474, 9500, 20.9, 1.7, 0x6d8a45)
  conifer(g, 9479.5, 23.6, 8.5, 2.7, 0x5c7a4c)
  for (const [s, d, h, r] of [
    [9484.4, 23, 4.3, 1.9],
    [9488.2, 23.2, 4.7, 2.1],
    [9492.1, 23, 5.1, 2],
    [9496.7, 23.6, 5.6, 2.3],
    [9500.6, 25.4, 5.1, 2],
  ])
    broadleaf(g, s, d, h, r, s < 9495 ? 0x9a9d62 : 0x5f7f43, 0.08)

  conifer(g, 9512, 24.6, 13.5, 6, 0x87a2a3, 1)
  broadleaf(g, 9518.6, 32.4, 19.4, 2.5, 0x9cb566, 0.16)
  broadleaf(g, 9521.3, 23.2, 4.2, 2, 0x6a8544, 0.08)
  broadleaf(g, 9525.8, 23.6, 3.9, 2.1, 0x58773f, 0.08)

  conifer(g, 9536.4, 24.7, 16.7, 6, 0x67835f, 0.8)
  conifer(g, 9541.4, 31.4, 13, 3.1, 0x57734d)
  broadleaf(g, 9533.8, 33.8, 9.3, 2.8, 0x7a4b55, 0.2)
  broadleaf(g, 9547.4, 22.6, 8, 2.8, 0x9fbf58, 0.14)

  hedge(g, 9553.6, 9560, 21.1, 1.25, 0x5d7c43)
  broadleaf(g, 9562.4, 21.6, 4.6, 1.9, 0x4f6f3e, 0.03)
  broadleaf(g, 9566.4, 21.4, 4.4, 2, 0x55753f, 0.03)
  broadleaf(g, 9571.7, 22.3, 4.2, 2.1, 0x5b7a42, 0.05)
  broadleaf(g, 9576.2, 27.2, 7.1, 2.8, 0x86a34e, 0.12)

  conifer(g, 9583, 20.9, 12.6, 3.6, 0x55734c)
  conifer(g, 9587.6, 22.6, 15.6, 4.5, 0x4f6d4a, 0.4)
  broadleaf(g, 9588.6, 30.7, 10.4, 2.3, 0x7d9c4b, 0.18)
  hedge(g, 9590, 9599.5, 18.9, 1.9, 0x557642)
  broadleaf(g, 9604.3, 19, 11.2, 4.1, 0xa5b574, 0.17)
  broadleaf(g, 9604.8, 28.6, 10, 3.4, 0x9cab5c, 0.18)
  hedge(g, 9609.5, 9627, 16.4, 1.55, 0x6a8a45)
  party(g, 9619, 17, 28, 2.2, 0x6d8c48)
}
