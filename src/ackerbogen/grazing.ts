import {
  type BufferAttribute,
  type BufferGeometry,
  DynamicDrawUsage,
  Euler,
  Matrix3,
  Matrix4,
  Vector3,
} from 'three'
import { reach } from './material'

const v = new Vector3()
const normals = new Matrix3()
// Bind only the moving parts of the lofts, in metres in horse space (+x forward).
// Start from these local coordinates on every seek, before rounding to world floats.
export class Joint {
  readonly matrix = new Matrix4()
  private readonly vertices: number[] = []
  first = Infinity
  end = 0

  bind(index: number, x: number, y: number, z: number, n: Vector3) {
    if (!this.vertices.length) this.first = index
    this.end = index + 1
    this.vertices.push(index, x, y, z, n.x, n.y, n.z)
  }

  write(position: BufferAttribute, normal: BufferAttribute) {
    const data = this.vertices
    normals.getNormalMatrix(this.matrix)
    for (let i = 0; i < data.length; i += 7) {
      const k = 3 * data[i]
      v.fromArray(data, i + 1)
        .applyMatrix4(this.matrix)
        .toArray(position.array, k)
      v.fromArray(data, i + 4).applyNormalMatrix(normals)
      // Same signed, normalized byte layout as Batch.vertex.
      normal.array[k] = Math.round(v.x * 127)
      normal.array[k + 1] = Math.round(v.y * 127)
      normal.array[k + 2] = Math.round(v.z * 127)
    }
  }
}

const rotation = new Euler()
const pivot = new Vector3()
function turn(
  joint: Joint,
  parent: Matrix4,
  x: number,
  y: number,
  z: number,
  pitch: number,
  yaw: number,
  roll = 0,
) {
  const m = joint.matrix.makeRotationFromEuler(rotation.set(roll, yaw, pitch, 'YZX'))
  pivot.set(-x, -y, -z).applyMatrix4(m)
  m.setPosition(x + pivot.x, y + pivot.y, z + pivot.z).premultiply(parent)
}

// Smooth start and stop with a real rest between gestures.
function pulse(t: number, period: number, duration: number) {
  const u = (t - Math.floor(t / period) * period) / duration
  return u < 1 ? 0.5 - 0.5 * Math.cos(2 * Math.PI * u) : 0
}

export const tail: [number, number, number, number][] = [
  [-0.83, 1.436, 0, 0.053],
  [-0.971, 1.32, 0, 0.081],
  [-1.004, 1.063, 0.02, 0.086],
  [-1.052, 0.776, 0.048, 0.095],
  [-1.064, 0.542, 0.066, 0.085],
  [-1.124, 0.247, 0.101, 0.038],
  [-1.135, 0.19, 0.114, 0.004],
]

export class Horse {
  private readonly world: Matrix4
  readonly ribs = new Joint()
  readonly shoulder = new Joint()
  readonly neck = new Joint()
  readonly head = new Joint()
  readonly ears = [new Joint(), new Joint()]
  readonly hair = tail.map(() => new Joint())
  readonly joints = [this.ribs, this.shoulder, this.neck, this.head, ...this.ears, ...this.hair]
  readonly pollX: number
  readonly pollY: number
  lastTime = NaN

  constructor(
    readonly x: number,
    y: number,
    readonly z: number,
    angle: number,
    size: number,
    readonly grazing: boolean,
    private readonly id: number,
    private readonly rise: number,
  ) {
    this.world = new Matrix4()
      .makeRotationY(-angle)
      .scale(new Vector3(size, size, size))
      .setPosition(x, y, z)
    this.pollX = grazing ? 1.365 : 1.04
    this.pollY = grazing ? 0.606 : 1.942
  }

