import { BufferGeometry, Color, Float32BufferAttribute, Uint8BufferAttribute } from 'three'
import type { Vec } from './survey'

/** Finishes in material.ts, constant per face. */
export const coat = {
  steel: 0,
  white: 1,
  concrete: 2,
  planks: 3,
  screed: 4,
  glass: 5,
  lamp: 6,
  lawn: 7,
} as const
export type Coat = (typeof coat)[keyof typeof coat]

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const unit = (a: Vec): Vec => {
  const n = Math.hypot(...a) || 1
  return [a[0] / n, a[1] / n, a[2] / n]
}
export const along = (a: Vec, b: Vec, t: number): Vec => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]
const middle = (points: readonly Vec[]): Vec =>
  points.reduce<Vec>(
    (m, p) => [m[0] + p[0] / points.length, m[1] + p[1] / points.length, m[2] + p[2] / points.length],
    [0, 0, 0],
  )

/** Opaque parts of both bridges in one indexed mesh. The uv are metres on the surface. */
export class Shape {
  private position: number[] = []
  private normal: number[] = []
  private color: number[] = []
  private uv: number[] = []
  private kind: number[] = []
  private index: number[] = []
  private ink = new Color()

  private vertex(p: Vec, n: Vec, u: number, v: number, kind: Coat) {
    this.position.push(...p)
    this.normal.push(...n)
    this.color.push(this.ink.r, this.ink.g, this.ink.b)
    this.uv.push(u, v)
    this.kind.push(kind)
    return this.position.length / 3 - 1
  }

  /** Flat convex face, turned to look away from `inside`. u starts at `start` along the first edge. */
  face(points: readonly Vec[], inside: Vec, kind: Coat, color: number, start = 0) {
    this.ink.setHex(color)
    const [a] = points
    const u = unit(sub(points[1], a))
    let n = unit(cross(sub(points[1], a), sub(points[2], a)))
    let ring = points
    if (dot(n, sub(a, inside)) < 0) {
      n = [-n[0], -n[1], -n[2]]
      ring = [a, ...points.slice(1).reverse()]
    }
    const v = cross(n, u)
    const ids = ring.map((p) => {
      const d = sub(p, a)
      return this.vertex(p, n, start + dot(d, u), dot(d, v), kind)
    })
    for (let i = 2; i < ids.length; i++) this.index.push(ids[0], ids[i - 1], ids[i])
  }

  /**
   * Curved surface seen from above, from rows of the same length. It keeps the normals and uv of
   * its points. Neighbouring rows may start in one common point.
   */
  sheet(
    rows: readonly { at: Vec; normal: Vec; uv: readonly [number, number]; tint: Vec }[][],
    kind: Coat,
  ) {
    const ids = rows.map((row) =>
      row.map(({ at, normal, uv, tint }) => {
        this.ink.setRGB(...tint)
        return this.vertex(at, normal, ...uv, kind)
      }),
    )
    const up = (a: Vec, b: Vec, c: Vec) => cross(sub(b, a), sub(c, a))[1]
    for (let i = 1; i < rows.length; i++)
      for (let j = 1; j < rows[i].length; j++)
        for (const [p, q, r] of [
          [
            [i - 1, j - 1],
            [i - 1, j],
            [i, j],
          ],
          [
            [i - 1, j - 1],
            [i, j],
            [i, j - 1],
          ],
        ]) {
          const [a, b, c] = [p, q, r].map(([m, n]) => ids[m][n])
          const area = up(rows[p[0]][p[1]].at, rows[q[0]][q[1]].at, rows[r[0]][r[1]].at)
          if (Math.abs(area) < 1e-7) continue
          this.index.push(a, ...(area > 0 ? [b, c] : [c, b]))
        }
  }

  /** Convex cross-section carried from ring a to ring b. `coats` and `colors` go by edge. */
  sweep(
    a: readonly Vec[],
    b: readonly Vec[],
    coats: Coat | readonly (Coat | null)[],
    colors: number | readonly number[],
    { start = 0, caps = false } = {},
  ) {
    const inside = middle([...a, ...b])
    a.forEach((p, i) => {
      const j = (i + 1) % a.length
      const kind = typeof coats === 'number' ? coats : coats[i]
      if (kind === null) return
      const color = typeof colors === 'number' ? colors : colors[i]
      this.face([p, b[i], b[j], a[j]], inside, kind, color, start)
    })
    if (!caps) return
    const kind = typeof coats === 'number' ? coats : (coats.find((c) => c !== null) ?? coat.concrete)
    const color = typeof colors === 'number' ? colors : colors[0]
    this.face(a, inside, kind, color)
    this.face(b, inside, kind, color)
  }

