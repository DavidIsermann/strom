import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import type { XYZ } from '../world/path'

/** Finishes in material.ts. Constant per quad, one draw call for all of them. */
export const finish = { plain: 0, lawn: 1, brick: 2, granite: 3, masonry: 4, pitching: 5 } as const
export type Finish = (typeof finish)[keyof typeof finish]

/** Triangles face up or towards the river when `a` is on the landward (upper)
 * side and `b` on the riverward (lower) side of a strip along the route. */
export class Sheet {
  private positions: number[] = []
  private colors: number[] = []
  private uv: number[] = []
  private kinds: number[] = []
  private indices: number[] = []
  private ink = new Color()

  private vertex(p: XYZ, u: number, v: number, kind: Finish, tint: number) {
    this.positions.push(p.x, p.y, p.z)
    this.uv.push(u, v)
    this.kinds.push(kind)
    this.colors.push(this.ink.r * tint, this.ink.g * tint, this.ink.b * tint)
    return this.positions.length / 3 - 1
  }

  /** Rows run along the route, columns from land to water. u is the station
   * and v the developed width, both in metres. */
  strip(rows: XYZ[][], stations: number[], kind: Finish, color = 0xffffff, shade?: number[]) {
    this.ink.setHex(color)
    let previous: number[] = []
    rows.forEach((row, i) => {
      let v = 0
      const ids = row.map((p, j) => {
        const q = row[j - 1]
        if (q) v += Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)
        return this.vertex(p, stations[i], v, kind, shade?.[j] ?? 1)
      })
      if (i)
        for (let j = 1; j < ids.length; j++)
          this.indices.push(previous[j - 1], previous[j], ids[j], previous[j - 1], ids[j], ids[j - 1])
      previous = ids
    })
  }

  /** Counter-clockwise from outside, with its own flat normal. */
  quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, kind: Finish, color = 0xffffff) {
    this.ink.setHex(color)
    const w = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
    const h = Math.hypot(d.x - a.x, d.y - a.y, d.z - a.z)
    const i = this.vertex(a, 0, 0, kind, 1)
    this.vertex(b, w, 0, kind, 1)
    this.vertex(c, w, h, kind, 1)
    this.vertex(d, 0, h, kind, 1)
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  /** Upright box from a local frame (along, up, right). No bottom face. */
  box(
    at: (along: number, up: number, right: number) => XYZ,
    [a0, a1]: [number, number],
    [y0, y1]: [number, number],
    [r0, r1]: [number, number],
    kind: Finish,
    color = 0xffffff,
  ) {
    const c = (i: number, y: number) => at(i === 0 || i === 3 ? a0 : a1, y, i < 2 ? r0 : r1)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.quad(c(j, y0), c(i, y0), c(i, y1), c(j, y1), kind, color)
    }
    this.quad(c(0, y1), c(3, y1), c(2, y1), c(1, y1), kind, color)
  }

  /** Solid of revolution from [radius, height] pairs, closed at the top. */
  turned(
    at: (along: number, up: number, right: number) => XYZ,
    profile: [number, number][],
    color: number,
  ) {
    const sides = 10
    const point = (i: number, [r, y]: [number, number]) =>
      at(r * Math.cos((i * 2 * Math.PI) / sides), y, r * Math.sin((i * 2 * Math.PI) / sides))
    for (let k = 1; k < profile.length; k++)
      for (let i = 0; i < sides; i++)
        this.quad(
          point(i + 1, profile[k - 1]),
          point(i, profile[k - 1]),
          point(i, profile[k]),
          point(i + 1, profile[k]),
          finish.plain,
          color,
        )
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    geometry.setAttribute('finish', new Float32BufferAttribute(this.kinds, 1))
    geometry.setIndex(this.indices)
    geometry.computeVertexNormals()
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    return geometry
  }
}
