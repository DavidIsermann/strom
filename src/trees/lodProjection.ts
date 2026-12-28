import { Vector3, type BufferGeometry } from 'three'
import { atlasSize, paintAtlas, shoots } from './atlas'
import { fork, type TreeForm } from './forms'

// CPU projection of the crowns for tests. It paints the real leaf atlas with
// a small software canvas and repeats the cutout of material.ts under MSAA.

interface Mip {
  size: number
  /** Premultiplied luminance and alpha. */
  data: Float32Array
}
type Matrix = [number, number, number, number, number, number]
type Point = [number, number]

function parseColour(style: string): Point {
  const c = style.startsWith('#')
    ? [1, 3, 5].map((i) => parseInt(style.slice(i, i + 2), 16))
    : style.match(/[\d.]+/g)!.map(Number)
  const linear = c.slice(0, 3).map((v) => (v / 255) ** 2.2)
  return [0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!, c[3] ?? 1]
}

class Outline {
  points: Point[] = []
  constructor(d: string) {
    let last: Point = [0, 0]
    for (const [, op, rest] of d.matchAll(/([MLQZ])([^MLQZ]*)/g)) {
      const n = (rest!.match(/-?[\d.]+/g) ?? []).map(Number)
      if (op === 'Q') {
        const [cx, cy, x, y] = n as [number, number, number, number]
        for (let i = 1; i <= 6; i++) {
          const t = i / 6
          const s = 1 - t
          this.points.push([
            s * s * last[0] + 2 * s * t * cx + t * t * x,
            s * s * last[1] + 2 * s * t * cy + t * t * y,
          ])
        }
        last = [x, y]
      } else {
        for (let i = 0; i < n.length; i += 2) this.points.push((last = [n[i]!, n[i + 1]!]))
      }
    }
  }
}

/** Only the calls used by paintShoot leave a mark. */
class SoftCanvas {
  canvas = this
  data: Float32Array | undefined
  fillStyle: unknown = '#000000'
  strokeStyle: unknown = '#000000'
  lineWidth = 1
  private m: Matrix = [1, 0, 0, 1, 0, 0]
  private stack: Matrix[] = []
  private path: Point[] = []
  constructor(
    readonly painted: SoftCanvas[],
    public width = 0,
    public height = 0,
  ) {}
  getContext() {
    if (this.width === 480) this.data = new Float32Array(480 * 480 * 2)
    return this
  }
  save() {
    this.stack.push(this.m)
  }
  restore() {
    this.m = this.stack.pop()!
  }
  transform(a: number, b: number, c: number, d: number, e: number, f: number) {
    const m = this.m
    this.m = [
      m[0] * a + m[2] * b,
      m[1] * a + m[3] * b,
      m[0] * c + m[2] * d,
      m[1] * c + m[3] * d,
      m[0] * e + m[2] * f + m[4],
      m[1] * e + m[3] * f + m[5],
    ]
  }
  translate(x: number, y: number) {
    this.transform(1, 0, 0, 1, x, y)
  }
  scale(x: number, y: number) {
    this.transform(x, 0, 0, y, 0, 0)
  }
  rotate(a: number) {
    this.transform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0)
  }
  beginPath() {
    this.path = []
  }
  moveTo(x: number, y: number) {
    this.path.push([x, y])
  }
  lineTo(x: number, y: number) {
    this.path.push([x, y])
  }
  rect() {}
  clip() {}
  fillRect() {}
  putImageData() {}
  createLinearGradient() {
    return { addColorStop() {} }
  }
  createImageData(w: number, h: number) {
    return { data: new Uint8ClampedArray(w * h * 4) }
  }
  drawImage(image: SoftCanvas, _x: number, _y: number, w: number) {
    if (this.width === atlasSize && w === shoots[0]![2]) this.painted.push(image)
  }
  stroke(outline?: Outline) {
    if (outline || !this.data) return
    const [a, b] = this.path as [Point, Point]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const x = ((b[1] - a[1]) / l) * this.lineWidth * 0.5
    const y = ((a[0] - b[0]) / l) * this.lineWidth * 0.5
    this.polygon(
      [
        [a[0] + x, a[1] + y],
        [b[0] + x, b[1] + y],
        [b[0] - x, b[1] - y],
        [a[0] - x, a[1] - y],
      ],
      this.strokeStyle,
    )
  }
  fill(outline: Outline) {
    if (this.data) this.polygon(outline.points, this.fillStyle)
  }
  private polygon(shape: Point[], style: unknown) {
    if (typeof style !== 'string') return // the fold only tints a painted leaf
    const [light, alpha] = parseColour(style)
    const m = this.m
    const p = shape.map(([x, y]): Point => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]])
    const rows = 3
    const from = Math.max(0, Math.floor(Math.min(...p.map((q) => q[1]))))
    const to = Math.min(479, Math.floor(Math.max(...p.map((q) => q[1]))))
    const cover = new Float32Array(480)
    for (let y = from; y <= to; y++) {
      cover.fill(0)
      for (let r = 0; r < rows; r++) {
        const sy = y + (r + 0.5) / rows
        const hits: number[] = []
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
          const a = p[i]!
          const b = p[j]!
          if (a[1] > sy !== b[1] > sy) hits.push(a[0] + ((sy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]))
        }
        hits.sort((a, b) => a - b)
        for (let i = 0; i + 1 < hits.length; i += 2) {
          const a = Math.max(0, hits[i]!)
          const b = Math.min(480, hits[i + 1]!)
          for (let x = Math.floor(a); x < b; x++)
            cover[x]! += Math.max(0, Math.min(b, x + 1) - Math.max(a, x)) / rows
        }
      }
      for (let x = 0; x < 480; x++) {
        const a = cover[x]! * alpha
        if (!a) continue
        const k = (y * 480 + x) * 2
        this.data![k] = light * a + this.data![k]! * (1 - a)
        this.data![k + 1] = a + this.data![k + 1]! * (1 - a)
      }
    }
  }
}

