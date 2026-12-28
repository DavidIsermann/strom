import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three'

/** Finishes in material.ts, constant per face. */
export const finish = {
  steel: 0,
  riveted: 1,
  gusset: 2,
  tank: 3,
  planks: 4,
  glass: 5,
  iron: 6,
  concrete: 7,
  rope: 8,
  sheet: 9,
  enamel: 10,
} as const
export type Finish = (typeof finish)[keyof typeof finish]
/** u along the jib, y up, v to its right. Metres from the slewing centre. */
export type Vec = readonly [number, number, number]
type Plan = readonly [number, number]

const vec = (p: Vec) => new Vector3(...p)

/** Collects flat and turned parts into one indexed geometry. The uv are metres
 * on the surface, so rivets, boards and panes keep their true size. */
export class Shape {
  private positions: number[] = []
  private normals: number[] = []
  private uv: number[] = []
  private colors: number[] = []
  private plates: number[] = []
  private indices: number[] = []
  private ink = new Color()
  private part = 0

  /** Loose parts arrive one by one with distance, see `arrival` in material.ts. */
  constructor(private readonly loose = false) {}

  private vertex(p: Vector3, n: Vector3, u: number, v: number, kind: Finish, width: number, tint = 1) {
    this.positions.push(p.x, p.y, p.z)
    this.normals.push(n.x, n.y, n.z)
    this.uv.push(u, v)
    this.colors.push(this.ink.r * tint, this.ink.g * tint, this.ink.b * tint)
    this.plates.push(kind, width, ((this.part * 0.618) % 1) + (this.loose ? 1 : 0))
    return this.positions.length / 3 - 1
  }

