import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  Uint8BufferAttribute,
  Uint16BufferAttribute,
  Vector3,
  type Material,
} from 'three'
import { amber } from '../riverlife/beacons'
import { lightTile, type Fixture } from './lighting'
import { Tile, columns, rows, inset } from './paint'

export type Vec = [x: number, y: number, z: number]
export type Plan = [x: number, z: number]
export type Ground = (x: number, z: number) => number
export type Detail = 0 | 1 | 2 | 3
export const white = 0xffffff
const ranges = [1850, 765, 310, 122]

// Static tiles share a material. Each index buffer starts with the skyline and
// ends with the street furniture. Changing LOD only changes the draw range.
class Batch {
  positions: number[] = []
  colors: number[] = []
  windows: number[] = []
  uv: number[] = []
  /** First vertex of a leaf spray and the normal its four corners share. */
  sprays: [number, Vec][] = []
  indices: number[][] = [[], [], [], []]
  constructor(
    readonly x: number,
    readonly z: number,
  ) {}

  finish(material: Material, fixtures: Fixture[]) {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new Uint8BufferAttribute(this.colors, 3, true))
    geometry.setAttribute('uv', new Uint16BufferAttribute(this.uv, 2, true))
    geometry.setIndex(this.indices.flat())
    geometry.computeVertexNormals()
    for (const [first, n] of this.sprays)
      for (let i = 0; i < 4; i++) geometry.attributes.normal.setXYZ(first + i, ...n)
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    lightTile(geometry, this.x, this.z, this.windows, fixtures)
    const { min, max } = geometry.boundingBox!
    const mesh = new Mesh(geometry, material)
    mesh.position.set(this.x, 0, this.z)
    mesh.matrixAutoUpdate = false
    mesh.updateMatrix()
    mesh.name = 'Hafen · ' + this.x + ' / ' + this.z
    const counts: number[] = []
    for (const ids of this.indices) counts.push((counts.at(-1) ?? 0) + ids.length)
    const x0 = min.x + this.x,
      x1 = max.x + this.x,
      z0 = min.z + this.z,
      z1 = max.z + this.z
    return {
      mesh,
      update(x: number, z: number) {
        const d2 = Math.max(0, x0 - x, x - x1) ** 2 + Math.max(0, z0 - z, z - z1) ** 2
        let level = 3
        while (level >= 0 && d2 > ranges[level] ** 2) level--
        const count = counts[level] ?? 0
        mesh.visible = count > 0
        mesh.castShadow = mesh.receiveShadow = d2 < 125 ** 2
        geometry.setDrawRange(0, count)
      },
    }
  }
}

export class Yard {
  readonly fixtures: Fixture[] = []
  readonly lamps: { x: number; y: number; z: number }[] = []
  private batches = new Map<string, Batch>()
  constructor(readonly ground: Ground) {}
  // Plan angles are clockwise from east, the positive local z axis is on the right.
  at(x: number, z: number, angle = 0, y = this.ground(x, z)) {
    const cx = Math.round(x / 180) * 180,
      cz = Math.round(z / 180) * 180
    const key = cx + ',' + cz
    let batch = this.batches.get(key)
    if (!batch) this.batches.set(key, (batch = new Batch(cx, cz)))
    return new Frame(this, batch, x - cx, y, z - cz, angle)
  }
  finish(material: Material) {
    const tiles = Array.from(this.batches.values(), (b) => b.finish(material, this.fixtures))
    this.batches.clear()
    return tiles
  }
}

const palette = new Map<number, Color>()
export class Frame {
  private sin: number
  private cos: number
  private level: Detail = 0
  constructor(
    private yard: Yard,
    private batch: Batch,
    private x: number,
    private y: number,
    private z: number,
    angle: number,
  ) {
    this.sin = Math.sin(angle)
    this.cos = Math.cos(angle)
  }

  private world(x: number, y: number, z: number) {
    return {
      x: this.batch.x + this.x + this.cos * x - this.sin * z,
      y: this.y + y,
      z: this.batch.z + this.z + this.sin * x + this.cos * z,
    }
  }

  lens(x: number, y: number, z: number, tint: Vec, range: number, gain: number, spill = 0) {
    this.yard.fixtures.push({ ...this.world(x, y, z), tint, range, gain, spill })
  }

  streetLamp(x: number, y: number, z: number, spill = 9) {
    const p = this.world(x, y, z)
    this.yard.lamps.push(p)
    // Bake only the spill here. The shared road lamp batch draws the bulb.
    this.yard.fixtures.push({ ...p, tint: amber, range: 0, gain: 0.81, spill })
  }

  lod(level: Detail) {
    this.level = level
    return this
  }

