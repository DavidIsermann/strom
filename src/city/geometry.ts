import { BufferGeometry, Color, Float32BufferAttribute, ShapeUtils, Uint8BufferAttribute, Vector2 } from 'three'
import type { Point, Roof } from './site'
import type { Patch } from './shadows'

const colors = (hex: number[]) => hex.map(c => new Color(c))
const stucco = colors([0xe5d3b6, 0xb9c2b9, 0xd7b491, 0xe9e3d8, 0xce9b79, 0xe7d9bb, 0xc3b7ab, 0xd9c298])
const brick = colors([0x995344, 0xb06951, 0x844635, 0xa6644b, 0x865347])
const residential = colors([0xd6d0bc, 0xb5b6b0, 0xdac6a7, 0xdfdad0, 0xb9a894])
const offices = colors([0xa9afb0, 0xa39b8d, 0xe0d5c3, 0xc7c9c4, 0x879395])
const glass = colors([0x557180, 0x68828c, 0x50636b, 0x7d9499, 0x5c737d])
const waterfront = colors([0xd3ccc2, 0xddd2bb, 0xb76f50, 0xe6e1d8, 0xbab8a2, 0x9caea8, 0xc49774, 0xe6d9cd, 0xb68b71, 0xcfad7f, 0xadb4bc])
const palettes = [stucco, brick, residential, offices, glass, waterfront]
const tile = colors([0x635659, 0x874c3b, 0x6a6363, 0x474e57, 0x774f40, 0x58595a, 0x51555c])
const gravel = colors([0x88867f, 0x777b79, 0x95948b, 0x72787a])
const trim = new Color(0xe4d8c3)
const slate = new Color(0x50545c)
const iron = new Color(0x404444)
const canvas = colors([0x86342c, 0x285454, 0x9b443a, 0xb17a3e, 0x41494b])

type Edge = { a: Point; b: Point; length: number; dx: number; dz: number }
type Surface = { color: Color; kind: number; seed: number; floors: number; columns: number }
const solid = (color: Color): Surface => ({ color, kind: -2, seed: 0, floors: 0, columns: 0 })

// Matching ridge edges have opposite directions. Only the remaining edges need walls.
function boundary(roofs: Roof[]) {
  const edges = new Map<string, Edge>()
  for (const { outside, holes } of roofs) {
    for (const ring of [outside, ...holes]) {
      let a = ring[ring.length - 1]
      for (const b of ring) {
        const length = Math.hypot(b.x - a.x, b.z - a.z)
        if (length && !edges.delete(`${b.x},${b.z}/${a.x},${a.z}`)) {
          edges.set(`${a.x},${a.z}/${b.x},${b.z}`, {
            a, b, length, dx: (b.x - a.x) / length, dz: (b.z - a.z) / length,
          })
        }
        a = b
      }
    }
  }
  return [...edges.values()]
}

// A ridge can split one street façade into two walls. Continue the window grid across it.
function extraWidth(edge: Edge, edges: Edge[], forward: boolean) {
  let width = 0
  let end = forward ? edge.b : edge.a
  for (let i = 0; i < 10; i++) {
    const next = edges.find(other => {
      const start = forward ? other.a : other.b
      return start.x === end.x && start.z === end.z && edge.dx * other.dx + edge.dz * other.dz > 0.996
    })
    if (!next) break
    width += next.length
    end = forward ? next.b : next.a
  }
  return width
}

export class TileGeometry {
  readonly fronts: number[] = []
  private positions: number[] = []
  private colors: number[] = []
  private uv: number[] = []
  private attributes: number[] = []
  private light: number[] = []
  private skyline: number[] = []
  private patches: { patch: Patch; offset: number; base: number }[] = []
  private indices: number[] = []
  private details: number[] = []

  private vertex(x: number, y: number, z: number, u: number, v: number, s: Surface, roof = s.floors) {
    this.skyline.push(roof)
    this.positions.push(x, y, z)
    this.colors.push(Math.round(s.color.r * 255), Math.round(s.color.g * 255), Math.round(s.color.b * 255))
    this.uv.push(u, v)
    this.attributes.push(s.kind, s.seed, s.floors, s.columns)
  }