  pose(seconds: number) {
    this.lastTime = seconds
    const t = seconds * (0.93 + 0.029 * this.id) + 3.71 * this.id
    const breath = Math.sin(t * 1.43 + 0.28 * Math.sin(t * 0.49))
    this.ribs.matrix
      .makeScale(1, 1 + 0.008 * breath, 1 + 0.021 * breath)
      .setPosition(0, -1.48 * 0.008 * breath, 0)
      .premultiply(this.world)

    // The neck swings from the chest. Flexion at the poll keeps the muzzle
    // pointing down as a grazing horse lifts its head between bites.
    const lift = pulse(t + 1.8, 11.6, 4.1) * (0.83 + 0.17 * Math.cos(t * 0.52))
    const bite = 0.5 + 0.5 * Math.sin(4.6 * t + 0.8 * Math.sin(1.73 * t))
    const pitch = this.grazing
      ? 0.036 + this.rise + 0.026 * bite + 0.38 * lift + 0.024 * Math.sin(1.26 * t)
      : 0.04 * Math.sin(1.53 * t) - 0.29 * lift
    const yaw = 0.106 * Math.sin(t * 0.93) + 0.073 * Math.sin(t * 0.51)
    turn(this.shoulder, this.world, 0.51, 1.27, 0, pitch * 0.52, yaw * 0.37)
    turn(this.neck, this.world, 0.51, 1.27, 0, pitch, yaw)
    const nod = this.grazing ? -pitch * 0.58 + 0.036 * bite : 0.068 * Math.sin(1.89 * t) + 0.08 * lift
    const glance =
      0.13 * Math.sin(t * 1.12 + 0.4) + (this.grazing ? 0.07 : 0.34) * pulse(t - 3, 9.7, 3.8)
    turn(this.head, this.neck.matrix, this.pollX, this.pollY, 0, nod, glance)
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1
      const listen = pulse(t + 1.63 * i, 4.7 + 0.73 * i, 0.83)
      turn(
        this.ears[i],
        this.head.matrix,
        this.pollX - 0.04,
        this.pollY + 0.042,
        side * 0.07,
        0.49 * listen - (this.grazing ? 0.32 : 0.05),
        0,
        side * (0.24 * listen + 0.06 * Math.sin(t * 2.4 + i)),
      )
    }

    // The dock initiates a fly flick. Delayed rotation down the chain keeps
    // the lengths fixed and lets the tip swing back after the dock settles.
    let previous = this.world
    let roll = 0,
      back = 0
    for (let i = 0; i < tail.length; i++) {
      const [x, y, z] = tail[i]
      const u = t - 0.29 * (tail[0][1] - y)
      const sweep = pulse(u, 6.7, 0.88) - 0.51 * pulse(u - 0.65, 6.7, 1.03)
      const angle = (0.52 + 0.12 * Math.sin(t * 0.72)) * sweep * Math.cos((u * Math.PI) / 6.7)
      const swing = i ? angle + 0.039 * Math.sin(1.88 * u) : 0
      const raise = i ? -0.21 * Math.abs(angle) : 0
      turn(this.hair[i], previous, x, y, z, raise - back, 0, swing - roll)
      previous = this.hair[i].matrix
      roll = swing
      back = raise
    }
  }
}

// A render can be skipped while the camera is looking away. Keep pending
// uploads bounded, including after a jump to the other paddock.
function changed(attribute: BufferAttribute, start: number, end: number) {
  const pending = attribute.updateRanges[0]
  if (pending) {
    end = Math.max(end, pending.start + pending.count)
    start = Math.min(start, pending.start)
    attribute.clearUpdateRanges()
  }
  attribute.addUpdateRange(start, end - start)
  attribute.needsUpdate = true
}

export function animateHorses(horses: Horse[], geometry: BufferGeometry) {
  const position = (geometry.attributes.position as BufferAttribute).setUsage(DynamicDrawUsage)
  const normal = (geometry.attributes.normal as BufferAttribute).setUsage(DynamicDrawUsage)
  return (x: number, z: number, seconds: number) => {
    let first = Infinity,
      end = 0
    for (const horse of horses) {
      if (horse.lastTime === seconds || (x - horse.x) ** 2 + (z - horse.z) ** 2 > (reach.farm + 2) ** 2)
        continue
      horse.pose(seconds)
      for (const joint of horse.joints) {
        first = Math.min(first, joint.first)
        end = Math.max(end, joint.end)
        joint.write(position, normal)
      }
    }
    if (!end) return
    changed(position, 3 * first, 3 * end)
    changed(normal, 3 * first, 3 * end)
  }
}
