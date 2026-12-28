import type { Mesh } from 'three'
import type { XYZ } from '../../src/world/path'

type Corner = [x: number, y: number, depth: number]

/** Tiny depth buffer for numeric checks of what the rider can see. Runs on
 * the CPU in a fraction of a second, without a browser or a GPU. */
export class Raster {
  readonly depth: Float32Array
  readonly id: Uint8Array
  readonly rgb: Float32Array
  private axes: number[][]
  private k: number

  constructor(
    readonly width: number,
    readonly height: number,
    private camera: { eye: XYZ; target: XYZ; fov: number },
  ) {
    this.depth = new Float32Array(width * height).fill(Infinity)
    this.id = new Uint8Array(width * height)
    this.rgb = new Float32Array(width * height * 3)
    const { eye, target, fov } = camera
    const f = [target.x - eye.x, target.y - eye.y, target.z - eye.z]
    const n = Math.hypot(...f)
    const [a, b, c] = f.map((v) => v / n)
    const m = Math.hypot(a, c)
    const r = [-c / m, 0, a / m]
    this.axes = [r, [-r[2] * b, r[2] * a - r[0] * c, r[0] * b], [a, b, c]]
    this.k = height / 2 / Math.tan((fov * Math.PI) / 360)
  }

  triangle(points: XYZ[], id: number, colour: readonly number[] = [0, 0, 0]) {
    const { eye } = this.camera
    const view = points.map((p) =>
      this.axes.map((a) => (p.x - eye.x) * a[0] + (p.y - eye.y) * a[1] + (p.z - eye.z) * a[2]),
    )
    const near = 0.15
    const ring: number[][] = []
    for (let i = 0; i < 3; i++) {
      const a = view[i],
        b = view[(i + 1) % 3]
      if (a[2] >= near) ring.push(a)
      if (a[2] >= near !== b[2] >= near) {
        const t = (near - a[2]) / (b[2] - a[2])
        ring.push(a.map((v, j) => v + (b[j] - v) * t))
      }
    }
    const screen = ring.map<Corner>(([x, y, z]) => [
      this.width / 2 + (x * this.k) / z,
      this.height / 2 - (y * this.k) / z,
      1 / z,
    ])
    for (let i = 2; i < screen.length; i++) this.fill(screen[0], screen[i - 1], screen[i], id, colour)
  }

  private fill(a: Corner, b: Corner, c: Corner, id: number, colour: readonly number[]) {
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if (!area) return
    const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5)),
      x1 = Math.min(this.width - 1, Math.floor(Math.max(a[0], b[0], c[0]) - 0.5))
    const y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)),
      y1 = Math.min(this.height - 1, Math.floor(Math.max(a[1], b[1], c[1]) - 0.5))
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5,
          py = y + 0.5
        const v = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / area
        const w = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / area
        if (v < 0 || w < 0 || v + w > 1) continue
        const z = 1 / (a[2] * (1 - v - w) + b[2] * v + c[2] * w)
        const i = y * this.width + x
        if (z >= this.depth[i]) continue
        this.depth[i] = z
        this.id[i] = id
        this.rgb.set(colour, i * 3)
      }
  }

  mesh(mesh: Mesh, id: number) {
    for (const { points, rgb } of triangles(mesh)) this.triangle(points, id, rgb)
  }

  share(...ids: number[]) {
    return this.id.reduce((n, v) => n + Number(ids.includes(v)), 0) / this.id.length
  }
}

/** Vertex colours under one sun, enough to judge masses and overlaps. */
export function shade([a, b, c]: XYZ[]) {
  const nx = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y),
    ny = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z),
    nz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  return 0.45 + (0.55 * Math.abs(0.35 * nx + 0.83 * ny + 0.43 * nz)) / (Math.hypot(nx, ny, nz) || 1)
}

export function* triangles(mesh: Mesh) {
  const { position, color } = mesh.geometry.attributes
  const index = mesh.geometry.index!
  for (let i = 0; i < index.count; i += 3) {
    const v = [0, 1, 2].map((j) => index.getX(i + j))
    const points = v.map((k) => ({ x: position.getX(k), y: position.getY(k), z: position.getZ(k) }))
    const lit = shade(points)
    const rgb = color
      ? [color.getX(v[0]) * lit, color.getY(v[0]) * lit, color.getZ(v[0]) * lit]
      : [lit, lit, lit]
    yield { points, rgb }
  }
}

/** Highest triangle of a mesh above each point of a horizontal grid. */
export function plan(mesh: Mesh, step: number) {
  const heights = new Map<string, number>()
  for (const {
    points: [a, b, c],
  } of triangles(mesh)) {
    const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)
    if (Math.abs(area) < 1e-9) continue
    for (let i = Math.ceil(Math.min(a.x, b.x, c.x) / step); i * step <= Math.max(a.x, b.x, c.x); i++)
      for (let j = Math.ceil(Math.min(a.z, b.z, c.z) / step); j * step <= Math.max(a.z, b.z, c.z); j++) {
        const x = i * step,
          z = j * step
        const v = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area
        const w = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area
        if (v < 0 || w < 0 || v + w > 1) continue
        const y = a.y + (b.y - a.y) * v + (c.y - a.y) * w
        const key = i + ',' + j
        heights.set(key, Math.max(heights.get(key) ?? -Infinity, y))
      }
  }
  return Array.from(heights, ([key, y]) => {
    const [i, j] = key.split(',').map(Number)
    return { x: i * step, y, z: j * step }
  })
}
