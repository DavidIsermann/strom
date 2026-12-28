import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  Uint8BufferAttribute,
  Uint16BufferAttribute,
  type Material,
} from 'three'
import { offset, type XYZ } from '../world/path'
import type { Circuit } from '../world/course'
import { Skin } from './surfaces'

export type Ground = (x: number, z: number) => number
export type Point = [x: number, y: number, z: number]
export type Plan = [x: number, z: number]
export const white = 0xffffff

// One indexed mesh per stretch of road. Prefixes are shared by all LODs.
export class Batch {
  private xyz: number[] = []
  private uv: number[] = []
  private tint: number[] = []
  private tiers: number[][] = [[], [], []]
  private rgb = new Color()
  private lastPaint = -1
  level: 0 | 1 | 2 = 0

  vertex([x, y, z]: Point, paint: number, skin: Skin, u: number, v: number, shade = 1) {
    if (this.lastPaint !== paint) {
      this.lastPaint = paint
      this.rgb.setHex(paint)
    }
    const { r, g, b } = this.rgb
    this.tint.push(Math.round(255 * shade * r), Math.round(255 * shade * g), Math.round(255 * shade * b))
    this.uv.push(
      Math.round((((skin % 4) + 0.025 + 0.95 * u) * 65535) / 4),
      Math.round(((3 - (skin >> 2) + 0.025 + 0.95 * v) * 65535) / 4),
    )
    return this.xyz.push(x, y, z) / 3 - 1
  }

  triangle(a: number, b: number, c: number) {
    this.tiers[this.level].push(a, b, c)
  }

  link(a: number, b: number, c: number, d: number) {
    this.tiers[this.level].push(a, b, c, a, c, d)
  }

  face(a: Point, b: Point, c: Point, d: Point, paint: number, skin = Skin.Solid, shade = 1) {
    const n = this.vertex(a, paint, skin, 0, 0, shade)
    this.vertex(b, paint, skin, 1, 0, shade)
    this.vertex(c, paint, skin, 1, 1)
    this.vertex(d, paint, skin, 0, 1)
    this.link(n, n + 1, n + 2, n + 3)
  }

  finish(material: Material, label: string) {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.xyz, 3))
    geometry.setAttribute('uv', new Uint16BufferAttribute(this.uv, 2, true))
    geometry.setAttribute('color', new Uint8BufferAttribute(this.tint, 3, true))
    geometry.setIndex(this.tiers.flat())
    geometry.computeVertexNormals()
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    const mesh = new Mesh(geometry, material)
    mesh.matrixAutoUpdate = false
    mesh.name = label
    mesh.receiveShadow = true
    const { min, max } = geometry.boundingBox!
    const far = this.tiers[0].length,
      middle = far + this.tiers[1].length,
      near = middle + this.tiers[2].length
    function update(x: number, z: number) {
      const d2 = Math.max(0, min.x - x, x - max.x) ** 2 + Math.max(0, min.z - z, z - max.z) ** 2
      const count = d2 < 86 ** 2 ? near : d2 < 183 ** 2 ? middle : d2 < 342 ** 2 ? far : 0
      mesh.visible = count > 0
      mesh.castShadow = d2 < 98 ** 2
      geometry.setDrawRange(0, count)
    }
    return { mesh, update }
  }
}

export class Harbour {
  readonly lamps: XYZ[] = []
  readonly cells = new Map<number, Batch>()
  constructor(
    readonly course: Circuit,
    readonly ground: Ground,
  ) {}
  batch(s: number) {
    const key = Math.floor(s / 144) * 144
    let b = this.cells.get(key)
    if (!b) this.cells.set(key, (b = new Batch()))
    b.level = 0
    return b
  }
  at(s: number, r: number, turn = 0) {
    const p = this.course.at(s)
    const { x, z } = offset(p, r)
    return new Frame(this.batch(s), this.ground, x, z, Math.atan2(p.dz, p.dx) + turn)
  }
}

// Local +X along the building or the vehicle, +Z to its right.
export class Frame {
  private c: number
  private s: number
  y: number
  constructor(
    readonly b: Batch,
    readonly ground: Ground,
    private x: number,
    private z: number,
    angle: number,
  ) {
    this.c = Math.cos(angle)
    this.s = Math.sin(angle)
    this.y = ground(x, z)
  }
  point(x: number, y: number, z: number): Point {
    return [this.x + this.c * x - this.s * z, this.y + y, this.z + this.s * x + this.c * z]
  }
  floor(x: number, z: number) {
    const [u, , v] = this.point(x, 0, z)
    return this.ground(u, v) - this.y
  }
  face(a: Point, b: Point, c: Point, d: Point, paint: number, skin = Skin.Solid, shade = 1) {
    const p = (v: Point) => this.point(...v)
    this.b.face(p(a), p(b), p(c), p(d), paint, skin, shade)
  }
  wall(
    x: number,
    z: number,
    u: number,
    v: number,
    lo: number,
    hi: number,
    paint: number,
    skin = Skin.Solid,
    shade = 0.72,
  ) {
    this.face([x, lo, z], [u, lo, v], [u, hi, v], [x, hi, z], paint, skin, shade)
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    paint: number,
    side = Skin.Solid,
    end = side,
  ) {
    const a = x - w / 2,
      b = x + w / 2,
      p = z - l / 2,
      q = z + l / 2,
      lo = y - h / 2,
      hi = y + h / 2
    this.wall(a, q, b, q, lo, hi, paint, side)
    this.wall(b, p, a, p, lo, hi, paint, side)
    this.wall(b, q, b, p, lo, hi, paint, end)
    this.wall(a, p, a, q, lo, hi, paint, end)
    this.face([a, hi, q], [b, hi, q], [b, hi, p], [a, hi, p], paint)
    this.face([a, lo, p], [b, lo, p], [b, lo, q], [a, lo, q], paint)
  }
  post(x: number, z: number, lo: number, hi: number, r: number, paint: number, top = r) {
    let a = x + r,
      b = z,
      c = x + top,
      d = z
    for (let i = 1; i <= 8; i++) {
      const k = (i * Math.PI) / 4,
        u = x + r * Math.cos(k),
        v = z + r * Math.sin(k),
        p = x + top * Math.cos(k),
        q = z + top * Math.sin(k)
      this.face([u, lo, v], [a, lo, b], [c, hi, d], [p, hi, q], paint, Skin.Solid, 0.61)
      a = u
      b = v
      c = p
      d = q
    }
  }
}
