import type { BufferGeometry } from 'three'
import { crossings } from '../eichkamp/footprint'
import { data, streetLevel } from '../eichkamp/pavement'
import type { P, Plan } from '../messe/geometry'
import type { Circuit } from '../world/course'
import { clamp, mix, seeded } from '../world/path'
import { closedLoop, nameBoard } from './signs'
import { turf, type Ground, type Site } from './site'
import { stone } from './park'

/** Ruderal strip between the bus loop and the forest car park, OSM way
 * 1036897566 in metres along and right of the riding line. The street
 * stage paves over it. The three sides meet in rounded, worn tips. */
export const strip: readonly Plan[] = [
  [-37.6, 9.4],
  [-21.2, 22],
  [-30.9, 19.4],
  [-39.2, 11],
]
// Eichkamp lays the setts of the loop 13.5 cm above the terrain.
export const setts = 0.135
const crown = 0.12
const smooth = (t: number) => t * t * (3 - 2 * t)
const lawn = [0x75803a, 0x838a45, 0x69763a, 0x918f4d]
const soil = [0x6f5b42, 0x7c684a, 0x645440]

type Edge = { x: number; z: number; nx: number; nz: number; room: number }

/** One continuous surface. Quads always face up, whatever the direction of
 * their outline. The shared vertices are smoothed after batching. */
function drape(site: Site, a: P, b: P, c: P, d: P, color: number) {
  const up = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2])
  if (up > 0) site.body.face(a, b, c, d, color, turf)
  else site.body.face(d, c, b, a, color, turf)
}

function blades(site: Site, [x, y, z]: P, tall: number, count: number, rand: () => number) {
  for (let i = 0; i < count; i++) {
    const a = rand() * 6.283
    const c = Math.cos(a),
      d = Math.sin(a)
    const u = x + (rand() - 0.5) * 0.34,
      v = z + (rand() - 0.5) * 0.34
    const h = tall * (0.55 + 0.6 * rand())
    const lean = h * (0.12 + 0.5 * rand())
    const w = 0.009 + 0.008 * rand()
    const tint = [0x697136, 0x82934e, 0x6a843b, 0x98954a, 0xb3a262][Math.floor(rand() * 5)]
    site.body.face(
      [u - d * w, y - 0.05, v + c * w],
      [u + d * w, y - 0.05, v - c * w],
      [u + c * lean, y + h, v + d * lean],
      null,
      tint,
    )
  }
}

