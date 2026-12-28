import { bollard, buoy, enamel, ivory, rail, rubber, steel, teak } from '../riverlife/fittings'
import type { Builder, Vec } from '../riverlife/geometry'
import { clamp, mix, seeded } from '../world/path'
import { sill, terminals, type Ground, type Landing } from './crossing'
import { cream, navy, scarlet, yellow } from './ship'

const stone = 0xb6aea1,
  asphalt = 0x5c6061
const sides = [-1, 1]

// Local coordinates along the two OSM approaches (see README). Keep the
// existing east-side curbs, signal, hut and guide piles in kaiserswerth.
function alignment(p: Landing) {
  const points = p.east
    ? [
        [-2882, -7427],
        [-2869, -7398],
        [-2842, -7332],
      ]
    : [[-3235.8, -7650.6]]
  return [
    [0, 0],
    ...points.map(([x, z]) => [
      (x - p.x) * p.dz - (z - p.z) * p.dx,
      (x - p.x) * p.dx + (z - p.z) * p.dz,
    ]),
  ]
}

export const exclusions = terminals({}).flatMap((p) => {
  const line = alignment(p)
  const result = []
  for (let i = 1; i < line.length; i++) {
    const [x0, z0] = line[i - 1],
      [x1, z1] = line[i]
    const n = Math.ceil((z1 - z0) / 12)
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const x = mix(x0, x1, k / n),
        z = mix(z0, z1, k / n)
      result.push({ x: p.x + x * p.dz + z * p.dx, z: p.z - x * p.dx + z * p.dz, radius: 11 })
    }
  }
  return result
})

/** The tarmac is also the collision surface used by the queue. Smooth a
 * metre-sampled terrain envelope in both directions to bridge the cut bank. */
export function approach(p: Landing, ground: Ground) {
  const line = alignment(p)
  const length = Math.floor(line.at(-1)![1])
  const center: number[] = [],
    height: number[] = []
  const sample = (x: number, z: number) => ground(p.x + x * p.dz + z * p.dx, p.z - x * p.dx + z * p.dz)
  const stoneTop = p.east
    ? [
        sill,
        Math.max(1.11, ground(-2882, -7427)) + 0.305,
        ground(-2869, -7398) + 0.295,
        ground(-2842, -7332) + 0.245,
      ]
    : [sill, sill]
  let i = 1
  for (let s = 0; s <= length; s++) {
    if (s > line[i][1]) i++
    const [a, u] = line[i - 1],
      [b, v] = line[i]
    const t = (s - u) / (v - u)
    const x = mix(a, b, t)
    const terrain = Math.max(sample(x, s), sample(x - 3.5, s), sample(x + 3.5, s))
    center.push(x)
    height.push(Math.max(terrain + 0.105, mix(stoneTop[i - 1], stoneTop[i], t) + 0.048))
  }
  for (let s = length - 1; s >= 0; s--) height[s] = Math.max(height[s], height[s + 1] - 0.12)
  height[0] = sill
  for (let s = 1; s <= length; s++)
    height[s] = clamp(height[s], height[s - 1] - 0.12, height[s - 1] + 0.12)
  const profile = height.map((h, s) =>
    s > 0 && s < length ? (height[s - 1] + 2 * h + height[s + 1]) / 4 : h,
  )
  function at(s: number, x = 0, y = 0): Vec {
    const j = clamp(Math.floor(s), 0, length - 1)
    return [x + mix(center[j], center[j + 1], s - j), y + mix(profile[j], profile[j + 1], s - j), s]
  }
  // Existing signal faces the Fährerweg, at a world-space rather than local angle.
  const light: Vec = p.east
    ? [-2885, ground(-2885, -7418) + 6.14, -7417.71]
    : [p.x + 5.23 * p.dz + 24 * p.dx, at(24)[1] + 4.61, p.z - 5.23 * p.dx + 24 * p.dz]
  return { p, length, at, light }
}

type Road = ReturnType<typeof approach>