/** Paint the actual shoots of atlas.ts and build their mip chains. */
export function paintShoots(models: TreeForm[]): Mip[][] {
  const painted: SoftCanvas[] = []
  const scope = globalThis as Record<string, unknown>
  const before = { document: scope.document, Path2D: scope.Path2D }
  scope.document = { createElement: () => new SoftCanvas(painted) }
  scope.Path2D = Outline
  try {
    paintAtlas(models).dispose()
  } finally {
    Object.assign(scope, before)
  }
  return painted.map((brush) => {
    const chain: Mip[] = [{ size: 480, data: brush.data! }]
    while (chain.at(-1)!.size > 15) {
      const { size, data } = chain.at(-1)!
      const half = size / 2
      const next = new Float32Array(half * half * 2)
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++)
          for (let c = 0; c < 2; c++)
            next[((y >> 1) * half + (x >> 1)) * 2 + c]! += data[(y * size + x) * 2 + c]! / 4
      chain.push({ size: half, data: next })
    }
    return chain
  })
}

export interface View {
  /** Metres to the trunk, height of the eye above its foot, radians. */
  distance: number
  eye: number
  azimuth: number
}
export interface Plate {
  width: number
  height: number
  pixelsPerMetre: number
  /** Coverage of all wood and leaves, coverage of wood alone, shaded light. */
  alpha: Float32Array
  wood: Float32Array
  light: Float32Array
}

const step = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const sun = new Vector3(0.48, 0.62, 0.62).normalize()

/** The vertical field of view matches the chase camera at 1080 lines. By
 * default take every second pixel both ways, at the full picture's mip level. */