function planted(site: Site) {
  const rand = seeded(1929)
  const [a, c, n, b] = strip
  const first = Math.hypot(n[0] - b[0], n[1] - b[1])
  const last = Math.hypot(c[0] - n[0], c[1] - n[1])
  const bend = first / (first + last)
  const south = (t: number): Plan => [mix(a[0], c[0], t), mix(a[1], c[1], t)]
  const north = (t: number): Plan =>
    t < bend
      ? [mix(b[0], n[0], t / bend), mix(b[1], n[1], t / bend)]
      : [mix(n[0], c[0], (t - bend) / (1 - bend)), mix(n[1], c[1], (t - bend) / (1 - bend))]
  const width = (t: number) => {
    const p = south(t),
      q = north(t)
    return Math.hypot(p[0] - q[0], p[1] - q[1])
  }
  const long = 30,
    wide = 7
  const wear = Array.from({ length: 2 * (long + 1) }, () => rand())
  /** Height over the setts. Feet stay below them, all the way around. */
  function at(t: number, f: number): P {
    const w = width(t)
    const p = south(t),
      q = north(t)
    const near = Math.min(f, 1 - f) * w
    const end = Math.min(t, 1 - t) * 20
    const h = mix(-0.07, crown, smooth(clamp(Math.min(near, end) / 0.75, 0, 1)))
    const [x, y, z] = site.foot(mix(p[0], q[0], f), mix(p[1], q[1], f))
    return [x, y + setts + h, z]
  }
  function node(i: number, j: number) {
    // Uneven rims. Keep the wear inside the surveyed outline.
    const ragged = (side: number) => (0.24 * wear[2 * i + side]) / Math.max(1.2, width(i / long))
    return at(i / long, mix(ragged(0), 1 - ragged(1), j / wide))
  }
  site.body.level = 0
  for (let i = 0; i < long; i++)
    for (let j = 0; j < wide; j++) {
      const rim = j === 0 || j === wide - 1 || i === 0 || i === long - 1
      const tones = rim || rand() < 0.16 ? soil : lawn
      drape(
        site,
        node(i, j),
        node(i + 1, j),
        node(i + 1, j + 1),
        node(i, j + 1),
        tones[Math.floor(rand() * tones.length)],
      )
    }
  for (let i = 0; i < 330; i++) {
    const t = 0.03 + 0.94 * rand(),
      f = 0.08 + 0.84 * rand()
    site.body.level = i % 3 ? 2 : 1
    blades(site, at(t, f), 0.09 + 0.16 * rand() ** 2, 5, rand)
  }
  // Nobody mows around a post or a stone.
  const lift = setts + crown
  site.body.level = 0
  nameBoard(site, -37.35, 11.55, lift)
  closedLoop(site, -36.9, 10.35, lift)
  stone(site, -38.15, 10.75, 0.48, true, lift)
  stone(site, -29.9, 18.75, 0.5, true, lift)
  site.body.level = 2
  for (const [s, r] of [
    [-37.35, 11.55],
    [-36.9, 10.35],
    [-38.15, 10.75],
    [-29.9, 18.75],
  ]) {
    for (let i = 0; i < 9; i++) {
      const [x, y, z] = site.foot(s + (rand() - 0.5) * 0.75, r + (rand() - 0.5) * 0.75)
      blades(site, [x, y + lift - 0.03, z], 0.25, 5, rand)
    }
  }
}

/** Unpaved outer edges of the footways beside the lane, as short runs. */
function verges(course: Circuit, level: Ground) {
  const paved = [data.asphalt, data.sidewalk, data.mosaic].map(crossings)
  const clear = (x: number, z: number) => !paved.some((inside) => inside(x, z))
  const origin = course.at(0)
  const runs: Edge[][] = []
  for (const [rings] of data.sidewalk) {
    let x = 0,
      z = 0
    for (const ring of rings) {
      const corners: Plan[] = []
      for (let i = 0; i < ring.length; i += 2) {
        x += ring[i]
        z += ring[i + 1]
        corners.push([x * 0.05, z * 0.05])
      }
      if (!corners.some(([u, v]) => Math.hypot(u - origin.x, v - origin.z) < 60)) continue
      const samples: Edge[] = []
      corners.forEach((a, i) => {
        const b = corners[(i + 1) % corners.length]
        const length = Math.hypot(b[0] - a[0], b[1] - a[1])
        const n = Math.max(1, Math.round(length / 0.62))
        if (length < 0.01) return
        for (let j = 0; j < n; j++)
          samples.push({ x: mix(a[0], b[0], j / n), z: mix(a[1], b[1], j / n), nx: 0, nz: 0, room: 0 })
      })
      const count = samples.length
      let run: Edge[] = []
      // One extra sample closes the ring around the island.
      for (let i = 0; i <= count; i++) {
        const p = samples[i % count]
        const u = p.x - origin.x,
          v = p.z - origin.z
        const s = u * origin.dx + v * origin.dz,
          r = v * origin.dx - u * origin.dz
        let edge: Edge | undefined
        // Leave the paved back of the shelter at the eastern corner alone.
        const waiting = s > 0.8 && r > 11.2
        if (s > -36 && s < 37 && r > 4.6 && r < 19.6 && !waiting) {
          const a = samples[(i + count - 1) % count],
            b = samples[(i + 1) % count]
          const l = Math.hypot(b.x - a.x, b.z - a.z) || 1
          for (const side of [-1, 1]) {
            const nx = (side * (b.z - a.z)) / l,
              nz = (-side * (b.x - a.x)) / l
            // Fold no further than halfway into the pointed corners.
            const room = [0.95, 0.75, 0.55, 0.35].find((w) =>
              [0.3 * w, w, 2 * w].every((d) => clear(p.x + nx * d, p.z + nz * d)),
            )
            if (room) edge = { ...p, nx, nz, room }
          }
        }
        if (edge) run.push(edge)
        if ((!edge || i === count) && run.length) {
          if (run.length > 3) runs.push(run)
          run = []
        }
      }
    }
  }
  return runs.map((run) => {
    const last = run[run.length - 1]
    const closed = last.x === run[0].x && last.z === run[0].z
    return run.map((p, i) => ({
      ...p,
      top: level(p.x, p.z) + 0.092,
      // Open runs sink into the grass over their last two samples.
      fade: closed ? 1 : Math.min(1, i / 2, (run.length - 1 - i) / 2),
    }))
  })
}

