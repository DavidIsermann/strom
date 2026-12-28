import { buoy } from '../riverlife/fittings'
import type { Builder, Vec } from '../riverlife/geometry'
import { offset, type XYZ } from '../world/path'
import type { Walker } from '../world/quay'
import type { QuayBatches } from './batches'
import { flowerBox, turned } from './furniture'
import { atLevel, type Side } from './profile'

const iron = 0x354549,
  steel = 0x97a2a3,
  black = 0x202327,
  leather = 0x874325

function rescue(b: Builder) {
  b.box(0, 0.67, 0, 0.097, 1.34, 0.097, iron)
  b.box(0, 0.08, 0, 0.2, 0.16, 0.22, iron)
  b.box(0.061, 1.14, 0, 0.104, 0.38, 0.38, 0xe9e3ce)
  b.box(0.08, 0.634, 0, 0.146, 0.065, 0.445, iron)
  buoy(b, 0.172, 1.016, 0)
}

function bicycle(b: Builder, paint: number, basket: boolean) {
  // Slight lean towards the railing. Wheel contact points stay at y = 0.
  const at = (z: number, y: number, x = 0): Vec => [x - 0.108 * y, y, z]
  const pipe = (a: Vec, c: Vec, r = 0.017, color = paint) => b.beam(a, c, r, color)
  const rear = at(-0.52, 0.343),
    front = at(0.52, 0.343),
    crank = at(-0.05, 0.289),
    post = at(-0.182, 0.766)
  for (const z of [-0.52, 0.52]) {
    function rim(i: number, r: number, x = 0) {
      const t = (i * Math.PI) / 12
      return at(z + r * Math.sin(t), 0.343 + r * Math.cos(t), x)
    }
    for (let i = 0; i < 24; i++) {
      for (const s of [-1, 1]) {
        b.quad(
          rim(i, 0.343),
          rim(i + 1, 0.343),
          rim(i + 1, 0.319, s * 0.022),
          rim(i, 0.319, s * 0.022),
          black,
        )
        b.quad(
          rim(i, 0.319, s * 0.022),
          rim(i + 1, 0.319, s * 0.022),
          rim(i + 1, 0.301),
          rim(i, 0.301),
          steel,
        )
      }
      if (i % 2 === 0) pipe(rim(i, 0, 0.025), rim(i + 0.62, 0.306), 0.0035, steel)
      if (i < 6 || i > 17)
        b.quad(
          rim(i, 0.365, -0.031),
          rim(i + 1, 0.365, -0.031),
          rim(i + 1, 0.365, 0.031),
          rim(i, 0.365, 0.031),
          iron,
        )
    }
    pipe(at(z, 0.343, -0.068), at(z, 0.343, 0.068), 0.035, steel)
  }
  pipe(at(-0.215, 0.319), at(-0.298, 0, 0.19), 0.013, iron)
  pipe(rear, post, 0.016)
  pipe(rear, crank, 0.021)
  pipe(crank, post, 0.026)
  pipe(crank, at(0.325, 0.665), 0.028)
  pipe(basket ? at(-0.119, 0.53) : post, at(0.299, 0.772), 0.023)
  pipe(front, at(0.289, 0.81), 0.023)
  pipe(at(0.289, 0.81), at(0.24, 1.008), 0.018, steel)
  pipe(at(0.24, 1.008), at(0.334, 1.02), 0.019, steel)
  pipe(at(0.334, 1.02, -0.23), at(0.334, 1.02, 0.23), 0.018, steel)
  for (const side of [-1, 1]) {
    pipe(at(0.334, 1.02, side * 0.23), at(0.19, 1.074, side * 0.28), 0.026, leather)
    pipe(at(-0.05, 0.289, 0.085 * side), at(-0.05, 0.289 + 0.16 * side, 0.085 * side), 0.016, steel)
    pipe(
      at(-0.05, 0.289 + 0.16 * side, 0.075 * side),
      at(-0.05, 0.289 + 0.16 * side, 0.179 * side),
      0.027,
      black,
    )
  }
  pipe(post, at(-0.23, 0.936), 0.02, steel)
  b.box(-0.103, 0.94, -0.236, 0.165, 0.058, 0.222, leather)
  b.box(-0.027, 0.294, -0.284, 0.072, 0.077, 0.55, iron)
  pipe(at(-0.05, 0.289, -0.066), at(-0.05, 0.289, 0.066), 0.1, iron)
  pipe(rear, at(-0.68, 0.74), 0.012, iron)
  pipe(at(-0.76, 0.74), at(-0.32, 0.74), 0.021, iron)
  b.box(-0.073, 0.717, -0.759, 0.066, 0.059, 0.046, 0xd5351b)
  b.box(-0.074, 0.744, 0.423, 0.078, 0.073, 0.064, 0xffe6af)
  if (basket) {
    for (const y of [0.743, 0.845, 0.933]) {
      for (const side of [-1, 1]) {
        pipe(at(0.525 + side * 0.135, y, -0.178), at(0.525 + side * 0.135, y, 0.178), 0.013, leather)
        pipe(at(0.39, y, side * 0.178), at(0.66, y, side * 0.178), 0.013, leather)
        for (let i = 0; i < 5; i++)
          if (y === 0.743) {
            const z = 0.39 + 0.0675 * i
            pipe(at(z, y, side * 0.178), at(z, 0.94, side * 0.178), 0.009, leather)
          }
      }
    }
    b.box(-0.078, 0.734, 0.525, 0.35, 0.028, 0.27, leather)
  }
}
function cityBike(b: Builder) {
  bicycle(b, 0x296f73, true)
}
function roadster(b: Builder) {
  bicycle(b, 0xb14a30, false)
}

