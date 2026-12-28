import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three'
import type { XYZ } from '../world/path'

export type Ground = (x: number, z: number) => number
export type Pair = [number, number]

/** u along the frontage, y up, d towards the river. */
export class Frame {
  constructor(
    readonly origin: XYZ,
    readonly dx: number,
    readonly dz: number,
  ) {}

  at(u: number, y: number, d: number): XYZ {
    const { x, z } = this.origin
    return { x: x + u * this.dx - d * this.dz, y: this.origin.y + y, z: z + u * this.dz + d * this.dx }
  }

  move(u: number, y: number, d: number, angle = 0) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    return new Frame(this.at(u, y, d), this.dx * c - this.dz * s, this.dz * c + this.dx * s)
  }
}

export function line(a: Pair, b: Pair, ground: Ground) {
  const x = b[0] - a[0],
    z = b[1] - a[1]
  const length = Math.hypot(x, z)
  const base = ground((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
  return { frame: new Frame({ x: a[0], z: a[1], y: base }, x / length, z / length), length }
}

const paint = new Color()
const ab = new Vector3(),
  ac = new Vector3()

// The three index ranges share vertices and material. An opaque, two-sided
// batch allows open backs on architectural trim and single leaves on rails.
export class Batch {
  private positions: number[] = []
  private normals: number[] = []
  private colors: number[] = []
  private finish: number[] = []
  private indices: number[][] = [[], [], []]
  level = 0

  quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, hex: number, kind = 0, seed = 0) {
    const n = this.positions.length / 3
    const index = this.indices[this.level]
    index.push(n, n + 1, n + 2, n, n + 2, n + 3)
    const normal = ab.subVectors(b, a).cross(ac.subVectors(c, a)).normalize().multiplyScalar(127)
    paint.setHex(hex).multiplyScalar(255)
    const r = Math.min(255, Math.round(paint.r)),
      g = Math.min(255, Math.round(paint.g)),
      blue = Math.min(255, Math.round(paint.b))
    for (const p of [a, b, c, d]) {
      this.positions.push(p.x, p.y, p.z)
      this.normals.push(Math.round(normal.x), Math.round(normal.y), Math.round(normal.z))
      this.colors.push(r, g, blue)
    }
    this.finish.push(0, 0, kind, seed, 255, 0, kind, seed, 255, 255, kind, seed, 0, 255, kind, seed)
  }

  face(
    f: Frame,
    l: number,
    r: number,
    y: number,
    top: number,
    d: number,
    hex: number,
    kind = 0,
    seed = 0,
  ) {
    this.quad(f.at(l, y, d), f.at(r, y, d), f.at(r, top, d), f.at(l, top, d), hex, kind, seed)
  }

  flat(
    f: Frame,
    l: number,
    r: number,
    y: number,
    back: number,
    front: number,
    hex: number,
    kind = 0,
    seed = 0,
  ) {
    this.quad(f.at(l, y, front), f.at(r, y, front), f.at(r, y, back), f.at(l, y, back), hex, kind, seed)
  }

  // A folded profile. Hidden backs and undersides are only closed if visible.
  ledge(
    f: Frame,
    l: number,
    r: number,
    y: number,
    h: number,
    back: number,
    front: number,
    hex: number,
    close = false,
  ) {
    this.face(f, l, r, y, y + h, front, hex)
    this.flat(f, l, r, y + h, back, front, hex)
    if (!close) return
    this.flat(f, l, r, y, front, back, hex)
    for (const x of [l, r])
      this.quad(f.at(x, y, back), f.at(x, y, front), f.at(x, y + h, front), f.at(x, y + h, back), hex)
  }

  beam(a: XYZ, b: XYZ, radius: number, hex: number, end = radius, sides = 4) {
    const axis = new Vector3().subVectors(b, a).normalize()
    const u = new Vector3(1, 0, 0)
    if (Math.abs(axis.x) > 0.85) u.set(0, 0, 1)
    u.cross(axis).normalize()
    const v = new Vector3().crossVectors(axis, u)
    let p = new Vector3().copy(a).addScaledVector(u, radius),
      q = new Vector3().copy(b).addScaledVector(u, end)
    for (let i = 1; i <= sides; i++) {
      const t = (2 * Math.PI * i) / sides
      const dir = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t))
      const next = new Vector3().copy(a).addScaledVector(dir, radius)
      const tip = new Vector3().copy(b).addScaledVector(dir, end)
      this.quad(p, next, tip, q, hex)
      p = next
      q = tip
    }
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3))
    geometry.setAttribute('color', new BufferAttribute(new Uint8Array(this.colors), 3, true))
    geometry.setAttribute('normal', new BufferAttribute(new Int8Array(this.normals), 3, true))
    geometry.setAttribute('finish', new BufferAttribute(new Uint8Array(this.finish), 4))
    const [far, middle, close] = this.indices
    geometry.setIndex(far.concat(middle, close))
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    return { geometry, counts: [far.length, far.length + middle.length, geometry.index!.count] }
  }
}
