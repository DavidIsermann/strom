import type { Circuit } from '../course'
import { clamp, mix, type XYZ } from '../path'
import { segments } from './segments'
import { grid } from './grid'

const smooth = (t: number) => t * t * (3 - 2 * t)

const spacing = 8,
  margin = 3.5
const reach = margin + Math.SQRT2 * spacing
const radius = 95

function roadbed(course: Circuit, mesh: ReturnType<typeof grid>) {
  const edges = segments(course.points, radius)
  const elevated = course.points.map((a, i) => {
    const b = course.points[(i + 1) % course.points.length]
    mesh.refine(a, b, margin, spacing)
    return course.viaduct((course.distances[i] + course.distances[i + 1]) / 2)
  })
  function floor(x: number, z: number) {
    let best = radius ** 2,
      sum = 0,
      weight = 0,
      ceiling = Infinity
    for (const { a, dx, dy, dz, inv, index } of edges(x, z)) {
      const along = ((x - a.x) * dx + (z - a.z) * dz) * inv
      const t = clamp(along, 0, 1)
      const d2 = (x - a.x - t * dx) ** 2 + (z - a.z - t * dz) ** 2
      if (d2 >= radius ** 2) continue

      // Each triangle touching the 3.5 m strip has all its vertices within
      // 3.5 + 8*sqrt(2) m of the segment. Cap them against its *plane*,
      // including beyond both ends. Affine interpolation then preserves the
      // clearance everywhere, even where ramps and the lower road overlap.
      if (d2 < 36 ** 2) {
        const beyond = Math.max(0, Math.sqrt(d2) - reach)
        ceiling = Math.min(ceiling, a.y + dy * along - 0.13 + 0.02 * beyond * beyond)
      }
      // A deck constrains the ground from above but never lifts it. Blend
      // neighbouring approaches to avoid a step on their Voronoi boundary.
      if (elevated[index]) continue
      best = Math.min(best, d2)
      const w = ((1 - d2 / radius ** 2) / (12 + d2)) ** 2
      weight += w
      sum += w * (a.y + dy * t)
    }
    const y = weight
      ? mix(sum / weight - 0.26, 6, smooth(clamp((Math.sqrt(best) - 15) / (radius - 15), 0, 1)))
      : 6
    return Math.min(y, ceiling)
  }
  // Shorten the slope near a path at the water's edge. Leave enough
  // level ground for both the shoulder and the nearest grid diagonal.
  function width({ x, z }: XYZ) {
    let best = 48 ** 2,
      wall = false
    for (const { a, dx, dz, inv, index } of edges(x, z)) {
      if (elevated[index]) continue
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) * inv, 0, 1)
      const d2 = (x - a.x - t * dx) ** 2 + (z - a.z - t * dz) ** 2
      if (d2 < best) {
        best = d2
        wall = course.quayside(course.distances[index])
      }
    }
    return wall ? 0.2 : clamp(Math.sqrt(best) - 10, 3, 10)
  }
  return { floor, width }
}

// Continue the river beyond the surveyed ends so that the closed water
// polygon has no visible cross-bank at either end of the course.
function river({ eastBank: east, westBank: west }: Circuit['geography']) {
  function end(i: number, sign: number) {
    const a = west[i],
      b = east[i]
    const scale = (sign * 3200) / Math.hypot(a.x - b.x, a.z - b.z)
    const dx = (a.z - b.z) * scale,
      dz = (b.x - a.x) * scale
    const extend = (p: XYZ) => ({ x: p.x + dx, y: 0, z: p.z + dz })
    return [extend(a), extend(b)]
  }
  const [nw, ne] = end(0, -1),
    [sw, se] = end(east.length - 1, 1)
  return [ne, ...east, se, sw, ...west.slice().reverse(), nw]
}

export function relief(course: Circuit) {
  const mesh = grid()
  const { floor, width } = roadbed(course, mesh)
  const water = river(course.geography)
  const bank = segments(water, 18)
  // Even-odd fill on integer mesh rows, including bends with multiple channels.
  const crossings = new Map<number, number[]>()
  const widths = water.map(width)
  water.forEach((a, i) => {
    const next = (i + 1) % water.length
    const b = water[next]
    for (let z = Math.ceil(Math.min(a.z, b.z)); z < Math.max(a.z, b.z); z++) {
      const row = crossings.get(z)
      const x = a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z)
      if (row) row.push(x)
      else crossings.set(z, [x])
    }
    const narrow = Math.min(widths[i], widths[next])
    const length = Math.hypot(a.x - b.x, a.z - b.z)
    const step = narrow < 1 ? 1 : narrow <= 3 ? 2 : narrow < 10 ? 4 : length > 1000 ? 32 : 8
    const n = Math.ceil(length / (step * 2))
    let prev = a
    for (let k = 1; k <= n; k++) {
      const p = { x: mix(a.x, b.x, k / n), z: mix(a.z, b.z, k / n), y: 0 }
      mesh.refine(prev, p, narrow < 1 ? 0.4 : narrow < 10 ? 16 : 4, step)
      prev = p
    }
  })

  const { positions, indices, ground } = mesh.build()
  const shore = new Float32Array((2 * positions.length) / 3)
  for (let i = 0; i < positions.length / 3; i++) {
    const x = positions[i * 3],
      z = positions[i * 3 + 2]
    let wet = false
    const row = crossings.get(z)
    if (row) for (const crossing of row) if (x < crossing) wet = !wet
    let best = 18 ** 2,
      slope = 10
    for (const { a, dx, dz, inv, index } of bank(x, z)) {
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) * inv, 0, 1)
      const d2 = (x - a.x - t * dx) ** 2 + (z - a.z - t * dz) ** 2
      if (d2 < best) {
        best = d2
        slope = mix(widths[index], widths[(index + 1) % water.length], t)
      }
    }
    const d = Math.sqrt(best) * (wet ? -1 : 1)
    shore[2 * i] = d - Math.min(slope * 0.7, 7)
    shore[2 * i + 1] = slope < 1 ? 1 : 0
    const y = wet ? 6 : floor(x, z)
    positions[i * 3 + 1] = y * clamp(d / slope, -1, 1)
  }
  return { positions, indices, bank: shore, ground }
}