/** Red and white cloth, tensioned along the hoist and curling towards the fly. */
function flag(b: Builder) {
  b.beam([0, 0, 0], [0, 6.51, 0], 0.06, steel, 7)
  b.beam([0, 0, 0], [0, 0.37, 0], 0.116, iron, 7)
  b.beam([0, 6.5, 0], [0, 6.6, 0], 0.086, 0xd2ac61, 7)
  const at = (i: number, j: number): Vec => {
    const t = i / 10
    return [
      0.06 + t * 1.72,
      6.39 - j * 0.51 - 0.24 * t * t + Math.sin(7 * t) * 0.049,
      -0.96 * t + Math.sin(10 * t - j * 0.36) * t * 0.25,
    ]
  }
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 2; j++)
      b.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), j === 0 ? 0xc92831 : 0xfffaeb)
}

export function riverfront(a: Side, index: number, props: QuayBatches, people: Walker[], lamps?: XYZ[]) {
  const { p, water } = a
  const yaw = Math.atan2(water.dx, water.dz)
  const at = (d: number, s = 0): XYZ => offset(water, -d, p.y, s)
  const zone = p.z > 237 && p.z < 644
  // Only one use per bay, with a clear path to the landing bridges.
  if (zone && [2, 18, 26, 38, 61, 75, -10].includes(index)) {
    const bike = at(0.75)
    props.add(index % 3 ? cityBike : roadster, bike, yaw, 78)
    props.shade(bike, yaw, 0.63, 2.24)
  } else if ((index + 315) % 21 === 6) {
    props.add(rescue, at(0.58), yaw, 125)
    props.shade(at(0.58), yaw, 0.72, 0.69)
  } else if (index % 9 === 1 && p.z >= 324 && p.z < 925) {
    const foot = at(0.91)
    props.add(lamp, foot, yaw, 262)
    lamps?.push({ ...foot, y: foot.y + 4.18 })
    props.shade(at(0.91), yaw, 0.69, 0.66)
  } else if ((index + 360) % (zone ? 5 : 12) === 3 && a.rail > 5.6) {
    people.push({ ...at(0.99), action: 'stand', heading: yaw + Math.PI * 0.5 - 0.19 })
    if (index % 3 !== 0)
      people.push({ ...at(1.14, 0.96), action: 'stand', heading: yaw + Math.PI * 0.5 + 0.65 })
  }
}

function lamp(b: Builder) {
  b.beam([0, 0, 0], [0, 3.98, 0], 0.067, iron, 6)
  b.beam([0, 0, 0], [0, 0.57, 0], 0.114, iron, 6)
  b.beam([0, 3.87, 0], [0, 3.97, 0], 0.136, iron, 8)
  for (let i = 0; i < 8; i++) {
    const p = (j: number, r: number, h: number): Vec => [
      r * Math.sin((j * Math.PI) / 4),
      h,
      r * Math.cos((j * Math.PI) / 4),
    ]
    b.quad(
      p(i, 0.112, 3.963),
      p(i + 1, 0.112, 3.963),
      p(i + 1, 0.236, 4.36),
      p(i, 0.236, 4.36),
      0xf9eed6,
    )
  }
  b.beam([0, 4.34, 0], [0, 4.44, 0], 0.286, iron, 8)
}

function globeLight(b: Builder) {
  b.beam([0, 0, 0], [0, 4, 0], 0.065, steel, 6)
  b.beam([0, 0, 0], [0, 0.54, 0], 0.102, iron, 6)
  b.beam([0, 3.91, 0], [0, 4, 0], 0.137, iron, 6)
  turned(
    b,
    0,
    0,
    Array.from({ length: 7 }, (_, i) => {
      const a = (i * Math.PI) / 6
      return [4.24 - 0.29 * Math.cos(a), 0.29 * Math.sin(a), 0xfff9e9]
    }),
    9,
  )
}

export function upperVisitors(
  a: Side,
  index: number,
  props: QuayBatches,
  people: Walker[],
  lamps?: XYZ[],
) {
  const yaw = Math.atan2(a.p.dx, a.p.dz)
  if (index >= 12 && index < 88 && index % 3 === 0 && (index < 52 || index > 54)) {
    props.add(flowerBox, atLevel(a, 0.128, 0.869), yaw, 123, 33)
  }
  if ([10, 13, 16, 46, 49, 56, 81].includes(index)) {
    props.add(flag, atLevel(a, 1.06, 0.018), yaw, 308)
  } else if (index % 4 === 0 && (!a.step || a.site)) {
    const foot = atLevel(a, 1.12, 0.018)
    props.add(globeLight, foot, yaw, 292)
    lamps?.push({ ...foot, y: foot.y + 4.24 })
  } else if ((index + 350) % 7 === 3) {
    people.push({ ...atLevel(a, 1.28, 0.018), action: 'stand', heading: yaw + 1.46 })
    if (index % 3 === 0)
      people.push({ ...atLevel(a, 1.31, 0.018, 0.96), action: 'stand', heading: yaw + 2.27 })
  }
}
