import { BufferGeometry, Color, Float32BufferAttribute, Uint8BufferAttribute, Vector3 } from 'three'
import type { Vec } from '../riverlife/geometry'

/** Procedural finishes of the shader in fabric.ts. */
export const finish = { plain: 0, tiles: 1, brick: 2, boards: 3, glass: 4, lamp: 5, setts: 6 } as const
export type Finish = keyof typeof finish

/** Flat faces with metric texture coordinates, one indexed mesh for all finishes.
 * Coordinates continue across coplanar faces with a parallel lower edge. */
export class Kit {
  readonly positions: number[] = []
  readonly normals: number[] = []
  readonly colors: number[] = []
  readonly grain: number[] = []
  readonly indices: number[] = []
  private palette = new Map<number, Color>()

  colour(hex: number) {
    let c = this.palette.get(hex)
    if (!c) this.palette.set(hex, (c = new Color(hex)))
    return c
  }

  /** Shades run from edge AB to edge DC. Panes store their own 0–1 corners. */
  quad(
    a: Vec,
    b: Vec,
    c: Vec,
    d: Vec,
    hex: number,
    kind: Finish = 'plain',
    low = 1,
    high = low,
    lit = 0,
  ) {
    const [p, q, r, s] = [a, b, c, d].map((v) => new Vector3(...v))
    const along = q.clone().sub(p)
    if (along.lengthSq() < 1e-9) along.copy(r).sub(s)
    along.normalize()
    const normal = r.clone().sub(p).cross(s.clone().sub(q)).normalize()
    const rise = normal.clone().cross(along)
    const paint = this.colour(hex)
    const n = this.positions.length / 3
    for (const [i, v] of [p, q, r, s].entries()) {
      const shade = i < 2 ? low : high
      this.positions.push(v.x, v.y, v.z)
      this.normals.push(normal.x, normal.y, normal.z)
      this.colors.push(paint.r * shade, paint.g * shade, paint.b * shade)
      if (kind === 'glass') this.grain.push(+(i === 1 || i === 2), +(i > 1) + 2 * lit, finish.glass)
      else this.grain.push(v.dot(along), v.dot(rise), finish[kind])
    }
    this.indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }

  triangle(a: Vec, b: Vec, c: Vec, hex: number, kind: Finish = 'plain', low = 1, high = low) {
    this.quad(a, b, c, c, hex, kind, low, high)
    this.indices.length -= 3
  }

  box(
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    v0: number,
    v1: number,
    hex: number,
    kind: Finish = 'plain',
  ) {
    this.quad([u0, y0, v1], [u1, y0, v1], [u1, y1, v1], [u0, y1, v1], hex, kind, 0.8, 1)
    this.quad([u1, y0, v0], [u0, y0, v0], [u0, y1, v0], [u1, y1, v0], hex, kind, 0.8, 1)
    this.quad([u1, y0, v1], [u1, y0, v0], [u1, y1, v0], [u1, y1, v1], hex, kind, 0.8, 1)
    this.quad([u0, y0, v0], [u0, y0, v1], [u0, y1, v1], [u0, y1, v0], hex, kind, 0.8, 1)
    this.quad([u0, y1, v1], [u1, y1, v1], [u1, y1, v0], [u0, y1, v0], hex, kind)
    this.quad([u0, y0, v0], [u1, y0, v0], [u1, y0, v1], [u0, y0, v1], hex, kind, 0.5)
  }

  /** Straight pipe or post without end caps. */
  rod(a: Vec, b: Vec, radius: number, hex: number, sides = 4, taper = 1) {
    const p = new Vector3(...a),
      q = new Vector3(...b)
    const axis = q.clone().sub(p).normalize()
    const x = new Vector3(Math.abs(axis.y) > 0.9 ? 1 : 0, Math.abs(axis.y) > 0.9 ? 0 : 1, 0)
      .cross(axis)
      .normalize()
    const y = axis.clone().cross(x)
    const at = (o: Vector3, i: number, r: number): Vec => {
      const t = ((i + 0.5) * 2 * Math.PI) / sides
      const v = o
        .clone()
        .addScaledVector(x, r * Math.cos(t))
        .addScaledVector(y, r * Math.sin(t))
      return [v.x, v.y, v.z]
    }
    for (let i = 0; i < sides; i++)
      this.quad(
        at(p, i, radius),
        at(p, i + 1, radius),
        at(q, i + 1, radius * taper),
        at(q, i, radius * taper),
        hex,
      )
  }

  /** Adds a finished model, for example a parked car. Colours are linear. */
  append(positions: Vec[], normals: Vec[], colours: Vec[], glass: boolean[], index: ArrayLike<number>) {
    const n = this.positions.length / 3
    for (let i = 0; i < positions.length; i++) {
      this.positions.push(...positions[i])
      this.normals.push(...normals[i])
      this.colors.push(...colours[i])
      this.grain.push(0.5, 0.5, glass[i] ? finish.glass : finish.plain)
    }
    for (let i = 0; i < index.length; i++) this.indices.push(n + index[i])
  }
}

/** The core comes first, so the draw range can drop the fittings with distance. */
export function assemble(core: Kit, fine: Kit) {
  const geo = new BufferGeometry()
  const n = core.positions.length / 3
  const all = (key: 'positions' | 'normals' | 'colors' | 'grain') => [...core[key], ...fine[key]]
  geo.setAttribute('position', new Float32BufferAttribute(all('positions'), 3))
  geo.setAttribute('normal', new Float32BufferAttribute(all('normals'), 3))
  geo.setAttribute(
    'color',
    new Uint8BufferAttribute(
      all('colors').map((c) => Math.round(255 * Math.min(1, c))),
      3,
      true,
    ),
  )
  geo.setAttribute('grain', new Float32BufferAttribute(all('grain'), 3))
  geo.setIndex([...core.indices, ...fine.indices.map((i) => i + n)])
  return { geo, coarse: core.indices.length }
}
