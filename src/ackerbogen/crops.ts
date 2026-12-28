import { Color } from 'three'
import { mix, seeded, type Path, type XYZ } from '../world/path'
import { Batch, type Ground } from './batch'
import { Kind } from './material'
import plan from './fields.csv?raw'

const crops = {
  wheat: { kind: Kind.Wheat, color: new Color(0xb19a61), height: 0.66, tile: 0 },
  green: { kind: Kind.Green, color: new Color(0x647941), height: 0.41, tile: 1 },
  cut: { kind: Kind.Cut, color: new Color(0xa28553), height: 0.11, tile: 3 },
}
const clay = new Color(0x77583e)
const headland = new Color(0x788047)
type Point = { x: number; z: number; u: number; v: number }

export function spray(
  batch: Batch,
  tile: number,
  x: number,
  y: number,
  z: number,
  dx: number,
  dz: number,
  rise: number,
  tint: Color,
  light: number,
  bend: number,
  leanX = 0,
  leanZ = 0,
  ny = 1,
) {
  const u = (tile % 2) * 0.5,
    v = (tile >> 1) * 0.5
  let k = 0
  for (let i = 0; i < 4; i++) {
    const side = i === 1 || i === 2 ? 1 : -1
    const top = i >= 2 ? 1 : 0
    k = batch.vertex(
      x + dx * side + leanX * top,
      y + rise * top,
      z + dz * side + leanZ * top,
      tint,
      light * (top ? 1.32 : 0.29),
      u + (side === 1 ? 0.498 : 0.002),
      v + 0.002 + top * 0.496,
      top * bend,
      side * dx * 0.47 + leanX,
      ny,
      side * dz * 0.47 + leanZ,
    )
  }
  batch.face(k - 3, k - 2, k - 1, k)
}

// The two 1.68 m wheel tracks are pressed down between raised shoulders.
// Coordinates are continuous across polygon cuts and aligned to the DOP rows.
function growth(x: number, z: number, u: number) {
  const lane = Math.abs(Math.abs(u - 18 * Math.floor(u / 18) - 9) - 0.84)
  return (
    (0.95 + 0.045 * Math.sin(x * 1.7 + z) + 0.065 * Math.sin(x * 0.33 - z * 0.43)) *
    (1 - 0.56 * Math.max(0, 1 - lane / 0.46))
  )
}

