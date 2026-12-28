import { seeded } from '../world/path'

export type Ground = (x: number, z: number) => number
export const stride = 12
export const horizon = 168

// The sampler describes the finest alternating triangles. As the terrain
// recedes it removes edge midpoints first, then cell centres. Both heights
// at the given half cell size, before and after dropping the centre.
export function planes(ground: Ground, x: number, z: number, d: number) {
  const u = Math.floor(x / (2 * d)),
    v = Math.floor(z / (2 * d))
  const a = (2 * u + 1) * d,
    b = (2 * v + 1) * d
  const px = x - a,
    pz = z - b
  const vertical = Math.abs(px) > Math.abs(pz)
  const ax = vertical ? Math.sign(px) * d : 0,
    az = vertical ? 0 : Math.sign(pz) * d
  const edge = Math.max(Math.abs(px), Math.abs(pz)) / d
  const side = (vertical ? pz : px) / d
  const p = ground(a + ax - (vertical ? 0 : d), b + az - (vertical ? d : 0))
  const q = ground(a + ax + (vertical ? 0 : d), b + az + (vertical ? d : 0))
  const base = 0.5 * ((edge - side) * p + (edge + side) * q)
  const mid = base + (1 - edge) * ground(a, b)
  const sign = (u ^ v) & 1 ? -1 : 1
  const coarse = base + (1 - edge) * 0.5 * (ground(a - d, b - sign * d) + ground(a + d, b + sign * d))
  return { mid, coarse }
}

// Check both planes at each scale and fade early where a crumbling bank would
// pull the soil away from the crown or bury most of a short plant.
function grounded(ground: Ground, x: number, z: number, y: number, h: number, range: number) {
  // Below the waterline the plane itself hides the base, even on a
  // smoothed bed. Only an upward intrusion could hide the emergent part.
  const high = Math.max(0, y) + 0.36 * h,
    low = y > 0.14 ? y - 0.14 : -Infinity
  for (let d = 1; d <= 8; d *= 2) {
    const { mid, coarse } = planes(ground, x, z, d)
    if (mid > high || mid < low || coarse > high || coarse < low) {
      // Minimum split radii in havel-terrain/lod, including the morph
      // interval and the shared six-metre allowance for mesh updates.
      return Math.min(range, Math.max(14, 0.76 * 18 * d - 6 - d))
    }
    if (range <= 0.76 * 36 * d - 6 - 2 * d) break
  }
  return range
}

// [x, z, radius] in dm, followed by the community from tools/schilf/survey.py.
// 0 fringe, 1 mapped reed bed, 2 meadow, 3 willow, 4 floating leaves.
export function grow([east, south, size, kind]: number[], ground: Ground) {
  const rand = seeded(Math.imul(east, 0x2343d529) ^ Math.imul(south, 0x6ab89d03))
  const radius = size / 10
  const wet = kind < 2,
    willow = kind === 3,
    lily = kind === 4
  const count = Math.ceil(radius * radius * [1.75, 1.87, 1.62, 1.38, 2.5][kind])
  const phase = rand() * Math.PI * 2
  const warmth = rand()
  const bloom = rand() < 0.23
  const stature = (0.72 + rand() * 0.36) * [1.83, 2.1, 0.78, 1.87, 1][kind]
  const plants: number[] = []
  for (let i = 0; i < count; i++) {
    const t = Math.sqrt((i + 0.38) / count)
    const angle = phase + 2.39996 * i + rand() * 0.4
    const skirt = willow && t > 0.72
    const h = (skirt ? 0.76 : stature) * (1.14 - 0.36 * t * t) * (0.78 + rand() * 0.42)
    const width = (wet ? 0.71 : willow && !skirt ? 1.23 : lily ? 0.2 : 0.87) * (0.69 + rand() * 0.5)
    // Includes both curved fans, the tilted tips and maximum wind offset.
    const r = Math.min(width, radius - 0.15)
    const spread = t * (radius - r - 0.15) * (0.79 + 0.21 * Math.sin(angle * 3 + phase))
    const x = east / 10 + Math.cos(angle) * spread
    const z = south / 10 + Math.sin(angle) * spread
    const y = ground(x, z)
    if (!Number.isFinite(y)) continue
    const sample = 0.55 * r
    const a = ground(x - sample, z),
      b = ground(x + sample, z)
    const c = ground(x, z - sample),
      d = ground(x, z + sample)
    const dx = (b - a) / (2 * sample),
      dz = (d - c) / (2 * sample)
    const error = Math.max(Math.abs(a + b - 2 * y), Math.abs(c + d - 2 * y))
    if (!(error < 0.17 && dx * dx + dz * dz < 0.66 ** 2)) continue
    const light = (willow ? 0.55 : 0.71) + 0.31 * rand()
    const heading = rand() * 6.283
    const reach = 0.82 + 0.18 * rand()
    let tile, range
    if (lily) {
      if (Math.max(a, b, c, d, y) > -0.19) continue
      tile = 4
      range = 96
    } else if (wet) {
      if (y < -0.61 || y > 0.29) continue
      tile = (bloom ? 2 : 0) + (rand() < 0.5 ? 0 : 1)
      range = horizon
    } else {
      if (Math.min(a, b, c, d, y) < 0.09 || y > 23) continue
      if (willow && !skirt) {
        tile = rand() < 0.5 ? 14 : 15
        range = 151
      } else {
        tile = (bloom && rand() < 0.38 ? 12 : warmth > 0.86 ? 10 : 8) + (rand() < 0.5 ? 0 : 1)
        range = 103
      }
    }
    const limit = lily ? reach * range : grounded(ground, x, z, y, h, reach * range)
    if (limit <= 14) continue
    plants.push(
      x,
      y,
      z,
      h,
      r * Math.cos(heading),
      r * Math.sin(heading),
      dx,
      dz,
      tile,
      warmth,
      light,
      limit,
    )
  }
  return new Float32Array(plants)
}