  private roof({ outside, holes }: Roof, base: number, surface: Surface) {
    const start = this.positions.length / 3
    const contour = (ring: Point[]) => ring.map(({ x, z, y }) => {
      this.vertex(x, base + y, z, x, z, surface)
      return new Vector2(x, z)
    })
    // Earcut returns counterclockwise triangles in x,z. Reverse for a +Y normal.
    const triangles = ShapeUtils.triangulateShape(contour(outside), holes.map(contour))
    for (const [a, b, c] of triangles) this.indices.push(start + a, start + c, start + b)
  }

  add(
    row: number[], roofs: Roof[], base: number, light?: string, shadows?: Patch[],
    river?: { wall: number; roof: number },
  ) {
    const offset = this.positions.length / 3
    const [x, z, kind, seed, height] = row
    const palette = palettes[kind]
    const modern = kind === 3 || kind === 4
    const eaves = Math.abs(height) / 10
    const floors = Math.max(1, Math.round(eaves / (modern ? 3.65 : kind === 5 ? 3.95 : 3.35)))
    const storey = eaves / floors
    // Distinctive curtain walls on the Rhine and at the tip of the Medienhafen.
    let finish = kind
    if (kind === 4) {
      if (Math.hypot(x + 1369, z - 1667) < 12) finish = 7 // Colorium
      if (Math.hypot(x + 121, z - 1052) < 10) finish = 8 // Mannesmann
      if (Math.hypot(x + 1200, z - 1481) < 47) finish = 9 // Hafenspitze
    }
    const wall = { kind: finish, seed, floors, columns: 0, color: river ? new Color(river.wall) : palette[seed % palette.length] }
    const roofsPalette = height < 0 && !modern ? tile : gravel
    const cap = { ...wall, kind: -1, color: river ? new Color(river.roof) : roofsPalette[seed % roofsPalette.length] }
    for (const roof of roofs) this.roof(roof, base, cap)

    const edges = boundary(roofs)
    const bay = finish === 8 ? 1.53 : (kind === 4 ? 1.65 : kind === 3 ? 2.25 : kind === 5 ? 3.05 : 2.85) + seed % 9 * 0.055
    for (const edge of edges) {
      const { a, b, length, dz } = edge
      const left = extraWidth(edge, edges, false)
      const width = left + length + extraWidth(edge, edges, true)
      wall.columns = width < (modern ? 1.1 : 1.85) ? 0 : Math.max(1, Math.round(width / bay))
      const u0 = left * wall.columns / width
      const u1 = (left + length) * wall.columns / width
      const k = this.positions.length / 3
      const topA = a.y / storey, topB = b.y / storey
      // Extend the plinth underground so changes in terrain don't leave daylight below walls.
      this.vertex(a.x, -1, a.z, u0, (-1 - base) / storey, wall, topA)
      this.vertex(b.x, -1, b.z, u1, (-1 - base) / storey, wall, topB)
      this.vertex(b.x, base + b.y, b.z, u1, topB, wall, topB)
      this.vertex(a.x, base + a.y, a.z, u0, topA, wall, topA)
      this.indices.push(k, k + 1, k + 2, k, k + 2, k + 3)

      const waterfront = kind === 5 || (x > -170 && x < 125 && z > 40 && z < 925)
      const facing = x < -420 ? dz < -0.5 : dz > 0.5
      if (waterfront && facing && length > 4 && floors >= 3) {
        this.fronts.push(k)
        this.dress(edge, wall, base, storey, height < 0)
      }
    }
    const count = this.positions.length / 3 - offset
    if (shadows && light?.length === count) {
      for (const patch of shadows) this.patches.push({ patch, offset, base })
    }
    for (let i = 0; i < count; i++) {
      const visibility = light?.length === count ? (light.charCodeAt(i) - 48) / 63 : 1
      this.light.push(Math.round(visibility * 255))
    }
  }

