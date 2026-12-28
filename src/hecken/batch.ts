import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Int8BufferAttribute,
  Uint8BufferAttribute,
  Uint16BufferAttribute,
  Vector3,
} from 'three'
import { clamp, offset, type Section } from '../world/path'
import { bark, litter, twigs } from './atlas'
import type { Ground } from '../deichweg/profile'

/** `reach` optionally shortens the viewing distance of a single plant. */
export type Frame = {
  at: Section
  side: number
  floor: number
  edge: number
  height: number
  reach?: number
}
type Span = { x: number; z: number; reach: number; start: number; end: number }

// Allow the 2.8 m side camera to pass underneath overhanging sprays.
// Set back a whole twig if its vertical extent reaches the eye. Include
// the 18 cm envelope plus wind and a small allowance for grade/curvature.
function eyeClearance(frame: Frame, low: number, high: number) {
  if (frame.edge >= 3.06 || frame.side > 0) return frame
  const eye = frame.at.y + 1.38 - frame.floor
  const distance = Math.max(eye - high, low - eye)
  if (distance >= 0.55) return frame
  const weight = clamp((0.55 - distance) / 0.3, 0, 1)
  return { ...frame, edge: frame.edge + (3.06 - frame.edge) * weight }
}

/** Batch in increasing course order. Moving the draw range needs no uploads
 * and leaves one draw per layer even where both banks are planted. */
export class Layer {
  private positions: number[] = []
  private uv: number[] = []
  private normals: number[] = []
  private colors: number[] = []
  private growth: number[] = []
  private indices: number[] = []
  private spans: Span[] = []
  constructor(
    private name: string,
    private reach: number,
    private castShadow: boolean,
  ) {}

  private range(frame: Frame) {
    return Math.min(this.reach, frame.reach ?? this.reach)
  }

  finishPlant(frame: Frame) {
    const { at, edge, side } = frame
    const { x, z } = offset(at, side * (edge + 1))
    const start = this.spans.at(-1)?.end ?? 0
    if (start !== this.indices.length)
      this.spans.push({ x, z, reach: this.range(frame), start, end: this.indices.length })
  }

  private vertex(
    frame: Frame,
    p: Vector3,
    n: Vector3,
    color: Color,
    brightness: number,
    tile: number,
    u: number,
    v: number,
    sway: number,
    reach: number,
  ) {
    const { at, floor, side, edge, height } = frame
    // x follows the path, z runs away from it into the hedge. Bend shoots
    // approaching the cut edge back into the crown instead of slicing them.
    const inset = p.z - edge
    const right = side * (inset > 0.28 ? p.z : edge + 0.28 * Math.exp(inset / 0.28 - 1))
    const y = p.y < height - 0.24 ? p.y : height - 0.24 * Math.exp((height - p.y) / 0.24 - 1)
    this.positions.push(
      at.x + at.dx * p.x - at.dz * right,
      floor + y,
      at.z + at.dz * p.x + at.dx * right,
    )
    this.normals.push(
      Math.round((at.dx * n.x - side * at.dz * n.z) * 127),
      Math.round(n.y * 127),
      Math.round((at.dz * n.x + side * at.dx * n.z) * 127),
    )
    const light = brightness * 255
    this.colors.push(
      Math.min(255, Math.round(color.r * light)),
      Math.min(255, Math.round(color.g * light)),
      Math.min(255, Math.round(color.b * light)),
    )
    this.growth.push(Math.round(sway * 255), reach)
    this.uv.push(
      Math.round(((tile % 4) + u) * 16383.75),
      Math.round((Math.floor(tile / 4) + v) * 16383.75),
    )
  }

  /** The leader is the central hinge. Tilt both wings back, lighting
   * the tips from above and the sides outwards from the local branch. */
  spray(
    frame: Frame,
    joint: Vector3,
    tip: Vector3,
    width: number,
    angle: number,
    normal: Vector3,
    tint: Color,
    tile: number,
    wind: number,
    seed: number,
  ) {
    const index = this.positions.length / 3
    const along = tip.clone().sub(joint)
    const length = along.length()
    if (tile < 12) width = Math.min(width, length * 1.63)
    along.normalize()
    const wing = new Vector3(Math.cos(angle), 0, Math.sin(angle))
    wing.addScaledVector(along, -along.dot(wing)).normalize()
    if (tile < 12) wing.applyAxisAngle(along, (seed - 0.5) * 1.95)
    const bow = new Vector3().crossVectors(along, wing)
    if (bow.dot(normal) < 0) bow.negate()
    const spread = width * (0.51 * Math.abs(wing.y) + 0.24 * Math.abs(bow.y))
    frame = eyeClearance(frame, Math.min(joint.y, tip.y) - spread, Math.max(joint.y, tip.y) + spread)
    const reach = Math.round(this.range(frame) * (0.82 + 0.18 * seed))
    const n = new Vector3(),
      p = new Vector3()
    for (let i = 0; i < 3; i++) {
      const across = i - 1
      const u = (seed < 0.5 ? 2 - i : i) * 0.5
      for (let top = 0; top <= 1; top++) {
        const extent = top ? 0.51 : 0.41
        p.copy(top ? tip : joint)
          .addScaledVector(wing, across * width * extent)
          .addScaledVector(bow, -Math.abs(across) * width * (top ? 0.1 + 0.14 * seed : 0.06))
        n.copy(normal)
          .addScaledVector(wing, across * 0.42)
          .addScaledVector(along, top ? 0.23 : -0.14)
          .normalize()
        this.vertex(
          frame,
          p,
          n,
          tint,
          tile === twigs ? 0.84 : top ? 1.24 : 0.34,
          tile,
          u,
          top,
          wind * top,
          reach,
        )
      }
    }
    this.indices.push(
      index,
      index + 2,
      index + 1,
      index + 1,
      index + 2,
      index + 3,
      index + 2,
      index + 4,
      index + 3,
      index + 3,
      index + 4,
      index + 5,
    )
  }