  quad(a: Vec, b: Vec, c: Vec, d: Vec | null, paint: number, tile = Tile.Plain, dark = 1) {
    const { positions, indices, uv, colors } = this.batch
    const n = positions.length / 3
    let rgb = palette.get(paint)
    if (!rgb) palette.set(paint, (rgb = new Color(paint)))
    for (const [x, y, z] of d ? [a, b, c, d] : [a, b, c]) {
      positions.push(
        this.x + this.cos * x - this.sin * z,
        this.y + y,
        this.z + this.sin * x + this.cos * z,
      )
    }
    let glow = 0
    if (tile === Tile.Clock) glow = 158
    else if (
      tile === Tile.Mill ||
      tile === Tile.Schou ||
      tile === Tile.Warehouse ||
      (tile === Tile.Glass && paint === white)
    ) {
      // Stable per bay, irrespective of how much geometry the adjacent tiles contain.
      const seed = Math.abs(
        Math.sin(positions[n * 3] * 8.73 + positions[n * 3 + 1] * 3.57 + positions[n * 3 + 2] * 2.83),
      )
      glow = seed < 0.52 ? 0 : Math.round(26 + (seed - 0.52) * 164)
    }
    for (const k of d ? [dark, dark, 1, 1] : [dark, dark, 1]) {
      colors.push(Math.round(rgb.r * k * 255), Math.round(rgb.g * k * 255), Math.round(rgb.b * k * 255))
      this.batch.windows.push(glow)
    }
    const col = tile % columns,
      row = Math.floor(tile / columns)
    const l = Math.round(((col + inset) * 65535) / columns),
      r = Math.round(((col + 1 - inset) * 65535) / columns)
    const h = Math.round(((rows - row - inset) * 65535) / rows),
      v = Math.round(((rows - row - 1 + inset) * 65535) / rows)
    uv.push(l, v, r, v, r, h)
    indices[this.level].push(n, n + 1, n + 2)
    if (d) {
      uv.push(l, h)
      indices[this.level].push(n, n + 2, n + 3)
    }
  }

  /** Foliage is lit by the crown around it, not by the angle of the single card. */
  leaf(corners: [Vec, Vec, Vec, Vec], [x, y, z]: Vec, paint: number, tile: Tile) {
    const l = Math.hypot(x, y, z) || 1
    this.batch.sprays.push([
      this.batch.positions.length / 3,
      [(this.cos * x - this.sin * z) / l, y / l, (this.sin * x + this.cos * z) / l],
    ])
    this.quad(...corners, paint, tile)
  }

  // Walls face the right side of the directed segment a -> b.
  wall(
    [x, z]: Plan,
    [u, v]: Plan,
    bottom: number,
    top: number,
    paint: number,
    tile = Tile.Plain,
    dark = 0.72,
  ) {
    this.quad([x, bottom, z], [u, bottom, v], [u, top, v], [x, top, z], paint, tile, dark)
  }

  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    paint: number,
    tile = Tile.Plain,
    end = tile,
  ) {
    const a = x - w / 2,
      b = x + w / 2,
      p = z - l / 2,
      q = z + l / 2,
      lo = y - h / 2,
      hi = y + h / 2
    this.wall([a, q], [b, q], lo, hi, paint, tile)
    this.wall([b, p], [a, p], lo, hi, paint, tile)
    this.wall([b, q], [b, p], lo, hi, paint, end)
    this.wall([a, p], [a, q], lo, hi, paint, end)
    this.quad([a, hi, q], [b, hi, q], [b, hi, p], [a, hi, p], paint)
    this.quad([a, lo, p], [b, lo, p], [b, lo, q], [a, lo, q], paint)
  }

  // Open-ended bars for trusses, rails and pipes. Endpoints usually meet a joint.
  beam(a: Vec, b: Vec, r: number, paint: number, sides = 4) {
    const axis = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    const u = (Math.abs(axis.y) > 0.96 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0))
      .cross(axis)
      .normalize()
    const v = new Vector3().crossVectors(axis, u)
    let p: Vec = a,
      q: Vec = b
    for (let i = 0; i <= sides; i++) {
      const t = ((i + 0.5) * Math.PI * 2) / sides
      const ca = Math.cos(t) * r,
        sa = Math.sin(t) * r
      const x = u.x * ca + v.x * sa,
        y = u.y * ca + v.y * sa,
        z = u.z * ca + v.z * sa
      const s: Vec = [a[0] + x, a[1] + y, a[2] + z],
        e: Vec = [b[0] + x, b[1] + y, b[2] + z]
      if (i) this.quad(p, s, e, q, paint)
      p = s
      q = e
    }
  }

  drum(
    x: number,
    base: number,
    z: number,
    r: number,
    h: number,
    paint: number,
    top = r,
    sides = 16,
    tile = Tile.Plain,
  ) {
    let a: Vec = [x + r, base, z],
      b: Vec = [x + top, base + h, z]
    for (let i = 1; i <= sides; i++) {
      const t = (i * 2 * Math.PI) / sides,
        c = Math.cos(t),
        s = Math.sin(t)
      const p: Vec = [x + c * r, base, z + s * r],
        q: Vec = [x + c * top, base + h, z + s * top]
      this.quad(p, a, b, q, paint, tile, 0.64)
      if (top > 0) this.quad(b, [x, base + h, z], q, null, paint)
      a = p
      b = q
    }
  }
}