  /** Box between two ends, `w` wide across the horizontal and `h` deep, centred on the line. */
  beam(a: Vec, b: Vec, w: number, h: number, kind: Coat, color: number, caps = true) {
    const d = sub(b, a)
    const side = unit(Math.hypot(d[0], d[2]) > 1e-4 ? [-d[2], 0, d[0]] : [1, 0, 0])
    const top = unit(cross(side, d))
    const ring = (p: Vec): Vec[] =>
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(
        ([i, j]) =>
          [0, 1, 2].map((k) => p[k] + (side[k] * i * w + top[k] * j * h) / 2) as unknown as Vec,
      )
    this.sweep(ring(a), ring(b), kind, color, { caps })
  }

  /** Upright block. `side` points along its width. */
  block(
    foot: Vec,
    height: number,
    width: number,
    depth: number,
    side: readonly [number, number],
    kind: Coat,
    color: number,
  ) {
    const [x, y, z] = foot
    const [sx, sz] = side
    const ring = (h: number): Vec[] =>
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([i, j]) => [
        x + (sx * i * width - sz * j * depth) / 2,
        h,
        z + (sz * i * width + sx * j * depth) / 2,
      ])
    const [low, high] = [ring(y), ring(y + height)]
    const inside = middle([...low, ...high])
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.face([low[i], low[j], high[j], high[i]], inside, kind, color)
    }
    this.face(high, inside, kind, color)
    this.face(low, inside, kind, color)
  }

  /** Round bar with smooth normals. */
  tube(a: Vec, b: Vec, radius: number, sides: number, kind: Coat, color: number, caps = true) {
    this.ink.setHex(color)
    const d = unit(sub(b, a))
    const length = Math.hypot(...sub(b, a))
    const p = unit(cross(Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], d))
    const q = cross(d, p)
    const first = this.position.length / 3
    const rim: Vec[] = []
    for (let i = 0; i <= sides; i++) {
      const angle = (2 * Math.PI * i) / sides
      const [c, s] = [Math.cos(angle), Math.sin(angle)]
      const n: Vec = [p[0] * c + q[0] * s, p[1] * c + q[1] * s, p[2] * c + q[2] * s]
      rim.push(n)
      for (const [end, u] of [
        [a, 0],
        [b, length],
      ] as const)
        this.vertex(
          [end[0] + n[0] * radius, end[1] + n[1] * radius, end[2] + n[2] * radius],
          n,
          u,
          angle * radius,
          kind,
        )
      if (!i) continue
      const k = first + 2 * i
      this.index.push(k - 2, k, k - 1, k - 1, k, k + 1)
    }
    if (!caps) return
    const inside = along(a, b, 0.5)
    for (const end of [a, b])
      this.face(
        rim
          .slice(1)
          .map((n): Vec => [end[0] + n[0] * radius, end[1] + n[1] * radius, end[2] + n[2] * radius]),
        inside,
        kind,
        color,
      )
  }

  get empty() {
    return !this.index.length
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.position, 3))
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normal, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.color, 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    geometry.setAttribute('coat', new Uint8BufferAttribute(this.kind, 1))
    geometry.setIndex(this.index)
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    return geometry
  }
}

/** Balusters and cables. The shader works out how much of each pixel they cover. */
export class Filigree {
  private position: number[] = []
  private normal: number[] = []
  /** Railing: metres along it, height above the deck, panel height. Cable: side, 0, -radius. */
  private lace: number[] = []
  private index: number[] = []
  private run = 0

  /** Upright panel between two points at deck level. */
  panel(a: Vec, b: Vec, height: number, restart = false) {
    if (restart) this.run = 0
    const length = Math.hypot(b[0] - a[0], b[2] - a[2])
    const n: Vec = [-(b[2] - a[2]) / length, 0, (b[0] - a[0]) / length]
    const first = this.position.length / 3
    for (const [p, u] of [
      [a, this.run],
      [b, this.run + length],
    ] as const)
      for (const h of [0, height]) {
        this.position.push(p[0], p[1] + h, p[2])
        this.normal.push(...n)
        this.lace.push(u, h, height)
      }
    this.index.push(first, first + 2, first + 1, first + 1, first + 2, first + 3)
    this.run += length
  }

  cable(a: Vec, b: Vec, radius: number) {
    const d = unit(sub(b, a))
    const first = this.position.length / 3
    for (const p of [a, b])
      for (const side of [-1, 1]) {
        this.position.push(...p)
        this.normal.push(...d)
        this.lace.push(side, 0, -radius)
      }
    // Turned towards the camera together with the ribbon in the shader.
    this.index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2)
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.position, 3))
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normal, 3))
    geometry.setAttribute('lace', new Float32BufferAttribute(this.lace, 3))
    geometry.setIndex(this.index)
    geometry.computeBoundingSphere()
    return geometry
  }
}
