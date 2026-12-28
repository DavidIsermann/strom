import { BufferGeometry, Color, Float32BufferAttribute, Uint8BufferAttribute, Vector3 } from 'three'
import { LightCoordinates } from './dusk'
import { Frame } from './alignment'
import { finishCoordinate, finishIndex } from './surface'

const colors = new Map<number, Color>()
const up = new Vector3(0, 1, 0)
const east = new Vector3(1, 0, 0)

export type Section = [d: number, height: number][]

/** Flat faces with split normals. All parts of one visibility range share one indexed mesh. */
export class Batch {
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private finishes: number[] = []

  readonly light = new LightCoordinates(this.positions)

  get empty() {
    return !this.positions.length
  }

  private vertex(p: Vector3, hex: number) {
    let c = colors.get(hex)
    if (!c) {
      c = new Color(hex)
      colors.set(hex, c)
    }
    this.positions.push(p.x, p.y, p.z)
    this.colors.push(Math.round(255 * c.r), Math.round(255 * c.g), Math.round(255 * c.b))
    this.finishes.push(finishIndex(hex))
  }

  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, color: number) {
    const i = this.positions.length / 3
    this.vertex(a, color)
    this.vertex(b, color)
    this.vertex(c, color)
    this.vertex(d, color)
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  face(points: Vector3[], color: number) {
    const start = this.positions.length / 3
    for (const p of points) this.vertex(p, color)
    for (let i = 1; i < points.length - 1; i++) this.indices.push(start, start + i, start + i + 1)
  }

  /** Clockwise cross sections in (offset, elevation). Optional end faces for convex sections. */
  sweep(a: Vector3[], b: Vector3[], colors: number | number[], caps = false) {
    const n = a.length
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const color = typeof colors === 'number' ? colors : colors[i]
      if (color >= 0) this.quad(a[i], a[j], b[j], b[i], color)
    }
    if (!caps) return
    const color = typeof colors === 'number' ? colors : colors[0]
    this.face([...a].reverse(), color)
    this.face(b, color)
  }

  profile(a: Frame, b: Frame, shape: Section, colors: number | number[], caps = false) {
    this.sweep(
      shape.map(([d, h]) => a.at(d, h)),
      shape.map(([d, h]) => b.at(d, h)),
      colors,
      caps,
    )
  }

  box(a: Frame, b: Frame, d: number, y: number, w: number, h: number, color: number, caps = false) {
    const x = w / 2,
      z = h / 2
    this.profile(
      a,
      b,
      [
        [d - x, y + z],
        [d + x, y + z],
        [d + x, y - z],
        [d - x, y - z],
      ],
      color,
      caps,
    )
  }

  block(f: Frame, d: number, y: number, length: number, width: number, height: number, color: number) {
    const a = f.at(d, y, -length / 2),
      b = f.at(d, y, length / 2)
    this.box(new Frame(a, a, b), new Frame(b, a, b), 0, 0, width, height, color, true)
  }

  strip(a: Frame, b: Frame, d: number, h: number, width: number, color: number) {
    const l = d - width / 2,
      r = d + width / 2
    this.quad(a.at(l, h), a.at(r, h), b.at(r, h), b.at(l, h), color)
  }

  rod(a: Vector3, b: Vector3, r: number, color: number, sides = 6, endRadius = r, caps = false) {
    const x = b.clone().sub(a).normalize()
    const z = x
      .clone()
      .cross(Math.abs(x.y) > 0.99 ? east : up)
      .normalize()
    const y = z.clone().cross(x)
    const ring = Array.from({ length: sides }, (_, i) => {
      const theta = ((i + 0.5) * 2 * Math.PI) / sides
      return z.clone().multiplyScalar(Math.sin(theta)).addScaledVector(y, Math.cos(theta))
    })
    this.sweep(
      ring.map((v) => a.clone().addScaledVector(v, r)),
      ring.map((v) => b.clone().addScaledVector(v, endRadius)),
      color,
      caps,
    )
  }

  geometry() {
    const geo = new BufferGeometry()
    geo.setIndex(this.indices)
    geo.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new Uint8BufferAttribute(this.colors, 3, true))
    geo.computeVertexNormals()
    const normal = geo.getAttribute('normal')
    const uv = new Float32Array(this.finishes.length * 2)
    const uv1 = new Uint8Array(uv.length)
    for (let i = 0; i < this.finishes.length; i++) {
      const finish = this.finishes[i]
      const x = this.positions[3 * i],
        y = this.positions[3 * i + 1],
        z = this.positions[3 * i + 2]
      const flat = Math.abs(normal.getY(i)) > 0.67
      // Neutral coordinates on smooth metal. Keep the aggregate tied to scene metres.
      if (finish === 1 || finish === 2) {
        const scale = finish === 1 ? 0.47 : 0.24
        uv[2 * i] = (flat || Math.abs(normal.getZ(i)) > 0.707 ? x : z) * scale
        uv[2 * i + 1] = (flat ? z : y) * scale
      }
      uv1[2 * i] = finishCoordinate(finish)
    }
    geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    geo.setAttribute('uv1', new Uint8BufferAttribute(uv1, 2, true))
    this.light.finish(geo)
    geo.computeBoundingSphere()
    return geo
  }
}

/** Group road furniture by chainage so that the renderer can cull whole spans. */
export class Spans {
  readonly batches: Batch[] = []
  at(station: number) {
    return (this.batches[Math.floor(station / 144)] ??= new Batch())
  }
}
