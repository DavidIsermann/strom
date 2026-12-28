import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three'
import { offset } from '../world/path'
import type { Pedestrian } from '../promenade-people'
import type { Circuit } from '../world/course'
import type { Tile } from './print'

export type Ground = (x: number, z: number) => number
export type Point = [number, number, number]
export const tau = 2 * Math.PI
export const white = 0xffffff

/** One indexed mesh per block. Prefixes retain silhouettes, then fittings, then fine work. */
export class Block {
  readonly people: Pedestrian[] = []
  private positions: number[] = []
  private colors: number[] = []
  private uv: number[] = []
  private layers: number[][] = [[], [], []]
  private ink = new Color()
  level: 0 | 1 | 2 = 0

  constructor(
    readonly route: Circuit,
    readonly ground: Ground,
  ) {}

  at(s: number, right: number, angle = 0) {
    const section = this.route.at(s)
    const { x, z } = offset(section, right)
    return new Frame(this, [x, this.ground(x, z), z], Math.atan2(section.dz, section.dx) + angle)
  }

  private vertex(p: Point, u: number, v: number, tint: number) {
    this.positions.push(...p)
    this.colors.push(this.ink.r * tint, this.ink.g * tint, this.ink.b * tint)
    this.uv.push(u / 1024, 1 - v / 1024)
  }

  /** Bottom left, bottom right, top right, top left as seen from local +Z. */
  quad(a: Point, b: Point, c: Point, d: Point, color: number, tile?: Tile, base = 1) {
    const [x, y, w, h] = tile ?? [32, 32, 0, 0]
    const i = this.positions.length / 3
    this.ink.setHex(color)
    this.vertex(a, x, y + h, base)
    this.vertex(b, x + w, y + h, base)
    this.vertex(c, x + w, y, 1)
    this.vertex(d, x, y, 1)
    this.layers[this.level].push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  // Double-sided shading flips the back face, but the normal bias of the
  // shadow map still needs an upward normal on BOTH sides of the street.
  paving(a: Point, b: Point, c: Point, d: Point, color: number, tile?: Tile) {
    if ((b[0] - a[0]) * (d[2] - a[2]) > (b[2] - a[2]) * (d[0] - a[0])) this.quad(b, a, d, c, color, tile)
    else this.quad(a, b, c, d, color, tile)
  }

  tri(a: Point, b: Point, c: Point, color: number) {
    const i = this.positions.length / 3
    this.ink.setHex(color)
    for (const p of [a, b, c]) this.vertex(p, 32, 32, 1)
    this.layers[this.level].push(i, i + 1, i + 2)
  }

  rod(a: Point, b: Point, r: number, color: number, sides = 4) {
    const axis = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    const u = new Vector3(0, 1, 0)
    if (Math.abs(axis.y) > 0.95) u.set(1, 0, 0)
    u.cross(axis).normalize().multiplyScalar(r)
    const v = new Vector3().crossVectors(axis, u)
    const ring = (p: Point, i: number): Point => {
      const t = ((i + 0.5) * tau) / sides
      const x = Math.cos(t),
        y = Math.sin(t)
      return [p[0] + u.x * x + v.x * y, p[1] + u.y * x + v.y * y, p[2] + u.z * x + v.z * y]
    }
    let p = ring(a, 0),
      q = ring(b, 0)
    for (let i = 1; i <= sides; i++) {
      const next = ring(a, i),
        top = ring(b, i)
      this.quad(p, next, top, q, color)
      p = next
      q = top
    }
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    geometry.setIndex(this.layers.flat())
    geometry.computeVertexNormals()
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    let count = 0
    const counts = this.layers.map((layer) => (count += layer.length))
    return { geometry, counts }
  }
}

/** X along travel, Y up, Z to the right. Rigid local axes keep tabletops and wheels level. */
export class Frame {
  private dx: number
  private dz: number
  constructor(
    readonly block: Block,
    readonly origin: Point,
    readonly angle: number,
  ) {
    this.dx = Math.cos(angle)
    this.dz = Math.sin(angle)
  }

  p(x: number, y: number, z: number): Point {
    const [a, b, c] = this.origin
    return [a + this.dx * x - this.dz * z, b + y, c + this.dz * x + this.dx * z]
  }

  shift(x: number, y: number, z: number, turn = 0) {
    return new Frame(this.block, this.p(x, y, z), this.angle + turn)
  }

  floor(x: number, z: number) {
    const [a, b, c] = this.p(x, 0, z)
    return this.block.ground(a, c) - b
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    const ring = (v: number) => [
      this.p(x - w / 2, v, z - d / 2),
      this.p(x + w / 2, v, z - d / 2),
      this.p(x + w / 2, v, z + d / 2),
      this.p(x - w / 2, v, z + d / 2),
    ]
    const a = ring(y - h / 2),
      b = ring(y + h / 2)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.block.quad(a[j], a[i], b[i], b[j], color)
    }
    this.block.quad(a[0], a[1], a[2], a[3], color)
    this.block.quad(b[3], b[2], b[1], b[0], color)
  }

  panel(x: number, y: number, z: number, w: number, h: number, color: number, tile?: Tile, base = 1) {
    this.block.quad(
      this.p(x - w / 2, y - h / 2, z),
      this.p(x + w / 2, y - h / 2, z),
      this.p(x + w / 2, y + h / 2, z),
      this.p(x - w / 2, y + h / 2, z),
      color,
      tile,
      base,
    )
  }

  rod(a: Point, b: Point, r: number, color: number, sides = 4) {
    this.block.rod(this.p(...a), this.p(...b), r, color, sides)
  }

  drum(x: number, y: number, z: number, r: number, h: number, color: number, sides = 10, top = r) {
    const point = (i: number, v: number, radius: number) =>
      this.p(x + radius * Math.cos((i * tau) / sides), v, z + radius * Math.sin((i * tau) / sides))
    for (let i = 0; i < sides; i++) {
      const c = point(i, y + h, top),
        d = point(i + 1, y + h, top)
      this.block.quad(point(i + 1, y, r), point(i, y, r), c, d, color)
      this.block.tri(this.p(x, y + h, z), d, c, color)
    }
  }

  /** Rigid foundation with a skirt below the lowest corner, including on the fallback. */
  plinth(w: number, d: number, color: number, step = 0.075) {
    let high = 0,
      low = 0
    for (let i = 0; i <= Math.ceil(w); i++)
      for (let j = 0; j <= Math.ceil(d); j++) {
        const v = this.floor(w * (i / Math.ceil(w) - 0.5), d * (j / Math.ceil(d) - 0.5))
        high = Math.max(high, v)
        low = Math.min(low, v)
      }
    const top = high + step,
      bottom = low - 0.18
    this.box(0, (top + bottom) / 2, 0, w, top - bottom, d, color)
    return this.shift(0, top, 0)
  }
}
