import { BufferGeometry, Float32BufferAttribute } from 'three'
import type { Circuit } from '../world/course'
import { clamp, mix, offset, type XYZ } from '../world/path'
import type { Ground, Mast, Shelter, Walk } from './sites'

// Beds of the shared forest path shader, see waldsaum/tracks.ts.
const grit = 4,
  tar = 6,
  worn = 12

/** Asphalt footpath, gravelled landing and trodden verge in one draw call. */
export class Apron {
  private xyz: number[] = []
  private trail: number[] = []
  private index: number[] = []

  private grid(columns: number, rows: number, at: (i: number, j: number) => [XYZ, number[]]) {
    const start = this.xyz.length / 3
    for (let i = 0; i <= columns; i++)
      for (let j = 0; j <= rows; j++) {
        const [p, trail] = at(i / columns, j / rows)
        this.xyz.push(p.x, p.y, p.z)
        this.trail.push(...trail)
        if (!i || !j) continue
        const k = start + i * (rows + 1) + j
        this.index.push(k - rows - 2, k, k - 1, k - rows - 2, k - rows - 1, k)
      }
  }

  /** Both ends feather into the forest floor. The survey continues beyond. */
  walk(course: Circuit, ground: Ground, { from, to, centre, width }: Walk) {
    const length = to - from
    this.grid(Math.ceil(length / 0.65), 4, (i, j) => {
      const u = (0.5 - j) * (width + 0.5)
      const d = i * length
      const p = offset(course.at(from + d), centre + u)
      p.y = ground(p.x, p.z) + 0.052 - (j % 1 ? 0 : 0.055)
      const fade = clamp(1 - Math.min(d, length - d) / 5, 0, 0.99)
      return [p, [u, d, width / 2, tar + fade]]
    })
  }

  /** A landing from the verge or footpath up to the edge of the slab. */
  landing(ground: Ground, top: number, { x, z, ride, side, length, depth }: Shelter, reach: number) {
    const c = Math.cos(ride) * -side,
      s = Math.sin(ride) * -side
    const wide = length + 1.4
    this.grid(Math.ceil(wide / 0.6), 4, (i, j) => {
      const u = wide * (i - 0.5),
        v = depth / 2 + reach * (1 - j)
      const px = x + u * c - v * s,
        pz = z + u * s + v * c
      const y = Math.max(
        ground(px, pz) + 0.03,
        mix(ground(px, pz) + 0.044, top - 0.012, j * j * (3 - 2 * j)),
      )
      const fade = clamp(1 - (wide / 2 - Math.abs(u)) / 0.9, 0, 0.99)
      return [{ x: px, y, z: pz }, [0.3 + (0.5 - j) * 0.6, u, 0.75, grit + fade]]
    })
  }

  /** Bare soil where passengers step from the verge to the door. */
  verge(ground: Ground, { x, z, ride }: Mast, side: number, length: number, width: number) {
    const c = Math.cos(ride),
      s = Math.sin(ride)
    this.grid(10, 4, (i, j) => {
      const u = 2 * i - 1,
        v = 1 - 2 * j
      const a = (u * length) / 2,
        r = side * 0.3 + (v * width) / 2
      const px = x + a * c - r * s,
        pz = z + a * s + r * c
      return [{ x: px, y: ground(px, pz) + 0.028, z: pz }, [u, v, 1, worn]]
    })
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.xyz, 3))
    geometry.setAttribute('trail', new Float32BufferAttribute(this.trail, 4))
    geometry.setIndex(this.index)
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    return geometry
  }
}
