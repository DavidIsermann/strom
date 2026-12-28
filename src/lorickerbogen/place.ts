import { Vector3 } from 'three'
import { Batch, Frame, type Ground } from '../kaiserufer/batch'
import type { Circuit } from '../world/course'
import { offset, type XYZ } from '../world/path'
import { tile } from './atlas'

export const steel = 0x5d6968,
  zinc = 0xa7b0aa,
  pine = 0x485d4d

/** Along u follows travel, front d points right. Rebase each fixture on the DGM,
 * including individual legs when the top has to stay level. */
export class Place extends Batch {
  constructor(
    readonly course: Circuit,
    readonly ground: Ground,
    readonly pendants: XYZ[],
  ) {
    super()
  }

  private corners = 0
  private rounded: [number, Vector3][] = []

  override quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, hex: number, kind = 0, seed = 0) {
    super.quad(a, b, c, d, hex, kind, seed)
    this.corners += 4
  }

  /** A foliage card lit as part of its crown rather than by its own plane. */
  leaf(at: Vector3, u: Vector3, v: Vector3, normal: Vector3, hex: number, kind: number) {
    const p = (s: number, t: number) => at.clone().addScaledVector(u, s).addScaledVector(v, t)
    this.rounded.push([this.corners, normal])
    this.quad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), hex, kind)
  }

  override build() {
    const built = super.build()
    const normals = built.geometry.getAttribute('normal')
    for (const [at, { x, y, z }] of this.rounded)
      for (let i = at; i < at + 4; i++) normals.setXYZ(i, x, y, z)
    return built
  }

  frame(station: number, right: number, turn = 0) {
    const p = this.course.at(station)
    const { x, z } = offset(p, right)
    return new Frame({ x, z, y: this.ground(x, z) }, p.dx, p.dz).move(0, 0, 0, turn)
  }

  floor(f: Frame, u: number, d: number) {
    const { x, z } = f.at(u, 0, d)
    return this.ground(x, z) - f.origin.y
  }

  box(f: Frame, u: number, y: number, d: number, w: number, h: number, depth: number, colour: number) {
    const l = u - w / 2,
      r = u + w / 2,
      b = d - depth / 2,
      a = d + depth / 2
    this.ledge(f, l, r, y, h, b, a, colour, true)
    this.face(f, r, l, y, y + h, b, colour)
  }

  post(f: Frame, u: number, d: number, top: number, r: number, colour: number) {
    const base = this.floor(f, u, d) - 0.16
    this.box(f, u, base, d, r * 2, top - base, r * 2, colour)
  }

  board(f: Frame, w: number, y: number, h: number, art: number) {
    this.box(f, 0, y, 0, w, h, 0.064, steel)
    this.face(f, -w / 2, w / 2, y, y + h, 0.035, 0xffffff, art)
  }

  private lastPost?: XYZ

  // Follow the slope continuously between the two surveyed uprights.
  fence(first: Frame, last: Frame, height: number, colour = pine) {
    const a = first.origin,
      b = last.origin
    const n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 2.65)
    const at = (i: number) => {
      const t = i / n,
        x = a.x + (b.x - a.x) * t,
        z = a.z + (b.z - a.z) * t
      return new Frame({ x, z, y: this.ground(x, z) }, first.dx, first.dz)
    }
    let prev = first
    this.level = 0
    if (this.lastPost?.x !== a.x || this.lastPost.z !== a.z)
      this.post(first, 0, 0, height + 0.06, 0.04, colour)
    this.lastPost = b
    for (let i = 1; i <= n; i++) {
      const f = at(i)
      this.post(f, 0, 0, height + 0.06, 0.04, colour)
      this.beam(prev.at(0, height, 0), f.at(0, height, 0), 0.032, colour)
      this.level = 1
      this.quad(
        prev.at(0, 0.08, 0),
        f.at(0, 0.08, 0),
        f.at(0, height, 0),
        prev.at(0, height, 0),
        colour,
        tile.wire,
      )
      this.level = 2
      this.beam(prev.at(0, 0.08, 0), f.at(0, 0.08, 0), 0.018, colour)
      this.level = 0
      prev = f
    }
  }
}