function waitingArea(b: Builder, road: Road) {
  const { at } = road
  const y = at(39)[1]
  // Low glazed shelter, roof fascia, bench and timetable case.
  b.box(6.11, y - 0.51, 42, 3.54, 1.04, 9.3, stone)
  b.box(6.11, y + 2.99, 42, 3.64, 0.21, 7.81, navy)
  b.box(6.11, y + 3.11, 42, 3.7, 0.1, 7.85, steel)
  b.box(7.43, y + 1.48, 42, 0.16, 2.96, 7.06, cream)
  for (const z of [38.53, 45.47]) {
    b.box(4.79, y + 1.49, z, 0.13, 2.98, 0.14, navy)
    b.pane([4.86, y + 0.3, z], [7.38, y + 0.3, z], [7.38, y + 2.84, z], [4.86, y + 2.84, z], 0x7e9c9b)
    b.pane([7.38, y + 0.3, z], [4.86, y + 0.3, z], [4.86, y + 2.84, z], [7.38, y + 2.84, z], 0x7e9c9b)
    b.box(6.04, y + 1.34, z, 2.79, 0.084, 0.093, steel)
  }
  if (!b.detail) return
  b.box(6.83, y + 0.53, 41, 0.65, 0.14, 3.91, teak)
  for (const z of [39.34, 42.66]) b.box(6.83, y + 0.26, z, 0.43, 0.48, 0.15, rubber)
  b.box(7.26, y + 1.62, 44.22, 0.19, 1.46, 1.75, navy)
  b.box(7.14, y + 1.64, 44.22, 0.094, 1.13, 1.53, ivory, 0.4)
  for (let i = 0; i < 5; i++) b.box(7.08, y + 1.94 - 0.14 * i, 44.22, 0.04, 0.055, 1.13, steel)
}

function west(b: Builder, road: Road) {
  const { at } = road
  waitingArea(b, road)
  for (const side of sides) {
    const x = side * 6.92
    for (const [a, c, color] of [
      [-1.6, 3.72, 0x714638],
      [3.72, 4.38, ivory],
      [4.38, 4.86, scarlet],
    ]) {
      b.beam([x, a, -4.75], [x, c, -4.75], 0.413, color, b.detail ? 12 : 6)
    }
    b.beam([x, 0.64, -4.75], [x, 1.6, -4.75], 0.49, rubber, 8)
    const u = side * 4.29
    for (const s of [0, 6, 12, 18, 24, 30, 36, 48, 60, 72, 84]) {
      const [x, y, z] = at(s, u)
      b.box(x, y + 0.51, z, 0.135, 1.17, 0.146, ivory)
      b.box(x, y + 0.89, z, 0.144, 0.27, 0.15, rubber)
      if (b.detail === 2) b.box(x, y + 0.9, z + 0.083, 0.1, 0.11, 0.015, yellow)
    }
    for (const s of [31, 70]) {
      const [x, y, z] = at(s, side * 5.2)
      b.beam([x, y - 1.4, z], [x, y + 6.6, z], 0.086, steel, 6)
      b.beam([x, y + 6.55, z], [x - side * 1.41, y + 7, z], 0.085, steel, 6)
      b.box(x - side * 1.5, y + 7, z, 0.98, 0.18, 0.39, rubber)
      b.lenses.push([x - side * 1.5, y + 6.88, z])
      b.box(x - side * 1.5, y + 6.88, z, 0.93, 0.068, 0.37, ivory)
    }
    if (!b.detail) continue
    for (const s of [8, 17]) {
      const [x, y, z] = at(s, side * 4.72)
      bollard(b, x, y, z, rubber)
      b.box(x, y - 0.36, z, 0.96, 0.81, 1.12, stone)
    }
    rail(b, [at(48, u), at(60, u), at(73, u), at(85, u)], 0.91, steel)
    const random = seeded(side + 143)
    for (let j = 0; j < 68; j++) {
      const s = random() * 21 - 5,
        x = side * (4.42 + random() * 1.7)
      const h = at(s)[1] - 0.65 - (Math.abs(x) - 4.42) * 0.58
      b.beam(
        [x, h - 0.82, s],
        [x + random() * 0.41, h + 0.34 * random(), s + 0.24],
        0.38 + random() * 0.31,
        [0x837b6e, 0x726f68, 0x575659, 0x665d54][j % 4],
        5,
      )
    }
  }
  const h = at(24)[1]
  b.beam([5.23, h - 1, 23.72], [5.23, h + 4.3, 23.72], 0.106, steel, 8)
  b.box(5.23, h + 4.3, 23.89, 0.83, 1.43, 0.26, rubber)
  b.box(5.23, h + 4.3, 23.9, 0.94, 1.54, 0.088, ivory)
  const y = at(57)[1]
  b.beam([5, y - 0.83, 57], [5, y + 4.2, 57], 0.082, steel, 6)
  b.box(5, y + 3.48, 57, 1.54, 1.56, 0.15, ivory)
  b.box(5, y + 3.48, 57.09, 1.39, 1.41, 0.054, navy)
  // White ferry pictogram above two wave marks.
  b.box(5, y + 3.32, 57.14, 1.11, 0.16, 0.031, ivory)
  b.box(5.22, y + 3.56, 57.14, 0.42, 0.41, 0.031, ivory)
  for (const d of [-0.35, 0.35]) b.box(5 + d, y + 3.84, 57.14, 0.077, 0.3, 0.031, ivory)
  b.box(5, y + 3.03, 57.14, 1.12, 0.061, 0.031, ivory)
  buoy(b, -4.46, at(18)[1] + 0.72, 18)
}

