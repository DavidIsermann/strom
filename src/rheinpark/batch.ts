import { BufferGeometry, Color, Float32BufferAttribute, Uint8BufferAttribute, Vector3 } from 'three'
import type { Point } from './sites'

// Indexed, vertex-coloured geometry. Static furniture and skinned details use
// the same primitives, but only the dog needs joint attributes.
export class Batch {
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private bones: number[] = []
  private weights: number[] = []
  private paint = new Color()
  joint = 0

  constructor(private skinned = false) {}

  get count() {
    return this.indices.length
  }

  private vertex(x: number, y: number, z: number, colour: number, light = 1) {
    this.positions.push(x, y, z)
    const c = this.paint.setHex(colour)
    this.colors.push(c.r * light, c.g * light, c.b * light)
    if (this.skinned) {
      this.bones.push(this.joint, 0, 0, 0)
      this.weights.push(255, 0, 0, 0)
    }
  }

  panel(a: Point, b: Point, c: Point, d: Point, colour: number, shade = 1) {
    const i = this.positions.length / 3
    for (const p of [a, b, c, d]) this.vertex(...p, colour, shade)
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  private rings(rows: number, sides: number, emit: (i: number, u: number, v: number) => void) {
    const first = this.positions.length / 3
    for (let i = 0; i < rows; i++) {
      const row = first + i * sides
      for (let j = 0; j < sides; j++) {
        const a = (j * 2 * Math.PI) / sides
        emit(i, Math.cos(a), Math.sin(a))
        if (!i) continue
        const l = row + j,
          r = row + ((j + 1) % sides)
        this.indices.push(l - sides, l, r, r, r - sides, l - sides)
      }
    }
  }

  oval([x, y, z]: Point, w: number, h: number, d: number, colour: number, pitch = 0, n = 8) {
    const rows = Math.ceil(n * 0.6)
    const c = Math.cos(pitch),
      s = Math.sin(pitch)
    this.rings(rows + 1, n, (i, u, v) => {
      const a = (i / rows - 0.5) * Math.PI
      const r = Math.cos(a),
        k = Math.sin(a)
      this.vertex(
        x + w * r * u,
        y + h * k * c - d * r * v * s,
        z + h * k * s + d * r * v * c,
        colour,
        0.91 + 0.09 * k,
      )
    })
  }

  rod(a: Point, b: Point, r: number, colour: number, end = r, n = 6) {
    const axis = new Vector3(...b).sub(new Vector3(...a)).normalize()
    const u = Math.abs(axis.x) < 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)
    const v = new Vector3().crossVectors(u, axis).normalize()
    u.crossVectors(axis, v)
    this.rings(2, n, (i, c, s) => {
      const p = i ? b : a,
        k = i ? end : r
      this.vertex(
        p[0] + k * (c * u.x + s * v.x),
        p[1] + k * (c * u.y + s * v.y),
        p[2] + k * (c * u.z + s * v.z),
        colour,
      )
    })
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    if (this.skinned) {
      geometry.setAttribute('skinIndex', new Uint8BufferAttribute(this.bones, 4))
      geometry.setAttribute('skinWeight', new Uint8BufferAttribute(this.weights, 4, true))
    }
    geometry.setIndex(this.indices)
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    return geometry
  }
}