export function project(
  geo: BufferGeometry,
  treeHeight: number,
  view: View,
  brushes: Mip[][],
  stride = 2,
): Plate {
  const focal = 540 / Math.tan((49.5 * Math.PI) / 360) / stride
  const pixelsPerMetre = focal / view.distance
  const width = Math.ceil(treeHeight * 1.5 * pixelsPerMetre)
  const height = Math.ceil(treeHeight * 1.3 * pixelsPerMetre)
  const plate: Plate = {
    width,
    height,
    pixelsPerMetre,
    alpha: new Float32Array(width * height),
    wood: new Float32Array(width * height),
    light: new Float32Array(width * height),
  }
  const depth = new Float32Array(width * height).fill(Infinity)
  const eye = new Vector3(
    Math.cos(view.azimuth) * view.distance,
    view.eye,
    Math.sin(view.azimuth) * view.distance,
  )
  const forward = new Vector3(0, treeHeight * 0.52, 0).sub(eye).normalize()
  const right = forward
    .clone()
    .cross(new Vector3(0, 1, 0))
    .normalize()
  const up = right.clone().cross(forward)
  const { position, normal, color, uv, detail } = geo.attributes
  const lift = Math.min(0.7, Math.max(0, 2.9 / treeHeight - fork))
  const texels = atlasSize / stride
  const q = new Vector3()
  // Screen x and y, reciprocal depth, atlas u and v, exposure.
  const verts = Array.from({ length: position!.count }, (_, i) => {
    q.set(position!.getX(i), position!.getY(i) + lift * detail!.getX(i), position!.getZ(i))
    q.multiplyScalar(treeHeight).sub(eye)
    const w = 1 / q.dot(forward)
    const nl = normal!.getX(i) * sun.x + normal!.getY(i) * sun.y + normal!.getZ(i) * sun.z
    const lit = color!.getY(i) * (0.45 + Math.max(0, 0.81 * nl + 0.19))
    return [
      width / 2 + q.dot(right) * focal * w,
      height / 2 - q.dot(up) * focal * w,
      w,
      uv!.getX(i) * w,
      uv!.getY(i) * w,
      lit * w,
    ]
  })
  const index = geo.index!
  for (let t = 0; t < index.count; t += 3) {
    const id = index.getX(t)
    const [a, b, c] = [verts[id]!, verts[index.getX(t + 1)]!, verts[index.getX(t + 2)]!]
    const area = (b[0]! - a[0]!) * (c[1]! - a[1]!) - (c[0]! - a[0]!) * (b[1]! - a[1]!)
    if (Math.abs(area) < 1e-9) continue
    const bark = detail!.getY(id) < 0
    const tu =
      ((uv!.getX(id) + uv!.getX(index.getX(t + 1)) + uv!.getX(index.getX(t + 2))) / 3) * atlasSize
    const tv =
      (1 - (uv!.getY(id) + uv!.getY(index.getX(t + 1)) + uv!.getY(index.getX(t + 2))) / 3) * atlasSize
    const tile = bark
      ? -1
      : shoots.findIndex(([x, y, w, h]) => tu >= x && tu <= x + w && tv >= y && tv <= y + h)
    const rect = shoots[tile]
    // Plane equations of every attribute over the screen.
    const dx = [0, 0, 0, 0, 0, 0]
    const dy = [0, 0, 0, 0, 0, 0]
    for (let k = 2; k < 6; k++) {
      dx[k] = ((b[k]! - a[k]!) * (c[1]! - a[1]!) - (c[k]! - a[k]!) * (b[1]! - a[1]!)) / area
      dy[k] = ((c[k]! - a[k]!) * (b[0]! - a[0]!) - (b[k]! - a[k]!) * (c[0]! - a[0]!)) / area
    }
    const x0 = Math.max(0, Math.ceil(Math.min(a[0]!, b[0]!, c[0]!) - 0.5))
    const x1 = Math.min(width - 1, Math.floor(Math.max(a[0]!, b[0]!, c[0]!) - 0.5))
    const y0 = Math.max(0, Math.ceil(Math.min(a[1]!, b[1]!, c[1]!) - 0.5))
    const y1 = Math.min(height - 1, Math.floor(Math.max(a[1]!, b[1]!, c[1]!) - 0.5))
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - a[0]!
        const py = y + 0.5 - a[1]!
        const v = (px * (c[1]! - a[1]!) - py * (c[0]! - a[0]!)) / area
        const w = (py * (b[0]! - a[0]!) - px * (b[1]! - a[1]!)) / area
        if (v < 0 || w < 0 || v + w > 1) continue
        const at = (k: number) => a[k]! + dx[k]! * px + dy[k]! * py
        const z = 1 / at(2)
        const u = at(3) * z
        const s = at(4) * z
        let alpha = 1
        let albedo = 0.2
        if (rect) {
          const ux = (dx[3]! - u * dx[2]!) * z * texels
          const uy = (dy[3]! - u * dy[2]!) * z * texels
          const vx = (dx[4]! - s * dx[2]!) * z * texels
          const vy = (dy[4]! - s * dy[2]!) * z * texels
          const longest = Math.max(Math.hypot(ux, vx), Math.hypot(uy, vy))
          const shortest = Math.min(Math.hypot(ux, vx), Math.hypot(uy, vy))
          const lod = Math.min(4, Math.max(0, Math.log2(Math.max(shortest, longest / 2, 1))))
          const mip = brushes[tile]![Math.round(lod)]!
          const col = Math.floor(((u * atlasSize - rect[0]) / rect[2]) * mip.size)
          const row = Math.floor((((1 - s) * atlasSize - rect[1]) / rect[3]) * mip.size)
          if (col < 0 || row < 0 || col >= mip.size || row >= mip.size) continue
          const n = (row * mip.size + col) * 2
          const shape =
            Math.abs(ux * vy - uy * vx) / Math.max(ux * ux + vx * vx + uy * uy + vy * vy, 1e-12)
          alpha = mip.data[n + 1]!
          albedo = mip.data[n]! / Math.max(alpha, 0.24)
          alpha = step(0.14, 0.66, alpha * (0.23 + 0.77 * step(0, 0.23, shape)))
          if (!alpha) continue
        }
        const pixel = y * width + x
        // Alpha-to-coverage gives equal alphas the same samples.
        plate.alpha[pixel] = Math.max(plate.alpha[pixel]!, alpha)
        if (bark) plate.wood[pixel] = 1
        if (alpha >= 0.5 && z < depth[pixel]!) {
          depth[pixel] = z
          plate.light[pixel] = albedo * at(5) * z
        }
      }
  }
  return plate
}

