import { BufferGeometry, Color, Float32BufferAttribute, Uint8BufferAttribute, Vector3 } from 'three'
import { LightCoordinates } from '../bridges/dusk'
import type { Section } from '../world/path'
import { band } from './surface'

/** In a local section d points right, h up and s along the axis. */
export function pos(f: Section, d = 0, h = 0, s = 0) {
  return new Vector3(f.x - f.dz * d + f.dx * s, f.y + h, f.z + f.dx * d + f.dz * s)
}

const tints = new Map<number, Color>()
const up = new Vector3(0, 1, 0)
const east = new Vector3(1, 0, 0)
export type Profile = [number, number][]

export class Batch {
  private xyz: number[] = []
  private rgb: number[] = []
  private uv: number[] = []
  private indices: number[] = []

  readonly light = new LightCoordinates(this.xyz)

  get empty() {
    return !this.xyz.length
  }

  private vertex(p: Vector3, paint: number, u: number, v: number) {
    let c = tints.get(paint)
    if (!c) {
      c = new Color(paint)
      tints.set(paint, c)
    }
    this.xyz.push(p.x, p.y, p.z)
    this.rgb.push(Math.round(255 * c.r), Math.round(255 * c.g), Math.round(255 * c.b))
    this.uv.push(u, v)
  }

  // U follows the extrusion. A narrow band of the tile carries two embossed rivet rows.
  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, color: number, rivets = false) {
    const i = this.xyz.length / 3,
      length = a.distanceTo(d),
      width = a.distanceTo(b)
    const u = rivets ? length / 1.44 : length / 4
    const v0 = rivets ? 0.006 : band(color) + 0.013
    const v1 = rivets ? 0.244 : v0 + Math.min(width / 4, 0.348)
    this.vertex(a, color, 0, v0)
    this.vertex(b, color, 0, v1)
    this.vertex(c, color, u, v1)
    this.vertex(d, color, u, v0)
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  private cap(ring: Vector3[], color: number) {
    const start = this.xyz.length / 3
    for (const p of ring) this.vertex(p, color, 0, band(color) + 0.17)
    for (let i = 1; i < ring.length - 1; i++) this.indices.push(start, start + i, start + i + 1)
  }

  /** Clockwise profile viewed in (right, up). Caps require a convex ring. */
  sweep(a: Vector3[], b: Vector3[], colors: number | number[], caps = true, rivets = false) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length
      const color = typeof colors === 'number' ? colors : colors[i]
      if (color >= 0) this.quad(a[i], a[j], b[j], b[i], color, rivets)
    }
    if (caps) {
      const color = typeof colors === 'number' ? colors : colors[0]
      this.cap(a.slice().reverse(), color)
      this.cap(b, color)
    }
  }

  profile(
    a: Section,
    b: Section,
    shape: Profile,
    paint: number | number[],
    caps = false,
    rivets = false,
  ) {
    this.sweep(
      shape.map(([d, h]) => pos(a, d, h)),
      shape.map(([d, h]) => pos(b, d, h)),
      paint,
      caps,
      rivets,
    )
  }

  box(
    a: Section,
    b: Section,
    d: number,
    y: number,
    width: number,
    height: number,
    color: number,
    caps = false,
    rivets = false,
  ) {
    const r = width / 2,
      h = height / 2
    this.profile(
      a,
      b,
      [
        [d - r, y + h],
        [d + r, y + h],
        [d + r, y - h],
        [d - r, y - h],
      ],
      color,
      caps,
      rivets,
    )
  }

  block(
    f: Section,
    d: number,
    y: number,
    length: number,
    width: number,
    height: number,
    color: number,
    rivets = false,
  ) {
    if (rivets && height > Math.max(width, length) * 1.25) {
      const base = (h: number) => [
        pos(f, d - width / 2, h, -length / 2),
        pos(f, d + width / 2, h, -length / 2),
        pos(f, d + width / 2, h, length / 2),
        pos(f, d - width / 2, h, length / 2),
      ]
      this.sweep(base(y - height / 2), base(y + height / 2), color, true, true)
      return
    }
    const shift = (s: number) => ({ ...f, x: f.x + f.dx * s, z: f.z + f.dz * s })
    this.box(shift(-length / 2), shift(length / 2), d, y, width, height, color, true, rivets)
  }

  bar(a: Vector3, b: Vector3, width: number, height: number, color: number, rivets = false) {
    const axis = b.clone().sub(a).normalize()
    const right = axis
      .clone()
      .cross(Math.abs(axis.y) > 0.999 ? east : up)
      .normalize()
    const top = right
      .clone()
      .cross(axis)
      .multiplyScalar(height / 2)
    right.multiplyScalar(width / 2)
    const ring = (p: Vector3) => [
      p.clone().sub(right).add(top),
      p.clone().add(right).add(top),
      p.clone().add(right).sub(top),
      p.clone().sub(right).sub(top),
    ]
    this.sweep(ring(a), ring(b), color, true, rivets)
  }

  tube(a: Vector3, b: Vector3, r: number, color: number, n = 8, endRadius = r, caps = true) {
    const axis = b.clone().sub(a).normalize()
    const right = axis
      .clone()
      .cross(Math.abs(axis.y) > 0.99 ? east : up)
      .normalize()
    const top = right.clone().cross(axis)
    const ring = Array.from({ length: n }, (_, i) => {
      const theta = ((i + 0.5) * Math.PI * 2) / n
      return top.clone().multiplyScalar(Math.cos(theta)).addScaledVector(right, Math.sin(theta))
    })
    this.sweep(
      ring.map((v) => a.clone().addScaledVector(v, r)),
      ring.map((v) => b.clone().addScaledVector(v, endRadius)),
      color,
      caps,
    )
  }

  build() {
    const geo = new BufferGeometry()
    geo.setIndex(this.indices)
    geo.setAttribute('position', new Float32BufferAttribute(this.xyz, 3))
    geo.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    geo.setAttribute('color', new Uint8BufferAttribute(this.rgb, 3, true))
    geo.computeVertexNormals()
    this.light.finish(geo)
    geo.computeBoundingSphere()
    return geo
  }
}
