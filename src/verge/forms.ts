import { Float32BufferAttribute, InstancedBufferGeometry, Vector3 } from 'three'
import { seeded } from '../world/path'

type Colour = [number, number, number]
const base: Colour = [0.045, 0.069, 0.021]
const leaf: Colour = [0.163, 0.266, 0.064]
const tip: Colour = [0.357, 0.475, 0.118]
const husk: Colour = [0.54, 0.425, 0.126]

// Authored in local metres for x/z, fractions of mature height for y.
// Normals represent the envelope of the clump, rather than flat card faces.
class Shape {
  points: number[] = []
  indices: number[] = []
  colours: number[] = []
  normals: number[] = []
  uv: number[] = []
  constructor(readonly reach: number) {}

  point(p: Vector3, rgb: Colour, u = 0, v = 0) {
    this.points.push(p.x, p.y, p.z)
    this.colours.push(...rgb)
    const lean = 0.65 + 1.12 * Math.max(0, p.y)
    this.normals.push(p.x * lean, 1, p.z * lean)
    this.uv.push(u, v)
    return this.points.length / 3 - 1
  }

  strip(start: number, rows: number) {
    for (let i = 0; i < rows - 1; i++) {
      const n = start + i * 2
      this.indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
    }
  }

  // A ribbon tapers to a point after its last joint.
  ribbon(
    a: Vector3,
    b: Vector3,
    c: Vector3,
    width: number,
    yaw: number,
    low: Colour,
    mid: Colour,
    high: Colour,
  ) {
    const w = horizontal(yaw, width)
    const i = this.point(a.clone().sub(w), low)
    this.point(a.clone().add(w), low)
    w.multiplyScalar(0.62)
    this.point(b.clone().sub(w), mid)
    this.point(b.clone().add(w), mid)
    this.point(c, high)
    this.strip(i, 2)
    this.indices.push(i + 2, i + 3, i + 4)
  }

  build() {
    const geo = new InstancedBufferGeometry()
    geo.setIndex(this.indices)
    geo.setAttribute('position', new Float32BufferAttribute(this.points, 3))
    geo.setAttribute('normal', new Float32BufferAttribute(this.normals, 3))
    geo.setAttribute('color', new Float32BufferAttribute(this.colours, 3))
    geo.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    geo.setAttribute(
      'reach',
      new Float32BufferAttribute(new Float32Array(this.points.length / 3).fill(this.reach), 1),
    )
    return geo
  }
}

function horizontal(angle: number, radius: number, y = 0) {
  return new Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
}

export const range = { clump: 54, blade: 13, flower: 15, shade: 11 }

export function footprint() {
  const geo = new InstancedBufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3))
  geo.setIndex([0, 1, 2, 0, 2, 3])
  return geo
}

export function clump() {
  const shape = new Shape(range.clump)
  const white: Colour = [1, 1, 1]
  // Two overlapping swathes at different heights. The roots are spread
  // across the strip and the tips lean past one another.
  for (let i = 0; i < 2; i++) {
    const yaw = i * 1.52
    const first = shape.points.length / 3
    for (const t of [0, 1]) {
      for (const sign of [-1, 1]) {
        const h = i ? 0.91 - 0.13 * sign : 1.19 + 0.075 * sign
        const p = horizontal(yaw, sign * (0.345 - 0.014 * t), t * h - 0.07)
        p.add(horizontal(yaw + Math.PI / 2, (i ? -1 : 1) * (0.089 - 0.068 * t)))
        shape.point(p, white, (i + (sign + 1) / 2) * 0.5, t * 0.5)
      }
    }
    shape.strip(first, 2)
  }
  return shape.build()
}

export function blades() {
  const shape = new Shape(range.blade)
  const rand = seeded(4927)
  for (let i = 0; i < 6; i++) {
    const angle = 2.39996 * i
    const h = 0.64 + rand() * 0.61
    const bend = 0.07 + rand() * 0.112
    const root = horizontal(angle, 0.12 * rand(), -0.09)
    const joint = root.clone().add(horizontal(angle, bend * 0.24, h * 0.7))
    const end = root.clone().add(horizontal(angle + 0.26, bend, h * (i % 2 ? 0.86 : 1)))
    shape.ribbon(
      root,
      joint,
      end,
      0.003 + 0.004 * rand(),
      angle + 1.22,
      base,
      i === 3 ? husk : leaf,
      tip,
    )
  }
  // Every spikelet starts exactly on a stem joint, including in the wind.
  const stalk = (t: number) => horizontal(1.73, 0.035 + 0.093 * t ** 2.4, 1.39 * t - 0.08)
  const joints = [0, 0.53, 0.76, 0.825, 0.89, 0.955].map(stalk)
  const first = shape.points.length / 3
  for (const [j, p] of joints.entries()) {
    const w = horizontal(2.63 + j * 0.13, 0.0028 - j * 0.00026)
    const rgb = j === 0 ? base : j === 1 ? leaf : husk
    shape.point(p.clone().sub(w), rgb)
    shape.point(p.clone().add(w), rgb)
  }
  shape.strip(first, joints.length)
  for (const [j, p] of joints.slice(2).entries()) {
    const yaw = 1.73 + j * 2.7
    const end = p.clone().add(horizontal(yaw, 0.024 - j * 0.003, 0.095 + 0.013 * (j % 2)))
    const half = p.clone().lerp(end, 0.58)
    const w = horizontal(yaw + 1.2, 0.0042)
    const start = shape.point(p, leaf)
    shape.point(half.clone().sub(w), husk)
    shape.point(half.add(w), [0.67, 0.52, 0.23])
    shape.point(end, husk)
    shape.strip(start, 2)
  }
  return shape.build()
}

export function flowers() {
  const shape = new Shape(range.flower)
  const root = new Vector3(0, -0.16, 0)
  const fork = new Vector3(0.014, 0.62, 0.028)
  for (let j = 0; j < 2; j++) {
    const yaw = j * 2.4
    const head = horizontal(yaw, 0.075, 1.3 - j * 0.19)
    const mid = fork.clone().lerp(head, 0.55)
    mid.y += 0.067
    shape.ribbon(j ? fork : root, j ? mid : fork, head, 0.005, yaw, j ? leaf : base, leaf, leaf)
    const stem = root.clone().lerp(fork, 0.44 + j * 0.24)
    shape.ribbon(
      stem,
      stem.clone().add(horizontal(yaw, 0.04, 0.1)),
      stem.clone().add(horizontal(yaw, 0.103, 0.12)),
      0.012,
      yaw + Math.PI / 2,
      leaf,
      leaf,
      tip,
    )
    // Tilt the flower faces individually. UV.x marks the cream/yellow petals.
    const petal = (angle: number, r: number) =>
      head.clone().add(horizontal(angle, r, r * (0.64 + 0.87 * Math.sin(angle + yaw))))
    // At riding distance each petal subtends only a few pixels. Fan out
    // from one ochre centre, with small gaps between the outer tips.
    const centre = shape.point(head, [0.78, 0.46, 0.052])
    const count = 6 - j
    for (let k = 0; k < count; k++) {
      const theta = ((k + j) * 2 * Math.PI) / count
      const white: Colour = [0.96, 0.91, 0.79]
      const r = 0.02 - j * 0.004
      const first = shape.point(petal(theta - 0.43, r), white, 1)
      shape.point(petal(theta + 0.43, r), white, 1)
      shape.indices.push(centre, first, first + 1)
    }
  }
  return shape.build()
}