  // Local coordinates run along the façade, upwards, and out towards the promenade.
  private dress(edge: Edge, wall: Surface, base: number, storey: number, pitched: boolean) {
    const { a, b, dx, dz, length } = edge
    const { seed, floors } = wall
    const h = Math.min(a.y, b.y, storey * floors)
    type Local = [number, number, number]
    const face = (s: Surface, ...points: Local[]) => {
      const start = this.positions.length / 3
      points.forEach(([u, v, d], i) => {
        this.vertex(a.x + dx * u - dz * d, base + v, a.z + dz * u + dx * d,
          i === 1 || i === 2 ? s.columns : 0, i < 2 ? 0 : s.floors, s)
      })
      this.details.push(start, start + 1, start + 2)
      if (points.length === 4) this.details.push(start, start + 2, start + 3)
    }
    const ledge = (l: number, r: number, y: number, depth: number, thickness: number) => {
      face(solid(trim), [l, y, depth], [r, y, depth], [r, y + thickness, depth], [l, y + thickness, depth])
      face(solid(slate), [l, y, 0], [r, y, 0], [r, y, depth], [l, y, depth])
      face(solid(trim), [l, y + thickness, depth], [r, y + thickness, depth], [r, y + thickness, 0], [l, y + thickness, 0])
    }
    ledge(0, length, h - 0.35, 0.42, 0.24)
    ledge(0, length, storey - 0.1, 0.28, 0.17)
    const street = wall.kind === 5 && (a.x < -420 || a.x < 100 && a.z < 905)
    const hasBay = length > 6 && length < 20 && seed % 3 !== 1 && Math.abs(a.y - b.y) < 1.7
    if (street && length > 6) {
      // Stone pilasters, a rebated top moulding and a gutter.
      for (const u of [0.26, length - 0.26]) {
        face(solid(trim), [u - 0.13, 0, 0.13], [u + 0.13, 0, 0.13], [u + 0.13, h, 0.13], [u - 0.13, h, 0.13])
        face(solid(wall.color), [u + 0.13, 0, 0.13], [u + 0.13, 0, 0], [u + 0.13, h, 0], [u + 0.13, h, 0.13])
      }
      face(solid(slate), [0, h - 0.12, 0.44], [length, h - 0.12, 0.44], [length, h, 0.44], [0, h, 0.44])
      ledge(0, length, h - 0.61, 0.21, 0.10)
    }
    if (hasBay) {
      // Projecting central bay with a small slate gable.
      const mid = length * 0.5, half = Math.min(2.6, length * 0.23)
      const l = mid - half, r = mid + half, depth = 0.78
      const bottom = storey, top = h + 0.8, peak = top + half * 0.94
      face({ ...wall, kind: 6, columns: 2, floors: floors - 1 },
        [l, bottom, depth], [r, bottom, depth], [r, top, depth], [l, top, depth])
      face(solid(wall.color), [l, bottom, 0], [l, bottom, depth], [l, top, depth], [l, top, 0])
      face(solid(wall.color), [r, bottom, depth], [r, bottom, 0], [r, top, 0], [r, top, depth])
      face(solid(wall.color), [l, top, depth], [r, top, depth], [mid, peak, depth])
      face(solid(slate), [l, top, 1], [mid, peak, 1], [mid, peak, -2.7], [l, top, -2.7])
      face(solid(slate), [mid, peak, 1], [r, top, 1], [r, top, -2.7], [mid, peak, -2.7])
      ledge(l - 0.1, r + 0.1, bottom - 0.18, 1, 0.2)
      ledge(l - 0.1, r + 0.1, top - 0.18, 1, 0.2)
      // Gable surrounds have a projecting drip edge on both slopes.
      face(solid(trim), [l, top, 1], [mid, peak, 1], [mid, peak + 0.14, 1], [l, top + 0.14, 1])
      face(solid(trim), [mid, peak, 1], [r, top, 1], [r, top + 0.14, 1], [mid, peak + 0.14, 1])
      for (let i = 2; i < floors; i++) {
        ledge(l, r, bottom + (top - bottom) * (i - 1) / (floors - 1), 0.91, 0.095)
      }
    }
    if (street && length > 6.2 && length < 22 && seed % 5 !== 3) {
      // Iron balcony rails are opaque geometry, including the opening between bars.
      const level = seed % 2 && floors >= 4 ? 2 : 1
      const y = level * storey + 0.22
      const half = Math.min(2.65, length * 0.29)
      const l = length / 2 - half, r = length / 2 + half
      const depth = hasBay ? 1.72 : 1.14
      ledge(l - 0.07, r + 0.07, y - 0.18, depth + 0.07, 0.21)
      const metal = solid(iron)
      const bars = Math.ceil(half * 6.2)
      for (let i = 0; i <= bars; i++) {
        const u = l + i * (r - l) / bars
        const radius = i % 4 === 0 ? 0.043 : 0.022
        face(metal, [u - radius, y, depth], [u + radius, y, depth], [u + radius, y + 1, depth], [u - radius, y + 1, depth])
      }
      for (const t of [y + 0.18, y + 0.94]) {
        face(metal, [l, t, depth], [r, t, depth], [r, t + 0.07, depth], [l, t + 0.07, depth])
        face(metal, [l, t, 0], [l, t, depth], [l, t + 0.07, depth], [l, t + 0.07, 0])
        face(metal, [r, t, depth], [r, t, 0], [r, t + 0.07, 0], [r, t + 0.07, depth])
      }
    }
    if (street && pitched && length > 7 && Math.abs(a.y - b.y) < 0.8 && Math.abs(h - a.y) < 0.7) {
      // Recessed dormers have slate cheeks that return into the pitched roof.
      const dormers = Math.min(6, Math.floor(length / 3.2))
      for (let i = 0; i < dormers; i++) {
        const centre = length * (i + 0.5) / dormers
        if (hasBay && Math.abs(centre - length * 0.5) < 3.4) continue
        const l = centre - 0.77, r = centre + 0.77, bottom = h + 0.14, top = h + 2.56
        const front = -0.48
        face({ ...wall, kind: 6, columns: 1, floors: 1, color: slate },
          [l, bottom, front], [r, bottom, front], [r, top, front], [l, top, front])
        face(solid(slate), [l, bottom, front], [l, top, front], [l, top, -3.1])
        face(solid(slate), [r, bottom, front], [r, top, -3.1], [r, top, front])
        face(solid(slate), [l - 0.14, top, -0.29], [r + 0.14, top, -0.29], [r + 0.14, top, -3.1], [l - 0.14, top, -3.1])
        face(solid(trim), [l - 0.11, top, -0.29], [r + 0.11, top, -0.29], [r + 0.11, top + 0.11, -0.29], [l - 0.11, top + 0.11, -0.29])
      }
    }
    if (seed % 4 !== 0 && a.x > -180 && a.z > 170 && a.z < 805) {
      const fabric = { ...solid(canvas[seed % canvas.length]), kind: -3, columns: 12, floors: 1, seed }
      const y = storey * 0.85
      const count = Math.ceil(length / 6)
      for (let i = 0; i < count; i++) {
        const l = length * i / count + 0.28, r = length * (i + 1) / count - 0.28
        face(fabric, [l, y - 0.65, 1.9], [r, y - 0.65, 1.9], [r, y, 0], [l, y, 0])
        face(fabric, [l, y - 0.86, 1.9], [r, y - 0.86, 1.9], [r, y - 0.65, 1.9], [l, y - 0.65, 1.9])
      }
    }
  }