  /** A low apron of moss and leaf litter, rising gently between the rods.
   * Each patch runs into the ground on its perimeter. */
  bed(frame: Frame, front: number, ground: Ground, random: () => number) {
    const { at } = frame
    const apron = { ...frame, edge: front - 0.31 }
    const p = new Vector3(),
      normal = new Vector3(0, 0.98, -0.2)
    const moss = new Color(0x65623a),
      loam = new Color(0x483a2e)
    for (let i = 0; i < 5; i++) {
      const along = (i - 2) * 0.61
      const outer = i === 0 || i === 4
      for (let j = 0; j < 5; j++) {
        const d = front + [0, 0.28, 0.66, 1.34, 2.38][j] + random() * 0.08
        const world = offset(at, -d, 0, along)
        const rise = outer || j === 4 ? -0.042 : [-0.012, 0.077, 0.135, 0.087][j] + random() * 0.036
        p.set(along, ground(world.x, world.z) - frame.floor + rise, d)
        const index = this.positions.length / 3
        this.vertex(
          apron,
          p,
          normal,
          j < 2 ? moss : loam,
          0.56 + random() * 0.51,
          litter,
          0.02 + i * 0.24,
          0.01 + j * 0.24,
          0,
          this.reach,
        )
        if (i && j) this.indices.push(index - 6, index - 5, index - 1, index - 1, index - 5, index)
      }
    }
  }

  /** A continuous three-sided tapered cane. Reuse each ring at the next joint. */
  cane(frame: Frame, points: Vector3[], radius: number, tint: Color, seed: number) {
    const along = new Vector3(),
      a = new Vector3(1, 0, 0),
      b = new Vector3()
    const n = new Vector3(),
      p = new Vector3()
    let low = Infinity,
      high = -Infinity
    for (const point of points) {
      low = Math.min(low, point.y - radius)
      high = Math.max(high, point.y + radius)
    }
    frame = eyeClearance(frame, low, high)
    const reach = Math.round(this.range(frame) * (0.83 + seed * 0.17))
    for (let i = 0; i < points.length; i++) {
      const knot = points[i]
      const t = i / (points.length - 1)
      along.subVectors(points[i + 1] ?? knot, points[i - 1] ?? knot).normalize()
      if (i === 0 && Math.abs(along.x) > 0.9) a.set(0, 0, 1)
      b.crossVectors(along, a).normalize()
      a.crossVectors(b, along)
      const base = this.positions.length / 3
      for (let k = 0; k < 3; k++) {
        const angle = (k * 2 * Math.PI) / 3 + seed
        n.copy(a).multiplyScalar(Math.cos(angle)).addScaledVector(b, Math.sin(angle))
        p.copy(knot).addScaledVector(n, radius * (1 - 0.87 * t))
        this.vertex(
          frame,
          p,
          n,
          tint,
          clamp(0.39 + knot.y, 0.28, 1.1),
          bark,
          0.06 + k * 0.35,
          0.05 + 0.9 * t,
          0,
          reach,
        )
        if (!i) continue
        const l = base + k,
          r = base + ((k + 1) % 3)
        this.indices.push(l - 3, r - 3, l, l, r - 3, r)
      }
    }
  }

  /** A pinned sheet of quads at exactly the given points: clipped cores,
   * planting beds and masonry. `skin` gives light and position in the tile. */
  sheet(
    frame: Frame,
    rows: Vector3[][],
    normal: Vector3,
    tint: Color,
    tile: number,
    skin: (row: number, column: number) => [light: number, u: number, v: number],
  ) {
    const exact = { ...frame, edge: -Infinity, height: Infinity }
    const reach = this.range(frame)
    const n = rows[0].length
    rows.forEach((row, i) =>
      row.forEach((p, j) => {
        const index = this.positions.length / 3
        this.vertex(exact, p, normal, tint, skin(i, j)[0], tile, skin(i, j)[1], skin(i, j)[2], 0, reach)
        if (i && j) this.indices.push(index - n - 1, index - n, index - 1, index - 1, index - n, index)
      }),
    )
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new Int8BufferAttribute(this.normals, 3, true))
    geometry.setAttribute('color', new Uint8BufferAttribute(this.colors, 3, true))
    geometry.setAttribute('growth', new Uint8BufferAttribute(this.growth, 2, true))
    geometry.setAttribute('uv', new Uint16BufferAttribute(this.uv, 2, true))
    geometry.setIndex(this.indices)
    geometry.computeBoundingSphere()
    const { spans } = this
    function select(x: number, z: number) {
      let start = Infinity,
        end = 0
      for (const span of spans) {
        // All shoots end within 3 m of their parent stool.
        if ((x - span.x) ** 2 + (z - span.z) ** 2 > (span.reach + 3) ** 2) continue
        start = Math.min(start, span.start)
        end = span.end
      }
      if (!end) return false
      geometry.setDrawRange(start, end - start)
      return true
    }
    return { name: this.name, castShadow: this.castShadow, geometry, select }
  }
}