  /** Counter-clockwise from outside. a to b is the length, a to d the width. */
  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, kind: Finish, color: number, tint = 1) {
    this.ink.setHex(color)
    const n = new Vector3().subVectors(c, a).cross(new Vector3().subVectors(d, b)).normalize()
    const length = a.distanceTo(b),
      width = a.distanceTo(d)
    const i = this.vertex(a, n, 0, 0, kind, width, tint)
    this.vertex(b, n, length, 0, kind, width, tint)
    this.vertex(c, n, length, width, kind, width, tint)
    this.vertex(d, n, 0, width, kind, width, tint)
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  /** Rectangular section between two points. `depth` runs along `up`. */
  beam(
    from: Vec,
    to: Vec,
    width: number,
    depth: number,
    kind: Finish,
    color: number,
    up: Vec = [0, 1, 0],
    caps = false,
  ) {
    this.part++
    const a = vec(from),
      b = vec(to)
    const along = b.clone().sub(a).normalize()
    const side = along.clone().cross(vec(up)).normalize()
    const top = side.clone().cross(along)
    const corner = (p: Vector3, s: number, t: number) =>
      p
        .clone()
        .addScaledVector(side, (s * width) / 2)
        .addScaledVector(top, (t * depth) / 2)
    const face = (s: number, t: number, s1: number, t1: number, shade: number, k = kind) =>
      this.quad(corner(a, s, t), corner(b, s, t), corner(b, s1, t1), corner(a, s1, t1), k, color, shade)
    face(1, -1, 1, 1, 1)
    face(-1, 1, -1, -1, 1)
    // Rivets sit on the webs. Narrow flanges stay plain and soil from below.
    const flange = kind === finish.riveted && width < 0.2 ? finish.steel : kind
    face(1, 1, -1, 1, 1, flange)
    face(-1, -1, 1, -1, 0.72, flange)
    if (caps) {
      this.quad(corner(b, 1, -1), corner(b, -1, -1), corner(b, -1, 1), corner(b, 1, 1), kind, color)
      this.quad(corner(a, -1, -1), corner(a, 1, -1), corner(a, 1, 1), corner(a, -1, 1), kind, color)
    }
  }

  box(min: Vec, max: Vec, kind: Finish, color: number) {
    const y = (min[1] + max[1]) / 2,
      z = (min[2] + max[2]) / 2
    this.beam(
      [min[0], y, z],
      [max[0], y, z],
      max[2] - min[2],
      max[1] - min[1],
      kind,
      color,
      [0, 1, 0],
      true,
    )
  }

  /** Vertical skin with rounded normals. The outline runs with the outside on
   * its left when seen from above (u to the right, v down). */
  wall(
    outline: readonly Plan[],
    low: (u: number) => number,
    high: (u: number) => number,
    kind: Finish,
    color: number,
    start = 0,
  ) {
    this.part++
    this.ink.setHex(color)
    let run = start
    const edges = outline.slice(1).map(([u, v], i) => {
      const du = u - outline[i][0],
        dv = v - outline[i][1]
      return new Vector3(dv, 0, -du).normalize()
    })
    let previous = 0
    outline.forEach(([u, v], i) => {
      if (i) run += Math.hypot(u - outline[i - 1][0], v - outline[i - 1][1])
      const n = (edges[i - 1] ?? edges[i])
        .clone()
        .add(edges[i] ?? edges[i - 1])
        .normalize()
      const bottom = low(u),
        top = high(u)
      const height = top - bottom
      const k = this.vertex(new Vector3(u, bottom, v), n, run, 0, kind, height)
      this.vertex(new Vector3(u, top, v), n, run, height, kind, height)
      if (i) this.indices.push(previous, previous + 1, k + 1, previous, k + 1, k)
      previous = k
    })
    return run
  }

  /** Horizontal or sloping convex sheet over the same kind of outline. */
  lid(
    outline: readonly Plan[],
    height: (u: number) => number,
    up: boolean,
    kind: Finish,
    color: number,
    tint = 1,
  ) {
    this.part++
    this.ink.setHex(color)
    const points = outline.map(([u, v]) => new Vector3(u, height(u), v))
    // The slope is constant along u, so three corners give the normal.
    const slope = (height(1) - height(0)) * (up ? -1 : 1)
    const n = new Vector3(slope, up ? 1 : -1, 0).normalize()
    const ids = points.map((p) => this.vertex(p, n, p.x, p.z, kind, 100, tint))
    const area = (i: number) =>
      (points[i - 1].x - points[0].x) * (points[i].z - points[0].z) -
      (points[i].x - points[0].x) * (points[i - 1].z - points[0].z)
    // Neighbouring arcs share their end point.
    for (let i = 2; i < ids.length; i++)
      if (Math.abs(area(i)) > 1e-6)
        this.indices.push(ids[0], ...(up ? [ids[i], ids[i - 1]] : [ids[i - 1], ids[i]]))
  }

  /** Body of revolution. The profile holds radius and position on the axis and
   * keeps the outside on its right. */
  turned(
    centre: Vec,
    axis: Vec,
    profile: readonly Plan[],
    segments: number,
    kind: Finish,
    color: number,
    tint: readonly number[] = [],
  ) {
    this.part++
    this.ink.setHex(color)
    const w = vec(axis).normalize()
    const u = (Math.abs(w.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)).cross(w).normalize()
    const v = w.clone().cross(u)
    for (let j = 1; j < profile.length; j++) {
      const [r0, h0] = profile[j - 1],
        [r1, h1] = profile[j]
      const width = Math.hypot(r1 - r0, h1 - h0)
      const first = this.positions.length / 3
      const around = Math.max(r0, r1)
      for (let i = 0; i <= segments; i++) {
        const a = (2 * Math.PI * i) / segments
        const out = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a))
        const n = out
          .clone()
          .multiplyScalar(h1 - h0)
          .addScaledVector(w, r0 - r1)
          .normalize()
        for (const [r, h, y, k] of [
          [r0, h0, 0, j - 1],
          [r1, h1, width, j],
        ])
          this.vertex(
            vec(centre).addScaledVector(out, r).addScaledVector(w, h),
            n,
            a * around,
            y,
            kind,
            width,
            tint[k] ?? 1,
          )
        if (!i) continue
        const k = first + i * 2
        if (r0 > 0) this.indices.push(k - 2, k, k + 1)
        if (r1 > 0) this.indices.push(k - 2, k + 1, k - 1)
      }
    }
  }

  /** Round bar through several points, open at both ends. */
  bar(points: readonly Vec[], radius: number, kind: Finish, color: number, sides = 5) {
    this.part++
    this.ink.setHex(color)
    const path = points.map(vec)
    let run = 0,
      previous = 0
    let side: Vector3 | undefined
    path.forEach((p, i) => {
      const along = (path[i + 1] ?? p)
        .clone()
        .sub(path[i - 1] ?? p)
        .normalize()
      side ??= along.clone().cross(Math.abs(along.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0))
      side = side.clone().addScaledVector(along, -side.dot(along)).normalize()
      const other = along.clone().cross(side)
      if (i) run += p.distanceTo(path[i - 1])
      const row = this.positions.length / 3
      for (let k = 0; k <= sides; k++) {
        const a = (2 * Math.PI * k) / sides
        const n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a))
        this.vertex(p.clone().addScaledVector(n, radius), n, run, a * radius, kind, 2 * Math.PI * radius)
        if (!i || !k) continue
        const c = row + k,
          d = previous + k
        this.indices.push(d - 1, c, c - 1, d - 1, d, c)
      }
      previous = row
    })
  }

  /** Flat convex plate in the u-y plane, given counter-clockwise. */
  plate(outline: readonly Plan[], v: number, thickness: number, kind: Finish, color: number) {
    this.part++
    this.ink.setHex(color)
    const half = thickness / 2
    for (const s of [1, -1]) {
      const n = new Vector3(0, 0, s)
      const ids = outline.map(([x, y]) =>
        this.vertex(new Vector3(x, y, v + s * half), n, x, y, kind, 100),
      )
      for (let i = 2; i < ids.length; i++)
        this.indices.push(ids[0], ...(s > 0 ? [ids[i - 1], ids[i]] : [ids[i], ids[i - 1]]))
    }
    outline.forEach(([x, y], i) => {
      const [x1, y1] = outline[(i + 1) % outline.length]
      const at = (a: number, b: number, s: number) => new Vector3(a, b, v + s * half)
      this.quad(at(x, y, 1), at(x, y, -1), at(x1, y1, -1), at(x1, y1, 1), finish.steel, color)
    })
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geometry.setAttribute('plate', new Float32BufferAttribute(this.plates, 3))
    geometry.setIndex(this.indices)
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    return geometry
  }
}
