import { assembly } from '../world/assembly'
import type { Circuit } from '../world/course'
import { clamp } from '../world/path'
import data from './stands.csv?raw'

export type Section = { from: number; to: number; kind: 'krone' | 'chaussee' | 'urban' }
export type Exclusion = { x: number; z: number; radius: number }
export type Ground = (x: number, z: number) => number
export type Species = 'K' | 'L' | 'B' | 'S'
export type Site = {
  x: number
  z: number
  species: Species
  height: number
  diameter: number
  avenue?: boolean
}
export type Tree = Site & { y: number; stripe?: { x: number; z: number } }

const widths = { krone: [3.15, 1.65], chaussee: [5.8, 1.7], urban: [3, 1.5] }
type Road = Pick<Circuit, 'points' | 'distances' | 'length'> & {
  geography: { spans: readonly { from: number; to: number }[] }
}
type Strip = {
  x: number
  z: number
  dx: number
  dz: number
  left: number
  right: number
  painted?: boolean
}
const cell = (x: number) => Math.floor(x / 32)
// Low, wide sprays on tall shrubs reach further than their height in
// the middle LOD. The largest encoded shrub has height "z" (3.5 m).
const shrubMargin = (height: number) => 0.6 + 1.25 * height

// Work on the actual polyline, including the closing segment, and keep both
// widths throughout a blend. A right-hand offset has positive cross product.
export function clearance(course: Road, sections: readonly Section[], exclusions: readonly Exclusion[]) {
  const cells = new Map<number, Strip[]>()
  function protect(strip: Strip) {
    const { x, z, dx, dz, left, right } = strip
    const radius = Math.max(left, right) + shrubMargin(3.5)
    for (let i = cell(x + Math.min(dx, 0) - radius); i <= cell(x + Math.max(dx, 0) + radius); i++) {
      for (let j = cell(z + Math.min(dz, 0) - radius); j <= cell(z + Math.max(dz, 0) + radius); j++) {
        const key = i * 65536 + j
        const local = cells.get(key)
        if (local) local.push(strip)
        else cells.set(key, [strip])
      }
    }
  }
  const { points, distances, length, geography } = course
  points.forEach(({ x, z }, i) => {
    const b = points[(i + 1) % points.length]
    const start = distances[i],
      end = distances[i + 1]
    const span = geography.spans.some((s) => start < s.to + 4 && end > s.from - 4)
    let left = span ? 10 : 3
    let right = span ? 10 : 1.5
    for (const { from, to, kind } of sections) {
      if (
        (from <= end + 25 && to >= start - 25) ||
        to >= length + start - 25 ||
        from <= end + 25 - length
      ) {
        left = Math.max(left, widths[kind][0])
        right = Math.max(right, widths[kind][1])
      }
    }
    const painted = sections.some(({ from, to, kind }) => {
      if (kind !== 'chaussee') return false
      const t = ((start + end) * 0.5 - from) / (to - from)
      return (
        (t > 0.025 && t < 0.16) ||
        (t > 0.31 && t < 0.43) ||
        (t > 0.54 && t < 0.7) ||
        (t > 0.74 && t < 0.81)
      )
    })
    protect({ x, z, dx: b.x - x, dz: b.z - z, left, right, painted })
  })
  for (const { x, z, radius } of exclusions) {
    protect({ x, z, dx: 0, dz: 0, left: radius + 1.2, right: radius + 1.2 })
  }

  return ({ x, z, species, height, avenue, diameter }: Site) => {
    const strips = cells.get(cell(x) * 65536 + cell(z))
    if (!strips) return true
    // Allow room for the lower canopy of saplings, root flares, and the side camera.
    const extra = species === 'S' ? shrubMargin(height) : height < 11 ? 2.75 : 1.5
    let nearest = Infinity
    let stripe: Tree['stripe']
    for (const s of strips) {
      const px = x - s.x,
        pz = z - s.z
      const t = clamp((px * s.dx + pz * s.dz) / (s.dx ** 2 + s.dz ** 2 || 1), 0, 1)
      const width = s.dx * pz - s.dz * px > 0 ? s.right : s.left
      const dx = t * s.dx - px,
        dz = t * s.dz - pz
      const d2 = dx * dx + dz * dz
      if (d2 <= (width + extra) ** 2) return false
      // Only registered avenue trees. The paint is a patch facing traffic,
      // not a complete ring. Test against the closest segment, even at bends.
      if (avenue && diameter >= 0.4 && height >= 13 && d2 < nearest && (s.dx || s.dz)) {
        nearest = d2
        const d = Math.sqrt(d2)
        stripe = s.painted && d <= width + 3.45 ? { x: dx / d, z: dz / d } : undefined
      }
    }
    return stripe ?? true
  }
}

// A record describes one 64 m square. Each seven-character entry contains
// two quarter-metre offsets (hex), species, height and diameter (base 36).
export function* sites(): Generator<Site> {
  for (const line of data.trim().split(/\r?\n/)) {
    const [ox, oz, group] = line.split(',')
    for (const code of group.split(' ')) {
      const avenue = code[4] === 'A'
      const species = avenue ? 'L' : (code[4] as Species)
      yield {
        x: Number(ox) + parseInt(code.slice(0, 2), 16) / 4,
        z: Number(oz) + parseInt(code.slice(2, 4), 16) / 4,
        species,
        avenue,
        height: parseInt(code[5], 36) / (species === 'S' ? 10 : 1),
        diameter: parseInt(code[6], 36) * 0.02,
      }
    }
  }
}

export async function plan(
  course: Road,
  sections: readonly Section[],
  ground: Ground,
  exclusions: readonly Exclusion[],
  signal?: AbortSignal,
) {
  const checkpoint = assembly(signal)
  signal?.throwIfAborted()
  const clear = clearance(course, sections, exclusions)
  const trees: Tree[] = []
  let i = 0
  for (const site of sites()) {
    if (++i % 4096 === 0) await checkpoint()
    const result = clear(site)
    if (!result) continue
    const y = ground(site.x, site.z)
    if (Number.isFinite(y) && y > 0.24)
      trees.push({ ...site, y, stripe: result === true ? undefined : result })
  }
  await checkpoint()
  return trees
}
