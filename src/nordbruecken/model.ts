import type { Fixtures } from '../bridges/dusk'
import { Path, clamp, type Section } from '../world/path'
import { Batch } from './geometry'

export type Point = { x: number; y: number; z: number }
export type Bridge = { name: string; points: Point[]; pylons: Point[] }
export type Options = {
  route: Point[]
  bridges: Bridge[]
  spans: { name: string; from: number; to: number }[]
}
export type Ground = (x: number, z: number) => number
export type Kind = 'airport' | 'uerdingen' | 'swing'

export function project(axis: Path, p: Point) {
  const { distance: s, separation } = axis.project(p)
  const f = axis.at(s)
  return { s, separation, d: (p.z - f.z) * f.dx - (p.x - f.x) * f.dz, dy: p.y - f.y }
}

/** Merge stems on the same cross-section. Some datasets specify just the axis of each portal. */
function stations(bridge: Bridge, axis: Path, kind: Kind) {
  const ss = bridge.pylons.map((p) => project(axis, p).s).sort((a, b) => a - b)
  const mid = axis.length / 2
  if (kind === 'swing') return [ss.length ? ss.reduce((a, b) => a + b) / ss.length : mid]
  if (ss.length >= 2 && ss.at(-1)! - ss[0] > 20) {
    const split = (ss.at(-1)! + ss[0]) / 2
    const groups = [ss.filter((s) => s < split), ss.filter((s) => s >= split)]
    return groups.map((g) => g.reduce((a, b) => a + b) / g.length)
  }
  return (kind === 'airport' ? [441, 728.5] : [213, 463]).map(
    (s) => (axis.length * s) / (kind === 'airport' ? 1286.5 : 858),
  )
}

export class Crossing {
  readonly axis: Path
  readonly towers: number[]
  readonly side: number
  readonly direction: number
  readonly road: number
  readonly truss: number
  readonly width: number
  readonly ride?: Path
  readonly nearby: Point[]
  constructor(
    readonly kind: Kind,
    bridge: Bridge,
    route: Path,
    spans: Options['spans'],
    readonly ground: Ground,
  ) {
    const axis = (this.axis = new Path(bridge.points, false))
    this.towers = stations(bridge, axis, kind)
    const span = spans.find((s) => s.name === bridge.name)
    if (span) {
      const { from, to } = span
      const points = [route.position(from)]
      for (let i = 0; i < route.points.length; i++) {
        if (route.distances[i] > from && route.distances[i] < to) points.push(route.points[i])
      }
      points.push(route.position(to))
      this.ride = new Path(points, false)
    }
    const mid = axis.at(axis.length / 2)
    const rider = this.ride?.at(this.ride.project(mid).distance)
    const d = rider ? project(axis, rider).d : kind === 'airport' ? -17.6 : kind === 'swing' ? -4.3 : 8
    this.side = kind === 'swing' && Math.abs(d) < 2 ? 0 : Math.sign(d) || 1
    this.direction = rider && rider.dx * mid.dx + rider.dz * mid.dz < 0 ? -1 : 1
    const stems = bridge.pylons.map((p) => Math.abs(project(axis, p).d)).filter((d) => d > 3)
    const offset = stems.length ? stems.reduce((sum, d) => sum + d, 0) / stems.length : 6.9
    this.truss =
      kind === 'uerdingen'
        ? clamp(Math.abs(d) - 2.84, 4.35, offset)
        : kind === 'swing'
          ? Math.max(4.5, Math.abs(d) + 2.4)
          : 0
    this.road =
      kind === 'airport'
        ? clamp(Math.abs(d) - 2.08, 13.7, 15.65)
        : kind === 'uerdingen'
          ? this.truss - 0.87
          : 1.75
    this.width =
      kind === 'airport'
        ? this.road + 4.15
        : kind === 'uerdingen'
          ? this.truss + 4.95
          : this.truss + 1.65
    this.nearby = route.points.filter(
      (p) => (p.x - mid.x) ** 2 + (p.z - mid.z) ** 2 < (axis.length / 2 + 400) ** 2,
    )
  }

  /** Include the lower return route even when it passes obliquely under a side span. */
  clear(f: Section, halfLength: number, halfWidth: number) {
    return !this.nearby.some((p) => {
      if (p.y > f.y - 3) return false
      const x = p.x - f.x,
        z = p.z - f.z
      return (
        Math.abs(x * f.dx + z * f.dz) < halfLength + 3.4 &&
        Math.abs(z * f.dx - x * f.dz) < halfWidth + 3.4
      )
    })
  }
}

// Bucket by station and projected size. Each bucket becomes one indexed draw.
export const ranges = {
  structure: [330, 2600],
  street: [110, 185],
  detail: [38, 40],
} as const
export type Tier = keyof typeof ranges
export class Parts {
  constructor(readonly fixtures: Fixtures) {}
  readonly groups = new Map<string, { batch: Batch; range: number }>()
  at(s: number, tier: Tier = 'structure') {
    const [length, range] = ranges[tier]
    const key = tier + ' ' + Math.floor(s / length)
    let group = this.groups.get(key)
    if (!group) {
      group = { batch: new Batch(), range }
      this.groups.set(key, group)
    }
    return group.batch
  }
}
