import { BufferGeometry, Color, Float32BufferAttribute, Uint8BufferAttribute, Vector3 } from 'three'
import { offset, type Section, type XYZ } from '../world/path'
import { band, type Band } from './finish'

export type Ground = (x: number, z: number) => number
export const sides = [-1, 1] as const
export function shift(p: Section, along: number, right = 0, up = 0): Section {
  return { ...p, ...offset(p, right, up, along), distance: p.distance + along }
}

const color = new Color()
export class Batch {
  private xyz: number[] = []
  private uv: number[] = []
  private rgb: number[] = []
  private base: number[] = []
  private detail: number[] = []
  fine = false

  // A-B follows the alignment, A-D runs across the profile.
  quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, paint: number, texture: Band = band.steel, u = 0, v = 1) {
    const k = this.xyz.length / 3
    color.setHex(paint)
    for (const p of [a, b, c, d]) {
      this.xyz.push(p.x, p.y, p.z)
      this.rgb.push(Math.round(color.r * 255), Math.round(color.g * 255), Math.round(color.b * 255))
    }
    const l = texture[0] / 1024,
      h = texture[1] / 1024
    this.uv.push(u, l, v, l, v, h, u, h)
    const indices = this.fine ? this.detail : this.base
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }

  strip(
    a: Section,
    b: Section,
    x: number,
    y: number,
    r: number,
    h: number,
    paint: number,
    texture: Band = band.steel,
    period = 1,
  ) {
    this.quad(
      offset(a, x, y),
      offset(b, x, y),
      offset(b, r, h),
      offset(a, r, h),
      paint,
      texture,
      a.distance / period,
      b.distance / period,
    )
  }

  block(p: Section, x: number, y: number, length: number, width: number, height: number, paint: number) {
    const a = shift(p, -length / 2),
      b = shift(p, length / 2)
    const l = x - width / 2,
      r = x + width / 2,
      lo = y - height / 2,
      hi = y + height / 2
    for (const f of [a, b])
      this.quad(offset(f, l, lo), offset(f, r, lo), offset(f, r, hi), offset(f, l, hi), paint)
    for (const dx of [l, r]) this.strip(a, b, dx, lo, dx, hi, paint)
    for (const dy of [lo, hi]) this.strip(a, b, l, dy, r, dy, paint)
  }

  // Two intersecting ribbons preserve the silhouette of thin wires and
  // bracing when the rider turns from an end-on to a broadside view.
  bar(a: XYZ, b: XYZ, size: number, paint: number) {
    const start = new Vector3().copy(a),
      end = new Vector3().copy(b)
    const axis = end.clone().sub(start).normalize()
    const right = new Vector3(-axis.z, 0, axis.x)
    if (right.lengthSq() < 0.0001) right.set(1, 0, 0)
    right.setLength(size / 2)
    for (const v of [right, axis.clone().cross(right)]) {
      this.quad(
        start.clone().sub(v),
        end.clone().sub(v),
        end.clone().add(v),
        start.clone().add(v),
        paint,
      )
    }
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.xyz, 3))
    geometry.setAttribute('color', new Uint8BufferAttribute(this.rgb, 3, true))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    geometry.setIndex(this.base.concat(this.detail))
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    return { geometry, coarse: this.base.length }
  }
}

// The alignment is monotonic along this diagonal. Bucket each complete
// feature once, including its fine indices, with no per-frame rebuilding.
export class Cells {
  /** Key of the chain link, which is blended and shares one mesh. */
  static readonly wire = Infinity
  readonly batches = new Map<number, Batch>()
  at(p: XYZ) {
    return this.batch(Math.floor((p.x + 2 * p.z) / 238))
  }
  /** Chain link between two sections, from one height to another. */
  weave(a: Section, b: Section, x: number, lo: number, hi: number, paint: number, period: number) {
    // Whole repeats less keep the coordinates small. The width of a wire on
    // screen comes from their differences and needs the full precision.
    const start = Math.floor(a.distance / period)
    this.batch(Cells.wire).quad(
      offset(a, x, lo),
      offset(b, x, lo),
      offset(b, x, hi),
      offset(a, x, hi),
      paint,
      band.mesh,
      a.distance / period - start,
      b.distance / period - start,
    )
  }
  private batch(key: number) {
    let g = this.batches.get(key)
    if (!g) this.batches.set(key, (g = new Batch()))
    return g
  }
}