function soften(plate: Plate, source: Float32Array, metres: number) {
  const { width, height } = plate
  const r = Math.max(1, Math.round((metres * plate.pixelsPerMetre) / 2))
  let from = source
  for (const [length, lines, along, across] of [
    [width, height, 1, width],
    [height, width, width, 1],
  ] as const) {
    const next = new Float32Array(from.length)
    for (let l = 0; l < lines; l++) {
      let sum = 0
      for (let i = -r; i < length; i++) {
        if (i + r < length) sum += from[l * across + (i + r) * along]!
        if (i - r - 1 >= 0) sum -= from[l * across + (i - r - 1) * along]!
        if (i >= 0) next[l * across + i * along] = sum / (2 * r + 1)
      }
    }
    from = next
  }
  return from
}

/** Compare two levels in the same view. Areas are in square metres. */
export function compare(near: Plate, middle: Plate, scale = 0.4) {
  const a = soften(near, near.alpha, scale)
  const b = soften(middle, middle.alpha, scale)
  const la = soften(near, near.light, scale)
  const lb = soften(middle, middle.light, scale)
  const metre2 = near.pixelsPerMetre ** 2
  let union = 0,
    shared = 0,
    difference = 0,
    areaNear = 0,
    areaMiddle = 0,
    lightNear = 0,
    lightMiddle = 0,
    lightDifference = 0
  const flips = new Int8Array(a.length)
  for (let i = 0; i < a.length; i++) {
    union += Math.max(near.alpha[i]!, middle.alpha[i]!)
    shared += Math.min(near.alpha[i]!, middle.alpha[i]!)
    difference += Math.abs(a[i]! - b[i]!)
    areaNear += near.alpha[i]!
    areaMiddle += middle.alpha[i]!
    lightNear += la[i]!
    lightMiddle += lb[i]!
    lightDifference += Math.abs(la[i]! - lb[i]!)
    // A clump which is there in one level and mostly open sky in the other.
    if (Math.abs(a[i]! - b[i]!) > 0.5) flips[i] = a[i]! > b[i]! ? 1 : -1
  }
  let flipped = 0,
    largest = 0
  const queue: number[] = []
  for (let i = 0; i < flips.length; i++) {
    const sign = flips[i]!
    if (!sign) continue
    let size = 0
    queue.push(i)
    flips[i] = 0
    while (queue.length) {
      const j = queue.pop()!
      size++
      for (const k of [j - 1, j + 1, j - near.width, j + near.width])
        if (flips[k] === sign) {
          flips[k] = 0
          queue.push(k)
        }
    }
    flipped += size / metre2
    largest = Math.max(largest, size / metre2)
  }
  return {
    overlap: shared / union,
    difference: difference / areaNear,
    density: areaMiddle / areaNear,
    flipped,
    largest,
    light: lightMiddle / areaMiddle / (lightNear / areaNear),
    lightDifference: lightDifference / lightNear,
  }
}
