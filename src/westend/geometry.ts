import * as T from 'three'
import { stone } from './material'

type Point = [number, number, number]
export type Ground = (x: number, z: number) => number
export type Plot = [
  station: number,
  kind: number,
  side: number,
  x: number,
  z: number,
  endX: number,
  endZ: number,
  beds: number[][],
  gates: number[][],
]

/** u follows the frontage, v runs from the street towards the house.
 * Heights stay in the shared Berlin frame, even on the opposite bank. */
export class Front {
  readonly length: number
  readonly dx: number
  readonly dz: number
  constructor(
    readonly row: Plot,
    readonly ground: Ground,
  ) {
    const [, , , x, z, endX, endZ] = row
    this.length = Math.hypot(endX - x, endZ - z) / 100
    this.dx = (endX - x) / (100 * this.length)
    this.dz = (endZ - z) / (100 * this.length)
  }
  point(u: number, h: number, v: number): Point {
    const side = this.row[2]
    return [
      this.row[3] * 0.01 + this.dx * u - this.dz * v * side,
      h,
      this.row[4] * 0.01 + this.dz * u + this.dx * v * side,
    ]
  }
  floor(u: number, v = 0) {
    const [x, , z] = this.point(u, 0, v)
    return this.ground(x, z)
  }
}

type Span = { x: number; z: number; first: number; last: number; radius: number }
const tint = new T.Color()

// Write typed arrays directly. Growing in blocks avoids retaining millions
// of JS numbers and a second float copy of the face normals during loading.
function grow<A extends Float32Array | Uint8Array | Int8Array>(target: A, source: A) {
  target.set(source)
  return target
}

/** Two contiguous index windows, one for the silhouettes, one for small
 * fittings. Sorting along the two streets also handles a backwards camera. */
export class Batch {
  private count = 0
  private positions = new Float32Array(0)
  private colors = new Uint8Array(0)
  private uv = new Float32Array(0)
  private finishes = new Uint8Array(0)
  private normals = new Int8Array(0)
  private spans: Span[] = []
  private front!: Front

  start(front: Front, centre: number) {
    this.front = front
    const [x, , z] = front.point(centre, 0, 0)
    this.spans.push({ x, z, first: this.count * 1.5, last: 0, radius: 0 })
  }
  end() {
    const span = this.spans[this.spans.length - 1]
    span.last = this.count * 1.5
    for (let i = span.first * 2; i < this.count * 3; i += 3)
      span.radius = Math.max(
        span.radius,
        Math.hypot(this.positions[i] - span.x, this.positions[i + 2] - span.z),
      )
  }

  quad(
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    color: number,
    finish = stone,
    width = 1,
    height = 1,
    shade = 1,
    light = 1,
  ) {
    const start = this.count
    if (start === this.finishes.length) {
      const size = start + 65536
      this.positions = grow(new Float32Array(size * 3), this.positions)
      this.colors = grow(new Uint8Array(size * 3), this.colors)
      this.normals = grow(new Int8Array(size * 3), this.normals)
      this.uv = grow(new Float32Array(size * 2), this.uv)
      this.finishes = grow(new Uint8Array(size), this.finishes)
    }
    // Cross the diagonals for a single area-weighted quad normal.
    const ux = c[0] - a[0],
      uy = c[1] - a[1],
      uz = c[2] - a[2]
    const vx = d[0] - b[0],
      vy = d[1] - b[1],
      vz = d[2] - b[2]
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx
    const scale = 127 / (Math.sqrt(x * x + y * y + z * z) || 1)
    const { r, g, b: blue } = tint.setHex(color)
    for (let i = 0; i < 4; i++) {
      const point = i === 0 ? a : i === 1 ? b : i === 2 ? c : d
      const k = start + i
      const f = 255 * (i < 2 ? shade : light)
      this.finishes[k] = finish
      this.uv[2 * k] = i === 1 || i === 2 ? width : 0
      this.uv[2 * k + 1] = i < 2 ? 0 : height
      const o = 3 * k
      this.positions[o] = point[0]
      this.positions[o + 1] = point[1]
      this.positions[o + 2] = point[2]
      this.colors[o] = Math.round(r * f)
      this.colors[o + 1] = Math.round(g * f)
      this.colors[o + 2] = Math.round(blue * f)
      this.normals[o] = Math.round(x * scale)
      this.normals[o + 1] = Math.round(y * scale)
      this.normals[o + 2] = Math.round(z * scale)
    }
    this.count += 4
  }

