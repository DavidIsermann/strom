import type { Vector4 } from 'three'

// Distances in metres. Only the small selector guard is multiplied by the
// largest per-specimen distance scale, to cover every shrub between uploads.
export const rhine = {
  step: 1,
  near: { count: 12, radius: 72, width: 30 },
  middle: { count: 80, radius: 180, width: 20 },
  fade: { start: 1160, end: 1450 },
}
export const port = {
  step: 0.65,
  near: { count: 3, radius: 26, width: 11 },
  middle: { count: 16, radius: 48, width: 10 },
  fade: { start: 480, end: 620 },
}
export const forest = {
  step: 0.65,
  near: { count: 18, radius: 32, width: 11 },
  middle: { count: 142, radius: 90, width: 18 },
}

type Candidate = {
  plant: { x: number; z: number }
  scale: number
  d: number
}

const ascending = (a: number, b: number) => a - b

/** Track the boundary of a fixed instance budget while the uploaded batch stays put. */
class Boundary {
  private ring: Candidate[] = []
  private values: number[] = []
  private skipped = 0

  constructor(
    private limit: number,
    private radius: number,
    private guard: number,
  ) {}

  // Only neighbours within two guards can exchange rank before the next rebuild.
  select(sorted: Candidate[]) {
    const cap = Math.min(this.radius, sorted[this.limit]?.d ?? Infinity)
    const inner = Math.min(this.radius, sorted[this.limit - 2]?.d ?? Infinity)
    const low = inner - 2 * this.guard
    const high = cap + 2 * this.guard
    let i = 0
    while (i < sorted.length && sorted[i].d < low) i++
    this.skipped = i
    this.ring.length = 0
    while (i < sorted.length && sorted[i].d <= high) this.ring.push(sorted[i++])
    this.values.length = this.ring.length
    return cap
  }

  at(x: number, z: number) {
    for (let i = 0; i < this.ring.length; i++) {
      const { plant, scale } = this.ring[i]
      this.values[i] = Math.sqrt((plant.x - x) ** 2 + (plant.z - z) ** 2) * scale
    }
    this.values.sort(ascending)
    // Average three adjacent ranks to soften changes where two trees trade places.
    // The last one is the first tree outside the budget, so this never exceeds it.
    let radius = 0
    for (let k = this.limit - 2; k <= this.limit; k++)
      radius += Math.min(this.radius, this.values[k - this.skipped] ?? Infinity)
    return Math.max(0, radius / 3 - 2 * this.guard)
  }
}

/** Updating these four uniforms between spatial queries costs no instance uploads. */
export function treeTransitions(
  ranges: Vector4,
  guard: number,
  close: { count: number; radius: number; width: number },
  medium: { count: number; radius: number; width: number },
) {
  const near = new Boundary(close.count, close.radius, guard)
  const middle = new Boundary(medium.count, medium.radius, guard)

  function update(x: number, z: number) {
    const b = near.at(x, z)
    const d = middle.at(x, z)
    const a = b === 0 ? -0.001 : b - Math.min(close.width, b * 0.53)
    // Avoid equal smoothstep edges even for coincident roots.
    ranges.set(a, b, Math.max(a, d - medium.width), d)
  }

  function select(sorted: Candidate[], x: number, z: number) {
    const nearEnd = near.select(sorted)
    const middleEnd = middle.select(sorted)
    update(x, z)
    // A tree and the moving boundary can each approach by one guard.
    return {
      nearEnd: Math.min(nearEnd, ranges.y + 2 * guard),
      middleEnd: Math.min(middleEnd, ranges.w + 2 * guard),
      // The same mesh folds all the way to the middle shape before the handoff.
      middleStart: ranges.y - 2 * guard,
      farStart: ranges.z - 2 * guard,
    }
  }

  return { update, select, outer: medium.radius + guard }
}