/** Trodden soil and rough grass close the open step behind the slabs. */
function banks(site: Site, course: Circuit) {
  const rand = seeded(1305)
  for (const run of verges(course, streetLevel(course, site.ground))) {
    const rows = run.map((p) => {
      const reach = p.room * (0.76 + 0.24 * rand())
      return [0.012, 0.34, 0.72, 1].map((f): P => {
        const x = p.x + p.nx * reach * f,
          z = p.z + p.nz * reach * f
        const natural = site.ground(x, z)
        const joint = Math.max(p.top - 0.022, natural + 0.02)
        const y = f === 1 ? natural - 0.05 : mix(joint, natural + 0.022, smooth(clamp(f / 0.72, 0, 1)))
        return [x, mix(natural - 0.05, y, p.fade), z]
      })
    })
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1],
        b = rows[i]
      site.body.level = 0
      for (let j = 0; j < 3; j++) {
        const tones = j === 0 || (j === 1 && rand() < 0.35) ? soil : lawn
        drape(site, a[j], b[j], b[j + 1], a[j + 1], tones[Math.floor(rand() * tones.length)])
      }
      for (let k = 0; k < 3; k++) {
        const f = 0.25 + 0.75 * rand(),
          t = rand()
        const j = f < 0.6 ? 1 : 2
        const at = (axis: 0 | 1 | 2) =>
          mix(mix(a[j - 1][axis], b[j - 1][axis], t), mix(a[j][axis], b[j][axis], t), f)
        site.body.level = k ? 2 : 1
        blades(site, [at(0), at(1), at(2)], 0.07 + 0.17 * rand() ** 2, 4, rand)
      }
    }
  }
}

export function forecourt(site: Site, course: Circuit) {
  planted(site)
  banks(site, course)
}

/** Weld normals and tints of the draped surfaces and give their finish a
 * common metric origin. Solid objects keep their own flat faces. */
export function weld(geometry: BufferGeometry) {
  const position = geometry.getAttribute('position'),
    normal = geometry.getAttribute('normal'),
    color = geometry.getAttribute('color'),
    surface = geometry.getAttribute('surface')
  const nodes = new Map<string, number[]>()
  const at = (i: number) =>
    [position.getX(i), position.getY(i), position.getZ(i)].map((n) => Math.round(n * 1000)).join()
  for (let i = 0; i < position.count; i++) {
    if (surface.getZ(i) !== turf) continue
    const key = at(i)
    const sum = nodes.get(key) ?? [0, 0, 0, 0, 0, 0, 0]
    nodes.set(key, sum)
    const part = [normal, color].flatMap((a) => [a.getX(i), a.getY(i), a.getZ(i)])
    part.forEach((n, j) => (sum[j] += n))
    sum[6]++
  }
  const { x, z } = geometry.boundingSphere!.center
  for (let i = 0; i < position.count; i++) {
    if (surface.getZ(i) !== turf) continue
    const [a, b, c, red, green, blue, n] = nodes.get(at(i))!
    const l = Math.hypot(a, b, c)
    normal.setXYZ(i, a / l, b / l, c / l)
    color.setXYZ(i, red / n, green / n, blue / n)
    surface.setXY(i, position.getX(i) - x, position.getZ(i) - z)
  }
}
