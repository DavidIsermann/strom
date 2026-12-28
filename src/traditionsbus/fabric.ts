import { BufferGeometry, Color, Float32BufferAttribute, Uint8BufferAttribute, Vector3 } from 'three'

/** One finish per face. The shaders select roughness, metal and lamps from it. */
export const finish = {
  matt: 0,
  paint: 1,
  chrome: 2,
  cabin: 3,
  head: 4,
  tail: 5,
  amber: 6,
  sign: 7,
  tube: 8,
  halo: 9,
} as const
export type Finish = (typeof finish)[keyof typeof finish]
export type Coat = readonly [colour: number, finish: Finish]

export const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
export type Node = { p: Vector3; n: Vector3; t: number }
export type UV = readonly [number, number]
/** The first texels of the sign sheet are white, so plain faces keep their colour. */
export const blank: UV = [0.004, 0.992]

export class Fabric {
  readonly position: number[] = []
  private normal: number[] = []
  private colour: number[] = []
  private kind: number[] = []
  private uv: number[] = []
  readonly index: number[] = []
  private c = new Color()
  private e = new Vector3()
  private f = new Vector3()

  vertex(p: Vector3, n: Vector3, [hex, kind]: Coat, shade = 1, uv: UV = blank) {
    this.position.push(p.x, p.y, p.z)
    this.normal.push(n.x, n.y, n.z)
    this.c.set(hex)
    for (const x of [this.c.r, this.c.g, this.c.b])
      this.colour.push(Math.min(255, Math.round(255 * x * shade)))
    this.kind.push(kind)
    this.uv.push(...uv)
    return this.position.length / 3 - 1
  }

  /** Winding always follows the supplied vertex normals. Collapsed faces vanish. */
  private wind(i: number, j: number, k: number) {
    const { position: p, normal: n } = this
    this.e.set(p[3 * j] - p[3 * i], p[3 * j + 1] - p[3 * i + 1], p[3 * j + 2] - p[3 * i + 2])
    this.f.set(p[3 * k] - p[3 * i], p[3 * k + 1] - p[3 * i + 1], p[3 * k + 2] - p[3 * i + 2])
    this.e.cross(this.f)
    if (this.e.lengthSq() < 1e-14) return
    let along = 0
    for (const a of [i, j, k])
      along += this.e.x * n[3 * a] + this.e.y * n[3 * a + 1] + this.e.z * n[3 * a + 2]
    if (along >= 0) this.index.push(i, j, k)
    else this.index.push(i, k, j)
  }

  tri(a: Node, b: Node, c: Node, coat: Coat, shade = 1) {
    const i = this.vertex(a.p, a.n, coat, shade)
    this.vertex(b.p, b.n, coat, shade)
    this.vertex(c.p, c.n, coat, shade)
    this.wind(i, i + 1, i + 2)
  }

  /** Four smooth corners with individual texture coordinates. */
  patch(q: Node[], coat: Coat, uv: (UV | undefined)[]) {
    const i = this.position.length / 3
    q.forEach(({ p, n }, k) => this.vertex(p, n, coat, 1, uv[k]))
    this.wind(i, i + 1, i + 2)
    this.wind(i, i + 2, i + 3)
  }

  /** Convex outline with one shared normal. */
  polygon(points: Vector3[], n: Vector3, coat: Coat, shade = 1) {
    const start = this.position.length / 3
    for (const p of points) this.vertex(p, n, coat, shade)
    for (let i = 1; i < points.length - 1; i++) this.wind(start, start + i, start + i + 1)
  }

