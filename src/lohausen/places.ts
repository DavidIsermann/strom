import type { Circuit } from '../world/course'
import { offset } from '../world/path'
import type { Ground } from '../deichweg/profile'
import { Builder } from '../kaiserswerth/fabric'
import { Tracks } from '../landwege/tracks'

// All offsets refer to the southbound wheel line. On the common road
// the second wheel line lies 2.8 m to the left of it.
export class Places {
  readonly fittings = new Map<number, Builder>()
  readonly surfaces = new Map<number, Tracks>()
  constructor(
    readonly course: Circuit,
    readonly ground: Ground,
  ) {}

  at(s: number, right: number) {
    const p = this.course.at(s)
    const { x, z } = offset(p, right)
    return { x, z, y: this.ground(x, z), angle: Math.atan2(p.dz, p.dx) }
  }
  builder(s: number) {
    const bin = Math.floor(s / 175) * 175
    let m = this.fittings.get(bin)
    if (!m) this.fittings.set(bin, (m = new Builder()))
    return m
  }
  tracks(s: number) {
    const bin = Math.floor(s / 175) * 175
    let t = this.surfaces.get(bin)
    if (!t) this.surfaces.set(bin, (t = new Tracks()))
    return t
  }
  place(s: number, right: number, yaw: number, draw: (m: Builder) => void) {
    const { x, y, z, angle } = this.at(s, right)
    const m = this.builder(s)
    m.at(x, y, z, angle + yaw, () => draw(m))
  }
}
