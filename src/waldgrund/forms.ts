import { Float32BufferAttribute, InstancedBufferGeometry } from 'three'

class Form {
  positions: number[] = []
  normals: number[] = []
  tints: number[] = []
  uv: number[] = []
  detail: number[] = []
  index: number[] = []
  // XZ are fractions of footprint radius. Y is a fraction of height.
  point(
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    pair: number,
    light: number,
    bend: number,
  ) {
    this.positions.push(x, y, z)
    this.normals.push(x * 0.79, 1, z * 0.79)
    this.tints.push(light, light, light)
    this.uv.push(u, v)
    this.detail.push(pair, bend)
  }
  strip(start: number, count: number) {
    for (let i = 0; i < count - 1; i++) {
      const n = start + i * 2
      this.index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
    }
  }
  build() {
    const geo = new InstancedBufferGeometry()
    geo.setIndex(this.index)
    geo.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('normal', new Float32BufferAttribute(this.normals, 3))
    geo.setAttribute('color', new Float32BufferAttribute(this.tints, 3))
    geo.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    geo.setAttribute('detail', new Float32BufferAttribute(this.detail, 2))
    return geo
  }
}

/** Two dissimilar sweeps with separated roots and different inclinations. */
export function herbs() {
  const shape = new Form()
  for (let j = 0; j < 2; j++) {
    for (const t of [0, 1])
      for (const sign of [-1, 1]) {
        const across = sign * (0.43 + t * 0.44)
        const lean = j ? 0.106 + t * 0.263 : -0.084 - t * 0.205
        const height = j ? 1.15 + 0.09 * sign : 0.96 - 0.13 * sign
        shape.point(
          j ? 0.937 * lean + 0.348 * across : across,
          t * height - 0.09,
          j ? 0.937 * across - 0.348 * lean : lean,
          (sign + 1) * 0.5,
          t,
          j,
          1,
          t,
        )
      }
    shape.strip(4 * j, 2)
  }
  return shape.build()
}

/** Each tapered blade unfurls from the same buried crown. Outer blades
 * turn down, while the younger inner shoots point towards the light. */
export function fern() {
  const shape = new Form()
  for (let j = 0; j < 7; j++) {
    const angle = j * 2.39996
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const upright = j / 6
    const first = shape.positions.length / 3
    for (const t of [0, 0.34, 0.69, 1]) {
      const radial = (0.95 - 0.64 * upright) * t ** 1.5
      const height = t * (1.97 - 1.68 * t + upright * (0.92 * t - 0.18)) - 0.09
      for (const sign of [-1, 1]) {
        const w = sign * (0.126 + 0.17 * Math.sin(Math.PI * t)) * (1 - 0.37 * upright)
        const twist = sign * t * ((j % 3) - 1) * 0.061
        const local = w + 0.064 * Math.sin(t * 5 + angle) * t
        shape.point(
          c * radial - s * local,
          height + twist,
          s * radial + c * local,
          (sign + 1) * 0.5,
          t * 2,
          j % 2,
          (0.29 + 0.93 * Math.sqrt(t)) * (0.84 + 0.28 * upright + 0.085 * sign),
          t * 0.73,
        )
      }
    }
    shape.strip(first, 4)
  }
  return shape.build()
}

export function litter() {
  const shape = new Form()
  // Fold each leaf along its midrib. Some drifts have a forked twig
  // with a lighter ridge, independent of leaf tint and wind.
  for (const [x, z, angle, scale] of [
    [-0.5, 0.1, 1.3, 1],
    [0.25, 0.36, -0.17, 0.77],
    [0.36, -0.48, 2.4, 0.86],
  ]) {
    const first = shape.positions.length / 3
    const c = Math.cos(angle),
      s = Math.sin(angle)
    for (const a of [-1, 0, 1])
      for (const b of [-1, 1]) {
        const u = a * 0.184 * scale,
          v = b * 0.29 * scale
        shape.point(
          x + c * u - s * v,
          0.021 + 0.039 * a * a + b * 0.015,
          z + s * u + c * v,
          0.5 + 0.5 * a,
          0.5 + 0.5 * b,
          scale === 1 ? 1 : 0,
          0.89 + 0.18 * a,
          0,
        )
      }
    shape.strip(first, 3)
  }
  // Three low triangular ridges, twelve triangles in all.
  for (const [ax, az, bx, bz, w] of [
    [-0.86, 0.26, -0.04, -0.16, 0.045],
    [-0.04, -0.16, 0.83, -0.35, 0.035],
    [-0.04, -0.16, 0.45, 0.18, 0.029],
  ]) {
    const first = shape.positions.length / 3
    for (const a of [-1, 0, 1])
      for (const t of [0, 1]) {
        const d = a * w * (1 - 0.41 * t)
        shape.point(
          ax + (bx - ax) * t - (bz - az) * d,
          0.075 - 0.071 * a * a,
          az + (bz - az) * t + (bx - ax) * d,
          0,
          0,
          -1,
          a === 0 ? 1 : 0.38,
          0,
        )
      }
    shape.strip(first, 3)
  }
  return shape.build()
}

export function contact() {
  const geo = new InstancedBufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3))
  geo.setIndex([0, 1, 2, 0, 2, 3])
  return geo
}