  /** Flat face, counter-clockwise from the visible side. */
  face(points: Vector3[], coat: Coat, shade = 1, uv?: UV[]) {
    const n = points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])).normalize()
    const start = this.position.length / 3
    points.forEach((p, i) => this.vertex(p, n, coat, shade, uv?.[i]))
    for (let i = 1; i < points.length - 1; i++) this.wind(start, start + i, start + i + 1)
  }

  /** Smooth strip between two polylines with the same number of nodes. */
  strip(a: Node[], b: Node[], coat: Coat, closed = false, shadeA = 1, shadeB = shadeA) {
    const start = this.position.length / 3
    const n = a.length
    for (const q of a) this.vertex(q.p, q.n, coat, shadeA)
    for (const q of b) this.vertex(q.p, q.n, coat, shadeB)
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n
      this.wind(start + i, start + j, start + n + j)
      this.wind(start + i, start + n + j, start + n + i)
    }
  }

  /** Stitch polylines with different samples without open T-junctions. */
  zip(a: Node[], b: Node[], coat: Coat, shadeA = 1, shadeB = shadeA) {
    const start = this.position.length / 3
    for (const q of a) this.vertex(q.p, q.n, coat, shadeA)
    for (const q of b) this.vertex(q.p, q.n, coat, shadeB)
    let i = 0,
      j = 0
    const other = start + a.length
    while (i < a.length - 1 || j < b.length - 1) {
      if (j === b.length - 1 || (i < a.length - 1 && a[i + 1].t <= b[j + 1].t)) {
        this.wind(start + i, start + i + 1, other + j)
        i++
      } else {
        this.wind(start + i, other + j + 1, other + j)
        j++
      }
    }
  }

  /** Grid of rings with averaged normals. Outward is away from the axis given. */
  loft(rings: Vector3[][], coat: Coat, closed: boolean, away: (p: Vector3) => Vector3) {
    const at = (i: number, j: number) => {
      const r = rings[i],
        n = r.length
      return r[closed ? (j + n) % n : Math.max(0, Math.min(n - 1, j))]
    }
    const nodes = rings.map((ring, i) =>
      ring.map((p, j) => {
        const du = at(i, j + 1)
          .clone()
          .sub(at(i, j - 1))
        const dv = at(Math.min(i + 1, rings.length - 1), j)
          .clone()
          .sub(at(Math.max(0, i - 1), j))
        const n = du.cross(dv)
        const out = away(p)
        if (n.lengthSq() < 1e-14) n.copy(out)
        n.normalize()
        if (n.dot(out) < 0) n.negate()
        return { p, n, t: j }
      }),
    )
    for (let i = 1; i < nodes.length; i++) this.strip(nodes[i - 1], nodes[i], coat, closed)
    return nodes
  }

  box(x: number, y: number, z: number, w: number, h: number, l: number, coat: Coat, skip = '') {
    const a = x - w / 2,
      b = x + w / 2,
      c = y - h / 2,
      d = y + h / 2,
      e = z - l / 2,
      f = z + l / 2
    if (!skip.includes('r')) this.face([v(b, c, f), v(b, c, e), v(b, d, e), v(b, d, f)], coat)
    if (!skip.includes('l')) this.face([v(a, c, e), v(a, c, f), v(a, d, f), v(a, d, e)], coat)
    if (!skip.includes('t')) this.face([v(a, d, f), v(b, d, f), v(b, d, e), v(a, d, e)], coat)
    if (!skip.includes('b')) this.face([v(a, c, e), v(b, c, e), v(b, c, f), v(a, c, f)], coat, 0.6)
    if (!skip.includes('k')) this.face([v(a, c, f), v(b, c, f), v(b, d, f), v(a, d, f)], coat)
    if (!skip.includes('f')) this.face([v(b, c, e), v(a, c, e), v(a, d, e), v(b, d, e)], coat)
  }

  /** Smooth tube along a polyline. */
  tube(path: Vector3[], radii: number | number[], coat: Coat, sides = 6, caps = true) {
    const side = new Vector3()
    const rings = path.map((p, i) => {
      const along = path[Math.min(path.length - 1, i + 1)]
        .clone()
        .sub(path[Math.max(0, i - 1)])
        .normalize()
      if (!i) side.crossVectors(along, Math.abs(along.y) > 0.9 ? v(1, 0, 0) : v(0, 1, 0))
      side.addScaledVector(along, -side.dot(along)).normalize()
      const up = along.clone().cross(side)
      const r = typeof radii === 'number' ? radii : radii[i]
      return Array.from({ length: sides }, (_, k) => {
        const n = side
          .clone()
          .multiplyScalar(Math.cos((2 * Math.PI * k) / sides))
          .addScaledVector(up, Math.sin((2 * Math.PI * k) / sides))
        return { p: p.clone().addScaledVector(n, r), n, t: k }
      })
    })
    for (let i = 1; i < rings.length; i++) this.strip(rings[i - 1], rings[i], coat, true)
    if (!caps) return
    for (const [ring, a, b] of [
      [rings[0], path[0], path[1]],
      [rings.at(-1)!, path.at(-1)!, path.at(-2)!],
    ] as const) {
      const n = a.clone().sub(b).normalize()
      const start = this.position.length / 3
      for (const q of ring) this.vertex(q.p, n, coat)
      for (let k = 1; k < sides - 1; k++) this.wind(start, start + k, start + k + 1)
    }
  }

  ellipsoid(c: Vector3, r: Vector3, coat: Coat, around = 9, rows = 6, keep?: (n: Vector3) => boolean) {
    const node = (i: number, j: number): Node => {
      const phi = (Math.PI * i) / rows,
        a = (2 * Math.PI * j) / around
      const d = v(Math.sin(phi) * Math.cos(a), Math.cos(phi), Math.sin(phi) * Math.sin(a))
      return { p: d.clone().multiply(r).add(c), n: d.clone().divide(r).normalize(), t: j }
    }
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < around; j++) {
        const q = [node(i, j), node(i, j + 1), node(i + 1, j + 1), node(i + 1, j)]
        const middle = q.reduce((s, k) => s.add(k.p), v(0, 0, 0)).multiplyScalar(0.25)
        if (keep && !keep(middle.sub(c).divide(r))) continue
        if (i) this.tri(q[0], q[1], q[2], coat)
        if (i < rows - 1) this.tri(q[0], q[2], q[3], coat)
      }
  }

  get triangles() {
    return this.index.length / 3
  }

  geometry() {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.position, 3))
    g.setAttribute('normal', new Float32BufferAttribute(this.normal, 3))
    g.setAttribute('color', new Uint8BufferAttribute(this.colour, 3, true))
    g.setAttribute('finish', new Uint8BufferAttribute(this.kind, 1))
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.index)
    g.computeBoundingBox()
    g.computeBoundingSphere()
    return g
  }
}
