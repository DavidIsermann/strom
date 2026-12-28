import { BufferAttribute, BufferGeometry, Mesh, type Color, type Material } from 'three'

export type Ground = (x: number, z: number) => number

// The course progresses south-east throughout the bend. Bin *triangles*,
// not objects, along that axis. Both sides share one contiguous draw range.
const along = (x: number, z: number) => 0.8 * x + 0.6 * z
const step = 16

export class Batch {
  // Keep the CPU staging area small. These arrays become the actual GPU
  // attributes. The size estimates only avoid growth during a normal build.
  private positions: Float32Array
  private normals: Int8Array
  private colors: Uint8Array
  private uv: Uint16Array | Float32Array
  private length = 0

  constructor(
    private cards: boolean,
    vertices: number,
  ) {
    this.positions = new Float32Array(3 * vertices)
    this.normals = new Int8Array(3 * vertices)
    this.colors = new Uint8Array(3 * vertices)
    this.uv = cards ? new Uint16Array(3 * vertices) : new Float32Array(3 * vertices)
  }
  private grow() {
    const n = this.length * 2
    const positions = new Float32Array(n),
      normals = new Int8Array(n),
      colors = new Uint8Array(n)
    const uv = this.cards ? new Uint16Array(n) : new Float32Array(n)
    positions.set(this.positions)
    normals.set(this.normals)
    colors.set(this.colors)
    uv.set(this.uv)
    this.positions = positions
    this.normals = normals
    this.colors = colors
    this.uv = uv
  }
  private bins = new Map<number, number[]>()
  private extent = 0

  vertex(
    x: number,
    y: number,
    z: number,
    tint: Color,
    light: number,
    u = 0,
    v = 0,
    kind = 0,
    nx = 0,
    ny = 1,
    nz = 0,
  ) {
    const i = this.length
    if (i === this.positions.length) this.grow()
    this.length += 3
    this.positions[i] = x
    this.positions[i + 1] = y
    this.positions[i + 2] = z
    const k = 127 / (Math.hypot(nx, ny, nz) || 1)
    this.normals[i] = Math.round(k * nx)
    this.normals[i + 1] = Math.round(k * ny)
    this.normals[i + 2] = Math.round(k * nz)
    light *= 255
    this.colors[i] = Math.min(255, tint.r * light)
    this.colors[i + 1] = Math.min(255, tint.g * light)
    this.colors[i + 2] = Math.min(255, tint.b * light)
    this.uv[i] = this.cards ? Math.round(u * 65535) : u
    this.uv[i + 1] = this.cards ? Math.round(v * 65535) : v
    this.uv[i + 2] = this.cards ? Math.round(kind * 32767) : kind
    return i / 3
  }

  face(a: number, b: number, c: number, d?: number) {
    const p = this.positions
    const t = along(p[3 * a], p[3 * a + 2])
    const key = Math.floor(t / step)
    let bin = this.bins.get(key)
    if (!bin) this.bins.set(key, (bin = []))
    bin.push(a, b, c)
    if (d !== undefined) bin.push(a, c, d)
    for (const id of [b, c, d ?? a])
      this.extent = Math.max(this.extent, Math.abs(t - along(p[3 * id], p[3 * id + 2])))
  }

  build(name: string, material: Material, reach: number, shadows = false) {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(this.positions.subarray(0, this.length), 3))
    geo.setAttribute('normal', new BufferAttribute(this.normals.subarray(0, this.length), 3, true))
    geo.setAttribute('color', new BufferAttribute(this.colors.subarray(0, this.length), 3, true))
    geo.setAttribute('grain', new BufferAttribute(this.uv.subarray(0, this.length), 3, this.cards))
    const keys = [...this.bins.keys()].sort((a, b) => a - b)
    const offsets = [0]
    const acrossMin: number[] = [],
      acrossMax: number[] = []
    let count = 0
    for (const bin of this.bins.values()) count += bin.length
    const indices = this.length / 3 > 65535 ? new Uint32Array(count) : new Uint16Array(count)
    let cursor = 0
    for (let i = keys[0]; i <= keys[keys.length - 1]; i++) {
      const bin = this.bins.get(i)
      let min = Infinity,
        max = -Infinity
      if (bin)
        for (const n of bin) {
          const cross = 0.6 * this.positions[3 * n] - 0.8 * this.positions[3 * n + 2]
          min = Math.min(min, cross)
          max = Math.max(max, cross)
          indices[cursor++] = n
        }
      acrossMin.push(min)
      acrossMax.push(max)
      offsets.push(cursor)
    }
    geo.setIndex(new BufferAttribute(indices, 1))
    geo.computeBoundingSphere()
    const mesh = new Mesh(geo, material)
    mesh.matrixAutoUpdate = false
    mesh.receiveShadow = true
    mesh.name = name
    const margin = reach + this.extent + 1
    const first = keys[0] ?? 0
    const cell = (t: number) => Math.floor(t / step) - first
    return {
      mesh,
      select(x: number, z: number) {
        const t = along(x, z),
          cross = 0.6 * x - 0.8 * z
        let start = Math.max(0, cell(t - margin)),
          end = Math.min(acrossMin.length - 1, cell(t + margin))
        // The course also visits the opposite shore. Reject remote bins
        // in the transverse direction before submitting a single draw.
        while (start <= end && (cross + margin < acrossMin[start] || cross - margin > acrossMax[start]))
          start++
        while (start <= end && (cross + margin < acrossMin[end] || cross - margin > acrossMax[end]))
          end--
        mesh.visible = start <= end
        if (mesh.visible) {
          geo.setDrawRange(offsets[start], offsets[end + 1] - offsets[start])
          mesh.castShadow = shadows && start <= cell(t + 65) && end >= cell(t - 65)
        }
        return mesh.visible
      },
    }
  }
}