  finish() {
    const geometry = new BufferGeometry()
    // Texture coordinates follow wall height even where a gable cuts across the quad.
    // The light bake uses a 6 m plinth. Undo the per-building elevation adjustment.
    const uv = new Float32Array(this.positions.length / 3 * 2)
    for (const { patch, offset, base } of this.patches) {
      const first = patch.vertex + offset
      const height = (i: number) => this.positions[3 * (first + i) + 1] + 6 - base
      const scale = patch.height / Math.max(height(2), height(3))
      for (let i = 0; i < 4; i++) {
        uv[2 * (first + i)] = i === 1 || i === 2 ? patch.right : patch.left
        uv[2 * (first + i) + 1] = patch.bottom + scale * height(i)
      }
    }
    geometry.setAttribute('frontUV', new Float32BufferAttribute(uv, 2))
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new Uint8BufferAttribute(this.colors, 3, true))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    geometry.setAttribute('facade', new Float32BufferAttribute(this.attributes, 4))
    geometry.setAttribute('skyAccess', new Uint8BufferAttribute(this.light, 1, true))
    geometry.setAttribute('roofLine', new Float32BufferAttribute(this.skyline, 1))
    geometry.setIndex(this.indices.concat(this.details))
    geometry.computeVertexNormals()
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    return { geometry, coreCount: this.indices.length }
  }
}
