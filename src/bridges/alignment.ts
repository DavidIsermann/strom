import { Vector3 } from 'three'

export type Point = { x: number; y: number; z: number }
export type Bridge = { name: string; points: Point[]; pylons: Point[] }
export type Options = { route: Point[]; bridges: Bridge[] }

export const sections = {
  knee: { width: 14.45, roadway: 9.5, depth: 3.4, lanes: 3, median: 0.4, side: -1 },
  central: { width: 17.5, roadway: 14.25, depth: 3.2, lanes: 2, median: 5, side: 0 },
  north: { width: 13.55, roadway: 7.45, depth: 3.3, lanes: 2, median: 0.45, side: 1 },
}
export type Kind = keyof typeof sections

/** A section normal to the plan axis. Station s increases eastward, d to the right. */
export class Frame {
  readonly center: Vector3
  readonly dx: number
  readonly dz: number

  constructor(point: Point, before: Point, after: Point) {
    this.center = new Vector3(point.x, point.y, point.z)
    const length = Math.hypot(after.x - before.x, after.z - before.z) || 1
    this.dx = (after.x - before.x) / length
    this.dz = (after.z - before.z) / length
  }

  at(d: number, h: number, along = 0) {
    return new Vector3(
      this.center.x - d * this.dz + along * this.dx,
      this.center.y + h,
      this.center.z + d * this.dx + along * this.dz,
    )
  }
}

type Match = { s: number; d: number; i: number; frame: Frame }

export class Alignment {
  readonly kind: Kind
  readonly profile: (typeof sections)[Kind]
  readonly length: number
  readonly stations: number[] = [0]
  readonly towers: { s: number; d: number }[]
  readonly ride: Match[] = []
  readonly below: number[] = []
  private readonly axis: Frame[]

  constructor(bridge: Bridge, route: Point[]) {
    const { points, pylons } = bridge
    this.kind = pylons.length === 4 ? 'north' : pylons.length === 1 ? 'central' : 'knee'
    this.profile = sections[this.kind]
    this.axis = points.map((p, i) => {
      const prev = points[i - 1] ?? p
      if (i) this.stations.push(this.stations[i - 1] + Math.hypot(p.x - prev.x, p.z - prev.z))
      return new Frame(p, prev, points[i + 1] ?? p)
    })
    this.length = this.stations[this.stations.length - 1]
    this.towers = pylons.map((p) => this.project(p)).sort((a, b) => a.s - b.s)
    const { side, width, roadway } = this.profile
    route.forEach((p, i) => {
      const { s, d, dy, distance } = this.project(p)
      if (distance > width + 5) return
      if (dy < -4) this.below.push(s)
      if (side * d < roadway || Math.abs(dy) > 2) return
      const a = route[(i + route.length - 1) % route.length]
      const b = route[(i + 1) % route.length]
      const frame = new Frame(p, a, b)
      const axis = this.at(s)
      // The approach on the long loop joins just before the western abutment.
      const along = (p.x - axis.center.x) * axis.dx + (p.z - axis.center.z) * axis.dz
      if (Math.abs(along) > 3) return
      if (side * (axis.dx * frame.dx + axis.dz * frame.dz) > 0.65) {
        this.ride.push({ s, d, i, frame })
      }
    })
    this.ride.sort((a, b) => a.s - b.s)
  }

  private project(p: Point) {
    let best = Infinity,
      s = 0,
      d = 0,
      dy = 0
    for (let i = 1; i < this.axis.length; i++) {
      const a = this.axis[i - 1].center,
        b = this.axis[i].center
      const l = this.stations[i] - this.stations[i - 1]
      if (!l) continue
      const dx = (b.x - a.x) / l,
        dz = (b.z - a.z) / l
      const x = p.x - a.x,
        z = p.z - a.z
      const t = Math.max(0, Math.min(l, x * dx + z * dz))
      const sq = (x - t * dx) ** 2 + (z - t * dz) ** 2
      if (sq < best) {
        best = sq
        s = this.stations[i - 1] + t
        d = z * dx - x * dz
        dy = p.y - a.y - ((b.y - a.y) * t) / l
      }
    }
    return { s, d, dy, distance: Math.sqrt(best) }
  }

  at(s: number) {
    let lo = 0,
      hi = this.axis.length - 1
    while (hi > lo + 1) {
      const mid = (lo + hi) >> 1
      if (this.stations[mid] > s) hi = mid
      else lo = mid
    }
    const a = this.axis[lo],
      b = this.axis[hi]
    const t = (s - this.stations[lo]) / (this.stations[hi] - this.stations[lo] || 1)
    const x = a.dx + t * (b.dx - a.dx),
      z = a.dz + t * (b.dz - a.dz)
    return new Frame(a.center.clone().lerp(b.center, t), { x: 0, y: 0, z: 0 }, { x, y: 0, z })
  }

  onRide(s: number) {
    return this.ride.length >= 2 && s >= this.ride[0].s && s <= this.ride[this.ride.length - 1].s
  }

  /** Move supports away from lower paths, including diagonal approaches. */
  clearStation(s: number, radius: number) {
    const clearance = radius + 3.2
    for (const crossing of this.below) {
      if (Math.abs(s - crossing) < clearance) {
        const near = this.below.filter((v) => Math.abs(v - crossing) < 20)
        const left = Math.min(...near) - clearance,
          right = Math.max(...near) + clearance
        return s - left < right - s ? left : right
      }
    }
    return s
  }
}

/** 1 means that both rails and the supporting slab of route[i] → route[i+1] are provided here. */
export function bridgeRailMask({ route, bridges }: Options) {
  const mask = new Uint8Array(route.length)
  for (const bridge of bridges) {
    if (bridge.points.length < 2) continue
    const { ride } = new Alignment(bridge, route)
    const indices = new Set(ride.map((m) => m.i))
    for (const i of indices) if (indices.has((i + 1) % route.length)) mask[i] = 1
  }
  return mask
}
