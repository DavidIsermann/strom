import * as T from 'three'
import { type Section, type XYZ } from '../world/path'

export type Frame = Omit<Section, 'distance'>
export const origin: Frame = { x: 0, y: 0, z: 0, dx: 0, dz: -1 }
export type UV = [number, number, number, number]
const colors = new Map<number, T.Color>()

/** Local dimensions are right, height, forward. Individual faces share one
 * buffer; separate normals preserve the rolled edges of sheet metal. */
export class Model {
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private uv: number[] = []
  private finish: number[] = []
  glazing = new Set<number>()
  frame: Frame = origin

  p(r: number, y: number, f: number): XYZ {
    const { x, z, y: base, dx, dz } = this.frame
    return { x: x - dz * r + dx * f, y: base + y, z: z + dx * r + dz * f }
  }
  face(color: number, a: XYZ, b: XYZ, c: XYZ, d: XYZ, uv?: UV) {
    const index = this.positions.length / 3
    // Negative keys mark bodywork and lenses in an instanced car.
    const key = color === -1 ? 0xffffff : Math.abs(color)
    let tint = colors.get(key)
    if (!tint) colors.set(key, (tint = new T.Color(key)))
    for (const p of [a, b, c, d]) {
      this.positions.push(p.x, p.y, p.z)
      this.colors.push(tint.r, tint.g, tint.b)
      this.finish.push(color === -1 ? 1 : color < 0 ? 2 : this.glazing.has(color) ? 3 : 0)
    }
    if (uv) {
      const [u, v, w, h] = uv
      this.uv.push(u, v, w, v, w, h, u, h)
    }
    this.indices.push(index, index + 1, index + 2, index + 2, index + 3, index)
  }
  box(color: number, r: number, y: number, f: number, w: number, h: number, l: number) {
    const a = r - w / 2,
      b = r + w / 2,
      bottom = y - h / 2,
      top = y + h / 2,
      back = f - l / 2,
      front = f + l / 2
    const p = this.p(a, bottom, back),
      q = this.p(b, bottom, back),
      s = this.p(b, top, back),
      t = this.p(a, top, back)
    const u = this.p(a, bottom, front),
      v = this.p(b, bottom, front),
      i = this.p(b, top, front),
      j = this.p(a, top, front)
    this.face(color, p, q, s, t)
    this.face(color, v, u, j, i)
    this.face(color, u, p, t, j)
    this.face(color, q, v, i, s)
    this.face(color, t, s, i, j)
    this.face(color, u, v, q, p)
  }
  tube(color: number, r: number, f: number, lo: number, hi: number, width: number, top = width, n = 8) {
    for (let i = 0; i < n; i++) {
      const point = (k: number, radius: number, y: number) =>
        this.p(
          r + Math.cos((k * Math.PI * 2) / n) * radius,
          y,
          f + Math.sin((k * Math.PI * 2) / n) * radius,
        )
      this.face(
        color,
        point(i, width, lo),
        point(i + 1, width, lo),
        point(i + 1, top, hi),
        point(i, top, hi),
      )
    }
  }
  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    if (this.uv.length) g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    if (this.finish.some(Boolean)) g.setAttribute('finish', new T.Uint8BufferAttribute(this.finish, 1))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}
