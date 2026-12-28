import { clamp, mix, offset, type Path, type XYZ } from '../world/path'

export type Post = Pick<XYZ, 'x' | 'z'> & { station: number; kind: number }

type Bed = { from: number; to: number; start: number; end: number; half: number; centre: boolean }
type Kind = 1 | 2 | 4 | 7 | 8
type Quad = (a: XYZ, b: XYZ, c: XYZ, d: XYZ, kind: Kind) => void

// Side road on Heerstraße, then Jafféstraße. The two central refuges
// either side of the junction at Messe Süd are offset from each other.
// Preserve breaks at side streets, entrances and at the station.
const strips = [
  [17284, 17397, -5.02, -5.02, 1.12],
  [17418, 17549, -5.08, -5.08, 1.18],
  [18143, 18205, -10.58, -10.69, 0.72],
  [18641, 18932, -9.93, -9.63, 0.74],
  [18964, 19056, -5.14, -5.19, 1.22],
  [19064, 19119, -4.89, -4.89, 0.99],
  [19150, 19197, -4.71, -4.71, 0.81],
  [19486, 20116, -4.46, -4.46, 0.585],
  [20129, 20186, -14.13, -14.25, 0.88],
  [20197, 20251, -10.97, -11.34, 0.78],
  [20257, 20438, -4.46, -4.46, 0.585],
  [20454, 20510, -4.46, -4.46, 0.585],
  [20602, 20696, -4.46, -4.46, 0.585],
] as const

function axis(b: Bed, s: number) {
  return mix(b.start, b.end, clamp((s - b.from) / (b.to - b.from), 0, 1))
}

/** The central roadway, shoulders and parking lanes are a union of
 * individually surveyed surfaces. Rebuild the little raised areas
 * around lamp bases that were lost when those polygons were joined. */
export function kerbBeds(course: Path, posts: readonly Post[]) {
  const beds: Bed[] = []
  for (const [from, to, start, end, half] of strips) {
    if (posts.some((p) => p.station > from && p.station < to))
      beds.push({ from, to, start, end, half, centre: Math.abs(start) > 8 })
  }
  for (const post of posts) {
    const s = post.station
    const p = course.at(s, 4)
    const lateral = (post.z - p.z) * p.dx - (post.x - p.x) * p.dz
    if (beds.some((b) => s > b.from && s < b.to && Math.abs(lateral - axis(b, s)) < b.half - 0.14))
      continue
    const centre = post.kind >= 4
    const gap = Math.abs(lateral) - (lateral < 0 ? 3.83 : 2.33)
    const half = Math.min(centre ? 0.81 : 0.58, Math.max(0.26, gap - 0.06))
    const length = centre ? 2.45 : 1.07
    beds.push({ from: s - length, to: s + length, start: lateral, end: lateral, half, centre })
  }
  return beds
}

export function lampKerbs(
  posts: readonly Post[],
  course: Path,
  level: (x: number, z: number) => number,
  quad: Quad,
) {
  for (const bed of kerbBeds(course, posts)) {
    const { from, to, half, centre } = bed
    const length = to - from
    const radius = Math.min(0.37, half * 0.62)
    const lip = Math.min(0.124, half * 0.24)
    const height = centre ? 0.174 : 0.159
    const n = Math.ceil((length - 2 * radius) / 1.66)
    const cut = (s: number, width: number) => {
      const p = course.at(s, 4),
        r = axis(bed, s)
      return (v: number, h: number) => {
        const vertex = offset(p, r + v * width)
        vertex.y = level(vertex.x, vertex.z) + h
        return vertex
      }
    }
    const show = (a: ReturnType<typeof cut>, b: ReturnType<typeof cut>, k: number) => {
      const inside = 1 - lip / half
      const color = k % 5 === 1 ? 8 : 7
      for (const sign of [-1, 1]) {
        quad(a(sign, -0.06), b(sign, -0.06), b(sign, height), a(sign, height), 4)
        quad(a(sign, height), b(sign, height), b(sign * inside, height), a(sign * inside, height), color)
      }
      quad(a(-inside, height), b(-inside, height), b(inside, height), a(inside, height), centre ? 2 : 1)
    }
    const base = from + radius,
      cap = to - radius
    const close = (s: number, step: number) => {
      const middle = cut(s, half)
      const outer = cut(s + step * radius, half - radius)
      show(middle, outer, 1)
      quad(outer(-1, -0.06), outer(1, -0.06), outer(1, height), outer(-1, height), 4)
      // A lighter stone outlines the tip against the asphalt.
      const band = cut(s + step * radius * 0.68, half - radius * 0.68)
      quad(
        outer(-1, height + 0.004),
        outer(1, height + 0.004),
        band(1, height + 0.004),
        band(-1, height + 0.004),
        8,
      )
    }
    close(base, -1)
    close(cap, 1)
    let prev = cut(base, half)
    for (let i = 1; i <= n; i++) {
      const next = cut(mix(base, cap, i / n), half)
      show(prev, next, i)
      prev = next
    }
  }
}
