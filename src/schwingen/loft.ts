import { BufferGeometry, Color, Float32BufferAttribute } from 'three'

export type Vec = [x: number, y: number, z: number]
type Ring = [z: number, y: number, width: number, height: number, color: number]
type Paint = (base: number, up: number, section: number) => number

/** Indexed longitudinal sections in metres. +Z points towards the bill. */
export class Loft {
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private tint = new Color()
  transform?: (point: Vec) => Vec

  vertex(point: Vec, color: number) {
    const [x, y, z] = this.transform ? this.transform(point) : point
    this.positions.push(x, y, z)
    this.tint.setHex(color).toArray(this.colors, this.colors.length)
    return this.positions.length / 3 - 1
  }

  strip(a: number[], b: number[], close = false) {
    for (let i = 0; i < a.length - (close ? 0 : 1); i++) {
      const j = (i + 1) % a.length
      if (a[i] !== a[j]) this.indices.push(a[i], a[j], b[i])
      if (b[i] !== b[j]) this.indices.push(b[i], a[j], b[j])
    }
  }

  body(rings: Ring[], sides: number, paint?: Paint, x = 0) {
    let last: number[] | undefined
    for (const [i, [z, y, width, height, base]] of rings.entries()) {
      const row: number[] = []
      for (let j = 0; j < sides; j++) {
        if (j && !width && !height) {
          row.push(row[0])
          continue
        }
        const a = (2 * Math.PI * j) / sides
        const up = Math.sin(a)
        row.push(
          this.vertex([x + width * Math.cos(a), y + height * up, z], paint ? paint(base, up, i) : base),
        )
      }
      if (last) this.strip(last, row, true)
      last = row
    }
  }

  eye(x: number, y: number, z: number, r: number, rim: number) {
    for (const side of [-1, 1]) {
      this.body(
        [
          [z - r, y, 0, 0, rim],
          [z - 0.68 * r, y, 0.42 * r, 0.74 * r, rim],
          [z, y, 0.68 * r, r, 0x151713],
          [z + 0.68 * r, y, 0.42 * r, 0.74 * r, rim],
          [z + r, y, 0, 0, rim],
        ],
        8,
        undefined,
        side * x,
      )
    }
  }

  geometry() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geometry.setIndex(this.indices)
    geometry.computeVertexNormals()
    return geometry
  }
}
