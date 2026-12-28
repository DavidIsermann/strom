import { BufferGeometry, Color, Float32BufferAttribute, Uint8BufferAttribute, Vector3 } from 'three'

export type P = [number, number, number]
export type Plan = [number, number]
export const screen = 1,
  glass = 2,
  flag = 3,
  seats = 4,
  hotel = 5,
  panel = 6,
  brick = 7,
  lettering = 8,
  lightStrip = 9,
  membrane = 10,
  roofSteel = 11,
  foyer = 12,
  concourse = 13

// Coordinates in the horizontal plane of the stand. Positive depth faces the viewer.
export function azimuth(yaw: number, x = 0, z = 0) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  return (u: number, y: number, v: number): P => [x + c * u + s * v, y, z + c * v - s * u]
}

/** One buffer per site. The three draw ranges share a prefix of indices. */
export class Batch {
  private positions: number[] = []
  private colors: number[] = []
  private normals: number[] = []
  private surface: number[] = []
  private indices: number[][] = [[], [], []]
  private tint = new Color()
  private a = new Vector3()
  private b = new Vector3()
  private c = new Vector3()
  level: 0 | 1 | 2 = 0

  // Surface UVs are in metres, measured from the first corner.
  face(a: P, b: P, c: P, d: P | null, color: number, kind = 0, u0 = 0) {
    const start = this.positions.length / 3
    const origin = this.a.set(...a)
    const u = this.b.set(...b).sub(origin),
      v = this.c.set(...(d ?? c)).sub(origin)
    const w = u0 + u.length(),
      h = v.length()
    const n = u.cross(v).normalize()
    const tint = this.tint.setHex(color)
    const r = Math.round(tint.r * 255),
      g = Math.round(tint.g * 255),
      blue = Math.round(tint.b * 255)
    for (const p of d ? [a, b, c, d] : [a, b, c]) {
      this.positions.push(...p)
      this.normals.push(n.x, n.y, n.z)
      this.colors.push(r, g, blue)
    }
    this.surface.push(u0, 0, kind, w, 0, kind, w, h, kind)
    const indices = this.indices[this.level]
    indices.push(start, start + 1, start + 2)
    if (d) {
      this.surface.push(u0, h, kind)
      indices.push(start, start + 2, start + 3)
    }
  }

  wall(a: Plan, b: Plan, low: number, high: number, color: number, kind = 0) {
    this.face([a[0], low, a[1]], [b[0], low, b[1]], [b[0], high, b[1]], [a[0], high, a[1]], color, kind)
  }

  box(
    x: number,
    z: number,
    w: number,
    d: number,
    low: number,
    high: number,
    color: number,
    kind = 0,
    angle = 0,
  ) {
    const p = azimuth(angle, x, z)
    w *= 0.5
    d *= 0.5
    const a = p(-w, low, -d),
      b = p(w, low, -d),
      c = p(w, low, d),
      e = p(-w, low, d)
    const f = p(-w, high, -d),
      g = p(w, high, -d),
      j = p(w, high, d),
      k = p(-w, high, d)
    this.face(b, a, f, g, color, kind)
    this.face(c, b, g, j, color, kind)
    this.face(e, c, j, k, color, kind)
    this.face(a, e, k, f, color, kind)
    this.face(a, b, c, e, color)
    this.face(k, j, g, f, color)
  }

  /** Open-ended square section. The ends meet the chords of the truss. */
  beam(a: P, b: P, width: number, color: number, kind = 0) {
    const axis = this.a
      .set(...b)
      .sub(this.b.set(...a))
      .normalize()
    const u = this.b.set(0, 1, 0)
    if (Math.abs(axis.y) > 0.99) u.set(1, 0, 0)
    u.cross(axis).setLength(width / 2)
    const v = this.c.crossVectors(axis, u).setLength(width / 2)
    const corners = (p: P) =>
      [1, 1, -1, -1].map((s, i): P => {
        const t = i === 0 || i === 3 ? -1 : 1
        return [p[0] + s * u.x + t * v.x, p[1] + s * u.y + t * v.y, p[2] + s * u.z + t * v.z]
      })
    const l = corners(a),
      r = corners(b)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.face(l[i], l[j], r[j], r[i], color, kind)
    }
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('color', new Uint8BufferAttribute(this.colors, 3, true))
    geometry.setAttribute('surface', new Float32BufferAttribute(this.surface, 3))
    geometry.setIndex(this.indices.flat())
    geometry.computeBoundingSphere()
    const [far, middle, near] = this.indices.map((indices) => indices.length)
    return { geometry, counts: [far, far + middle, far + middle + near] }
  }
}