// Do not allocate foreground blades on the far edge of a field. A
// 12 m sample plus 7 m slack also covers the road between samples.
function roadside(course: Path) {
  const samples: XYZ[] = []
  for (let s = 19400; s < 24000; s += 12) samples.push(course.position(s))
  return (x: number, z: number, r: number) =>
    samples.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < (r + 7) ** 2)
}
export function fields(course: Path, ground: Ground, surface: Batch, edge: Batch, near: Batch) {
  const random = seeded(254392),
    variation = seeded(773915)
  const within = roadside(course)
  for (const row of plan.trim().split('\n')) {
    const [, name, angle, ...coordinates] = row.split(',')
    const crop = crops[name as keyof typeof crops]
    const { kind, color, height, tile } = crop
    const stubble = kind === Kind.Cut
    const a = (Number(angle) * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a)
    const ring: Point[] = []
    for (let i = 0; i < coordinates.length; i += 2) {
      const x = Number(coordinates[i]),
        z = Number(coordinates[i + 1])
      ring.push({ x, z, u: -x * s + z * c, v: x * c + z * s })
    }
    const sides = ring.map((p, i) => ({ p, q: ring[(i + 1) % ring.length] }))
    const tint = color.clone().multiplyScalar(0.93 + random() * 0.13)

    // Sweep the outline across the tractor's heading. Every corner is a
    // cut, so intersections within each slab are linear, even at driveways.
    const cuts = ring.map((p) => p.u)
    const start = Math.min(...cuts),
      end = Math.max(...cuts)
    for (let i = 18 * Math.floor(start / 18); i < end; i += 18) {
      for (const delta of [2.4, 7.66, 8.16, 9, 9.84, 10.34, 15.6]) {
        const u = i + delta
        if (u > start && u < end) cuts.push(u)
      }
    }
    cuts.sort((x, y) => x - y)
    const cache = new Map<number, number>()
    function top(u: number, v: number) {
      const key = Math.round(u * 1000) * 50000000 + Math.round(v * 1000)
      const found = cache.get(key)
      if (found !== undefined) return found
      const x = c * v - s * u,
        z = s * v + c * u
      const factor = growth(x, z, u)
      const y = ground(x, z) + height * factor
      const t = 0.065 * Math.sin(v * 0.71 + u)
      const id = surface.vertex(x, y, z, tint, 0.77 + 0.24 * factor, u, v, kind, -s * t, 1, c * t)
      cache.set(key, id)
      return id
    }
    type Crossing = { left: number; right: number }
    function strip(lo: Crossing, hi: Crossing, left: number, right: number) {
      // Clip the trapezoid to the same 5.5 m grid along the rows. This
      // bounds triangle size even at very acute ends beside the dike.
      type UV = { u: number; v: number }
      const span = 5.5
      const start = Math.floor(Math.min(lo.left, lo.right) / span) * span
      const end = Math.max(hi.left, hi.right)
      const corners = [
        { u: left, v: lo.left },
        { u: right, v: lo.right },
        { u: right, v: hi.right },
        { u: left, v: hi.left },
      ]
      function clip(poly: UV[], cut: number, above: boolean) {
        const result: UV[] = []
        let a = poly[poly.length - 1]
        for (const b of poly) {
          if (a.v > cut !== b.v > cut)
            result.push({ u: mix(a.u, b.u, (cut - a.v) / (b.v - a.v)), v: cut })
          if (b.v > cut === above) result.push(b)
          a = b
        }
        return result
      }
      for (let v = start; v < end; v += span) {
        const poly = clip(clip(corners, v, true), v + span, false)
        const ids = poly.map((p) => top(p.u, p.v))
        for (let i = 2; i < ids.length; i++) surface.face(ids[0], ids[i - 1], ids[i])
        // A skirt on the slanting edge closes the gap to the uneven rim.
        for (let i = 0; i < poly.length; i++) {
          const j = (i + 1) % poly.length,
            a = poly[i],
            b = poly[j]
          if (a.u === b.u || (a.v === b.v && (a.v === v || a.v === v + span))) continue
          const fall = ({ u, v }: UV) => {
            const x = c * v - s * u,
              z = s * v + c * u
            return surface.vertex(x, ground(x, z) - 0.06, z, tint, stubble ? 0.65 : 0.32, u, v, kind)
          }
          surface.face(ids[i], ids[j], fall(b), fall(a))
        }
      }
    }
    for (let i = 1; i < cuts.length; i++) {
      const left = cuts[i - 1],
        right = cuts[i]
      if (right - left < 1e-6) continue
      const mid = (left + right) * 0.5
      const hit: Crossing[] = []
      for (const { p, q } of sides) {
        if (p.u < mid === q.u < mid) continue
        const rate = (q.v - p.v) / (q.u - p.u)
        hit.push({ left: p.v + rate * (left - p.u), right: p.v + rate * (right - p.u) })
      }
      hit.sort((a, b) => a.left + a.right - b.left - b.right)
      for (let j = 1; j < hit.length; j += 2) strip(hit[j - 1], hit[j], left, right)
    }

    // Keep an irregular dark root line below the lit ears. The outer
    // earth lip sinks under the existing ground, leaving no straight seam.
    for (const { p, q } of sides) {
      const len = Math.hypot(p.x - q.x, p.z - q.z)
      const spacing = within((p.x + q.x) / 2, (p.z + q.z) / 2, 34 + len * 0.5) ? 1.31 : 3.25
      const n = Math.ceil(len / spacing),
        dx = (q.x - p.x) / len,
        dz = (q.z - p.z) / len
      const nx = -dz,
        nz = dx
      let previous = 0
      for (let i = 0; i <= n; i++) {
        const f = i / n,
          x = mix(p.x, q.x, f),
          z = mix(p.z, q.z, f),
          u = mix(p.u, q.u, f)
        const h = height * growth(x, z, u)
        const soil = ground(x, z)
        const apron = 0.58 + random() * 0.33
        // A short, irregular ramp of bleached straw meets the headland.
        // A vertical, dark root line here reads as a kerb from the wide camera.
        const shoulder = stubble ? apron * 0.57 : 0.32
        const rootWidth = stubble ? apron * 0.31 : 0.07
        const k = surface.vertex(
          x + nx * apron,
          ground(x + nx * apron, z + nz * apron) - 0.045,
          z + nz * apron,
          headland,
          0.88,
          x,
          z,
          Kind.Soil,
        )
        surface.vertex(
          x + nx * shoulder,
          ground(x + nx * shoulder, z + nz * shoulder) + 0.054,
          z + nz * shoulder,
          stubble ? headland : clay,
          0.74 + random() * 0.39,
          x,
          z,
          Kind.Soil,
        )
        surface.vertex(
          x + nx * rootWidth,
          soil + (stubble ? h * 0.74 : 0.023),
          z + nz * rootWidth,
          tint,
          stubble ? 0.71 : 0.24,
          x,
          z,
          Kind.Soil,
          nx,
          stubble ? 1.6 : 0.35,
          nz,
        )
        surface.vertex(x, soil + h * 0.92, z, tint, 0.84, x, z, Kind.Soil, nx, 0.79, nz)
        if (i > 0)
          for (let j = 0; j < 3; j++) surface.face(previous + j, k + j, k + j + 1, previous + j + 1)
        previous = k
        if (i === n) continue
        const reach = len / n
        const x0 = x + dx * reach * 0.5,
          z0 = z + dz * reach * 0.5
        const rise = height * growth(x0, z0, -x0 * s + z0 * c)
        const span = reach * (0.82 + random() * 0.19)
        const root = ground(x0, z0) - 0.038
        spray(
          edge,
          tile,
          x0 + nx * 0.13,
          root,
          z0 + nz * 0.13,
          span * dx,
          span * dz,
          rise * 1.43 + 0.036,
          tint,
          0.88 + random() * 0.34,
          height * 1.4,
          nx * 0.08,
          nz * 0.08,
        )
        if (!within(x0, z0, 44)) continue
        if (stubble && random() < 0.72) {
          spray(
            near,
            3,
            x0 + nx * 0.27,
            root,
            z0 + nz * 0.27,
            span * dx,
            span * dz,
            0.21 + 0.13 * Math.sin(x0 * 0.55 - z0),
            tint,
            1,
            0.31,
            nx * 0.21,
            nz * 0.21,
          )
          continue
        }
        const tilt = random() - 0.5
        for (let j = 0; j < 3; j++) {
          const shift = 0.08 + random() * 0.27 - j * 0.67
          const a = x0 + nx * shift + dx * tilt,
            b = z0 + nz * shift + dz * tilt
          const r = growth(a, b, -a * s + b * c)
          spray(
            near,
            tile,
            a,
            ground(a, b) - 0.047,
            b,
            dx * 0.87 + tilt * nx * 0.62,
            dz * 0.87 + tilt * nz * 0.62,
            height * r * (1.34 + random() * 0.26) + 0.05,
            tint,
            0.79 + random() * 0.46,
            height * 1.65,
            nx * 0.05,
            nz * 0.07,
          )
        }
        // Stagger highlights inside the first few rows rather than
        // terminating the canopy at a single fringe of upright cards.
        if (tile !== 3 && within(x0, z0, 23))
          for (let j = 0; j < 4; j++) {
            const shift = 1.5 + (j + variation()) * 1.55
            const a = x0 - nx * shift,
              b = z0 - nz * shift
            const r = growth(a, b, -a * s + b * c)
            spray(
              near,
              tile,
              a,
              ground(a, b),
              b,
              dx * 0.95 + 0.37 * nx,
              dz * 0.95 + 0.37 * nz,
              height * r * (1.28 + variation() * 0.29),
              tint,
              0.94 + variation() * 0.29,
              height * 1.48,
              nx * 0.08,
              nz * 0.08,
            )
          }
        if (random() < 0.65)
          spray(
            near,
            3,
            x0 + nx * 0.51,
            root,
            z0 + nz * 0.51,
            span * dx,
            span * dz,
            0.32 + random() * 0.34,
            headland,
            1.08,
            0.78,
            nx * 0.08,
            nz * 0.08,
          )
      }
    }
  }
}