export function shore(b: Builder, road: Road) {
  const { at, p, length } = road
  const width = p.east ? 3.77 : 4.54
  const step = b.detail === 2 ? 1 : 2
  for (let j = 0; j < length; j += step) {
    const k = Math.min(length, j + step)
    const band = (l: number, r: number, h: number, c: number) => {
      b.quad(at(j, l, h), at(k, l, h), at(k, r, h), at(j, r, h), c)
    }
    band(-width, width, 0, p.east ? 0x746e64 : j < 36 ? 0x807d75 : asphalt)
    for (const side of sides) {
      // Skirt the exposed cut under the stone shoulders. The eastern
      // wearing course lies between, and slightly above, the old curbs.
      const x = width * side
      const a = at(j, x),
        c = at(k, x)
      const low = (v: Vec): Vec => [
        v[0] + side * (p.east ? 1.54 : 0.42),
        v[2] < 17 ? -1.35 : v[1] - 1.25,
        v[2],
      ]
      if (side > 0) b.quad(low(c), low(a), a, c, stone, 0.42, 1)
      else b.quad(low(a), low(c), c, a, stone, 0.42, 1)
      if (!p.east) band(x - Math.max(0, side * 0.46), x - Math.min(0, side * 0.46), 0.017, stone)
    }
    if (!b.detail) continue
    if (j % 6 < 3) band(-0.066, 0.066, 0.028, ivory)
    for (const side of sides) {
      const x = side * 2.52
      band(x - 0.042, x + 0.042, 0.023, j < 22 ? yellow : cream)
    }
    if (j % 4 === 0 && j < 36) b.beam(at(j, -width, 0.013), at(j, width, 0.013), 0.031, 0x554f48)
  }
  const toe = p.east ? -0.35 : -5.5
  const y = p.east ? 0.42 : -0.62
  b.quad([-width, y, toe], at(0, -width), at(0, width), [width, y, toe], stone)
  if (!p.east) {
    for (const side of sides) {
      const x = width * side
      const a: Vec = [x, y, toe],
        c = at(0, x)
      const u: Vec = [x, -1.35, toe],
        v: Vec = [x + side * 0.42, -1.35, 0]
      if (side > 0) b.quad(v, u, a, c, stone)
      else b.quad(u, v, c, a, stone)
    }
    west(b, road)
  }
  b.quad(at(21, 0.08, 0.04), at(21.33, 0.08, 0.04), at(21.33, 3.63, 0.04), at(21, 3.63, 0.04), ivory)
}
