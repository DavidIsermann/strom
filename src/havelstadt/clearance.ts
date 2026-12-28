import type { Circuit } from '../world/course'

export type Section = {
  from: number
  to: number
  kind: 'krone' | 'chaussee' | 'urban'
}
export type Exclusion = { x: number; z: number; radius: number }
type Disc = Exclusion & { r2: number }

function distanceSq(ax: number, az: number, bx: number, bz: number) {
  const x = bx - ax,
    z = bz - az
  const t = Math.max(0, Math.min(1, -(ax * x + az * z) / (x * x + z * z || 1)))
  return (ax + x * t) ** 2 + (az + z * t) ** 2
}

// Full projected triangles include the roof over an exclusion centre,
// but leave courtyards open. A vertical wall degenerates to a segment.
function overlaps(disc: Disc, points: Float32Array, i: number, j: number, k: number) {
  const { x, z, r2 } = disc
  const ax = points[3 * i] - x,
    az = points[3 * i + 2] - z
  const bx = points[3 * j] - x,
    bz = points[3 * j + 2] - z
  const cx = points[3 * k] - x,
    cz = points[3 * k + 2] - z
  const a = ax * bz - bx * az
  const b = bx * cz - cx * bz
  const c = cx * az - ax * cz
  return (
    (a < 0 && b < 0 && c < 0) ||
    (a > 0 && b > 0 && c > 0) ||
    distanceSq(ax, az, bx, bz) <= r2 ||
    distanceSq(bx, bz, cx, cz) <= r2 ||
    distanceSq(cx, cz, ax, az) <= r2
  )
}

const cell = (v: number) => Math.floor(v / 64)

export function clearance(
  course: Pick<Circuit, 'points' | 'distances'>,
  sections: readonly Section[],
  exclusions: readonly Exclusion[],
) {
  const rows = new Map<number, Disc[]>()
  function add({ x, z, radius }: Exclusion) {
    const disc = { x, z, radius, r2: radius * radius }
    for (let i = cell(z - radius); i <= cell(z + radius); i++) {
      let row = rows.get(i)
      if (!row) rows.set(i, (row = []))
      row.push(disc)
    }
  }
  for (const site of exclusions) add(site)
  const { points, distances } = course
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length]
    const longLeft = sections.some(
      (s) => s.kind === 'chaussee' && distances[i] <= s.to + 25 && distances[i + 1] >= s.from - 25,
    )
    // A conservative chain of discs covers the entire capsule, even halfway
    // between samples. Include the 3.45 m photo orbit and both end caps.
    const dx = b.x - a.x,
      dz = b.z - a.z
    const length = Math.hypot(dx, dz)
    const n = Math.max(1, Math.ceil(length / 2))
    const radius = Math.hypot(longLeft ? 6.15 : 3.8, length / (2 * n))
    for (let j = 0; j <= n; j++) add({ x: a.x + (dx * j) / n, z: a.z + (dz * j) / n, radius })
  }
  return (
    xyz: Float32Array,
    indices: Uint32Array,
    first: number,
    count: number,
    begin: number,
    end: number,
  ) => {
    let loX = Infinity,
      hiX = -Infinity,
      loZ = Infinity,
      hiZ = -Infinity
    for (let i = 3 * first; i < 3 * (first + count); i += 3) {
      loX = Math.min(loX, xyz[i])
      hiX = Math.max(hiX, xyz[i])
      loZ = Math.min(loZ, xyz[i + 2])
      hiZ = Math.max(hiZ, xyz[i + 2])
    }
    for (let row = cell(loZ); row <= cell(hiZ); row++) {
      for (const d of rows.get(row) ?? []) {
        if (d.x + d.radius < loX || d.x - d.radius > hiX || d.z + d.radius < loZ || d.z - d.radius > hiZ)
          continue
        for (let i = begin; i < end; i += 3) {
          if (overlaps(d, xyz, indices[i], indices[i + 1], indices[i + 2])) return false
        }
      }
    }
    return true
  }
}
