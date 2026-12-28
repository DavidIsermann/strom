import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Uint8BufferAttribute,
  type Matrix4,
  Vector3,
} from 'three'
import type { XYZ } from '../../world/path'
import { place, type Frame } from './survey'

/** Surface patterns drawn in the shader, in world coordinates. */
export const coat = {
  plain: 0,
  asphalt: 1,
  slabs: 2,
  ribs: 3,
  soil: 4,
  stones: 5,
  glass: 6,
  lacquer: 7,
  brick: 8,
} as const
export type Coat = (typeof coat)[keyof typeof coat]
/** `bare` leaves out the side towards the shop, which no rider ever sees. The
 * other sides still close the shadow. */
type Look = { coat?: Coat; glow?: number; bare?: boolean }

const tint = new Color()

/** One indexed geometry. `glow` is the light of a face after dusk. */
export class Model {
  private xyz: number[] = []
  private rgb: number[] = []
  private kind: number[] = []
  private base: number[] = []
  private detail: number[] = []
  private distant: number[] = []
  private digits: number[] = []
  /** Base parts always show, fine ones only nearby. Far parts are their
   * simpler stand-ins and give way to them. Prices come last, so that they
   * can be left out alone. */
  layer: 'base' | 'fine' | 'far' | 'prices' = 'base'

  private get target() {
    return { base: this.base, fine: this.detail, far: this.distant, prices: this.digits }[this.layer]
  }

  private vertex(p: XYZ, glow: number, finish: number) {
    this.xyz.push(p.x, p.y, p.z)
    this.rgb.push(tint.r * 255, tint.g * 255, tint.b * 255)
    this.kind.push(finish, Math.round(glow * 255))
    return this.xyz.length / 3 - 1
  }

  quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, paint: number | number[], look: Look = {}, glows?: number[]) {
    const [i, j, k, l] = [a, b, c, d].map((p, n) => {
      tint.setHex(typeof paint === 'number' ? paint : paint[n])
      return this.vertex(p, glows ? glows[n] : (look.glow ?? 0), look.coat ?? coat.plain)
    })
    this.target.push(i, j, k, i, k, l)
  }

  /** Box between two corners, both as forward, right and up in the frame. */
  box(f: Frame, lo: number[], hi: number[], paint: number, look: Look = {}, open = false) {
    const p = (i: number, j: number, k: number) =>
      place(f, (i ? hi : lo)[0], (j ? hi : lo)[1], (k ? hi : lo)[2])
    if (!look.bare) this.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), paint, look)
    this.quad(p(0, 1, 0), p(1, 1, 0), p(1, 1, 1), p(0, 1, 1), paint, look)
    this.quad(p(0, 0, 0), p(0, 1, 0), p(0, 1, 1), p(0, 0, 1), paint, look)
    this.quad(p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1), paint, look)
    this.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), paint, look)
    if (open) this.quad(p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0), paint, look)
  }

  /** Flat panel on a vertical plane. `across` puts it on the forward axis. */
  panel(
    f: Frame,
    across: boolean,
    plane: number,
    [from, to]: readonly number[],
    [low, high]: readonly number[],
    paint: number,
    look: Look = {},
  ) {
    const p = (u: number, y: number) => (across ? place(f, u, plane, y) : place(f, plane, u, y))
    this.quad(p(from, low), p(to, low), p(to, high), p(from, high), paint, look)
  }

  /** Thin post or pipe with six sides. */
  post(f: Frame, forward: number, right: number, low: number, high: number, r: number, paint: number) {
    const p = (i: number, y: number) =>
      place(f, forward + r * Math.cos((i * Math.PI) / 3), right + r * Math.sin((i * Math.PI) / 3), y)
    for (let i = 0; i < 6; i++) this.quad(p(i, low), p(i + 1, low), p(i + 1, high), p(i, high), paint)
    this.quad(p(0, high), p(1, high), p(2, high), p(3, high), paint)
    this.quad(p(3, high), p(4, high), p(5, high), p(0, high), paint)
  }

  /** Flat band through points in one frame, such as a hose. */
  ribbon(points: XYZ[], side: XYZ, paint: number) {
    const edge = (p: XYZ, s: number) => ({
      x: p.x + s * side.x,
      y: p.y + s * side.y,
      z: p.z + s * side.z,
    })
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]]
      this.quad(edge(a, -1), edge(a, 1), edge(b, 1), edge(b, -1), paint)
    }
  }

  /** Take over a finished part, such as a car, in its own colours. */
  adopt(part: BufferGeometry, matrix: Matrix4, glow: number) {
    const { position, color, glazing } = part.attributes
    const index = part.index!
    const first = this.xyz.length / 3
    const v = new Vector3()
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(matrix)
      tint.setRGB(color.getX(i), color.getY(i), color.getZ(i))
      // Tyres and seals stay matt.
      const matt = Math.max(tint.r, tint.g, tint.b) < 0.05
      this.vertex(v, glow, glazing.getX(i) ? coat.glass : matt ? coat.plain : coat.lacquer)
    }
    const target = this.target
    for (let i = 0; i < index.count; i++) target.push(first + index.getX(i))
  }

  build() {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.xyz, 3))
    g.setAttribute('color', new Uint8BufferAttribute(new Uint8ClampedArray(this.rgb), 3, true))
    g.setAttribute('finish', new Uint8BufferAttribute(this.kind, 2))
    g.setIndex(this.distant.concat(this.base, this.detail, this.digits))
    g.computeVertexNormals()
    g.computeBoundingSphere()
    // Index ranges as start and count.
    const start = this.distant.length
    const all = this.base.length + this.detail.length
    return {
      geometry: g,
      near: [start, all + this.digits.length],
      past: [start, all],
      far: [0, start + this.base.length],
    } as const
  }
}