  // Closed cheeks, a shaded foot and an optional soffit. Brick bonds use
  // metre-scaled coordinates even where a short panel meets a gatepost.
  box(
    l: number,
    r: number,
    near: number,
    far: number,
    bottom: number,
    top: number,
    color: number,
    finish = stone,
    soffit = false,
  ) {
    const f = this.front
    const a = f.point(l, bottom, near),
      b = f.point(r, bottom, near),
      c = f.point(r, bottom, far),
      d = f.point(l, bottom, far)
    const e = f.point(l, top, near),
      g = f.point(r, top, near),
      h = f.point(r, top, far),
      i = f.point(l, top, far)
    const w = (r - l) / 1.44,
      v = (far - near) / 1.44,
      t = (top - bottom) / 1.28
    const shadow = soffit ? 0.8 : 0.46
    this.quad(a, b, g, e, color, finish, w, t, shadow)
    this.quad(b, c, h, g, color, finish, v, t, shadow)
    this.quad(c, d, i, h, color, finish, w, t, shadow)
    this.quad(d, a, e, i, color, finish, v, t, shadow)
    this.quad(e, g, h, i, color, finish, w, v)
    if (soffit) this.quad(d, c, b, a, color, finish, w, v, 0.54, 0.54)
  }

  build(root: T.Group, material: T.Material, depth: T.MeshDepthMaterial, reach: number, main: boolean) {
    const geometry = new T.BufferGeometry()
    const vertices = this.count
    geometry.setAttribute('position', new T.BufferAttribute(this.positions.subarray(0, vertices * 3), 3))
    geometry.setAttribute(
      'normal',
      new T.BufferAttribute(this.normals.subarray(0, vertices * 3), 3, true),
    )
    geometry.setAttribute('color', new T.BufferAttribute(this.colors.subarray(0, vertices * 3), 3, true))
    geometry.setAttribute('uv', new T.BufferAttribute(this.uv.subarray(0, vertices * 2), 2))
    geometry.setAttribute('finish', new T.BufferAttribute(this.finishes.subarray(0, vertices), 1))
    const indices = vertices < 65536 ? new Uint16Array(vertices * 1.5) : new Uint32Array(vertices * 1.5)
    for (let i = 0, j = 0; i < vertices; i += 4, j += 6) {
      indices[j] = indices[j + 3] = i
      indices[j + 1] = i + 1
      indices[j + 2] = indices[j + 4] = i + 2
      indices[j + 5] = i + 3
    }
    geometry.setIndex(new T.BufferAttribute(indices, 1))
    geometry.computeBoundingSphere()
    const mesh = new T.Mesh(geometry, material)
    mesh.matrixAutoUpdate = false
    mesh.castShadow = main
    mesh.customDepthMaterial = depth
    mesh.receiveShadow = true
    mesh.name = main ? 'Westend · Gärten' : 'Westend · Beschläge und Blüten'
    root.add(mesh)
    const spans = this.spans
    return {
      update(x: number, z: number) {
        let first = Infinity,
          last = 0
        for (const span of spans) {
          // The details thin out by distance, so a long bed has to join before
          // its near end does. The large forms switch at the centre.
          const limit = main ? reach : reach + span.radius
          if ((x - span.x) ** 2 + (z - span.z) ** 2 > limit * limit) continue
          first = Math.min(first, span.first)
          last = Math.max(last, span.last)
        }
        mesh.visible = last > first
        if (mesh.visible) geometry.setDrawRange(first, last - first)
      },
      dispose() {
        geometry.dispose()
      },
    }
  }
}
