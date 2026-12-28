import type { Circuit } from '../world/course'
import { clamp, offset, seeded } from '../world/path'
import { forest, profile, type Ground } from './clearance'

// Three vec4s per instance. The last component is the outer fade distance.
export const stride = 12
export const stripLength = 8
export const horizon = 46
export const contactRange = 12
export const fern = 10,
  litter = 12
export const batch = (tile: number) => (tile < fern ? 0 : tile < litter ? 1 : 2)
type Clear = (x: number, z: number, radius: number) => boolean

// Low open turf on the tower side, the sandy side of the Krone and the
// descents to the river. Keep the low lines of sight to the boats open.
function clearing(s: number, side: number) {
  if (side > 0) return 0
  if (s < 6650) return 0.7
  if (s > 11060 && s < 11500) return 1
  if ((s > 8260 && s < 8610) || (s > 9570 && s < 10150) || (s > 13370 && s < 15620)) return 0.92
  return 0
}

/** Each strip owns patch centres, not clipped rectangles. Adjacent patches
 * can interleave and the result is independent of which way we approach. */
export function scatter(course: Circuit, s: number, ground: Ground, clear: Clear) {
  const packed: number[] = []
  if (!forest(s)) return new Float32Array()
  const random = seeded(Math.imul(s, 0x762445e7) ^ 0x62ac15bd)
  const signed = () => random() * 2 - 1

  function plant(
    x: number,
    z: number,
    r: number,
    h: number,
    tile: number,
    warmth: number,
    light: number,
    range: number,
  ) {
    const angle = random() * Math.PI * 2
    const limit = range * (0.78 + 0.22 * random())
    const radius = r + 0.055 * h
    if (!clear(x, z, radius)) return
    const y = ground(x, z)
    if (!(y > 0.32 && Number.isFinite(y))) return
    const east = ground(x + r, z),
      west = ground(x - r, z),
      north = ground(x, z - r),
      south = ground(x, z + r)
    const dx = (east - west) / (2 * r),
      dz = (south - north) / (2 * r)
    if (!(Math.min(east, west, north, south) > 0.2 && dx * dx + dz * dz < 0.72 ** 2)) return
    const uneven = Math.max(Math.abs(east + west - 2 * y), Math.abs(north + south - 2 * y)) * 0.5
    if (uneven > (tile >= litter ? 0.012 : 0.05 + h * 0.16)) return
    packed.push(x, y, z, h, r * Math.cos(angle), r * Math.sin(angle), dx, dz, tile, warmth, light, limit)
  }

  for (const side of [-1, 1]) {
    const open = clearing(s, side)
    const tower = open === 1
    const phase = s * 0.093 + side * 2.7
    const lush = tower ? 0.82 : 0.56 + 0.24 * Math.sin(phase) + 0.2 * Math.sin(s * 0.031 - side * 0.57)
    const dry = clamp(0.24 + 0.27 * open + 0.22 * Math.sin(phase * 0.53) - 0.09 * lush, 0, 1)
    // The foreshore has jetties and the houses north of Stößensee sit
    // close to the Chaussee. Contract both shoulders beyond the underpass.
    const depth = s > 15500 ? 3 : tower ? 11 : side < 0 && open > 0.8 ? 5.5 : 8
    for (let group = 0; group < 32; group++) {
      const along = s + signed() * stripLength * 0.5
      const axis = course.at(along, 3.8)
      const w = profile(along)
      const edge = side < 0 ? w.shoulder - w.left : Math.max(2.65, w.shoulder + w.right)
      const near = group < 10
      const duff = group >= 25
      const rosette = group >= 22 && !duff
      const distance = duff
        ? 0.18 + random() ** 2 * 2.6
        : near
          ? 0.16 + random() ** 1.45 * 1.43
          : 0.52 + random() * (depth - 0.52)
      const roll = random()
      const meadow = near || random() < open
      if (rosette && (open > 0.8 || random() > 0.55 + 0.44 * lush - 0.55 * open)) continue
      let tile = random() < dry + 0.2 ? 2 : 0
      let base = near ? 0.232 : tower ? 0.45 : 0.37
      if (duff) tile = litter
      else if (rosette) {
        tile = fern
        base = 0.61
      } else if (roll < (meadow ? 0.066 : 0.035)) {
        tile = 8
        base = 0.46
      } else if (!meadow && roll < 0.38) {
        tile = 4
        base = 0.58
      } else if (!meadow && roll < 0.7) {
        tile = 6
        base = 0.42
      }
      const scale = (0.68 + 0.56 * random()) * (0.86 + 0.25 * lush)
      const stature = base * scale * (1 - 0.18 * open)
      const length = (near ? 1.32 : 1.75) * (0.52 + random())
      const lean = signed() * (near ? 0.31 : 0.91)
      const warmth = clamp(dry + 0.26 * signed(), 0, 1)
      const light = (0.63 + 0.47 * random()) * (0.91 + 0.16 * open)
      const count = duff
        ? 2 + random() * 5
        : rosette
          ? 3 + random() * 5
          : (near ? 9 : 13) * (0.4 + 0.56 * lush + 0.57 * random())
      for (let j = 0; j < count; j++) {
        const t = signed()
        const h = stature * (0.66 + 0.6 * random()) * (1 - 0.23 * t * t)
        const r = duff
          ? 0.14 + random() * 0.23
          : rosette
            ? Math.min(0.78, h * (0.78 + 0.45 * random()))
            : Math.min(0.59, 0.16 + random() * 0.17 + h * 0.46)
        const gap = distance + lean * t + signed() * (near ? 0.42 : duff ? 0.65 : 1.14)
        if (gap > depth || gap < -0.08) continue
        const p = offset(axis, side * (edge + r + gap), 0, t * length)
        const variant = duff ? litter + (random() < 0.16 ? 1 : 0) : tile + (random() < 0.5 ? 1 : 0)
        const hue = clamp(warmth + 0.13 * signed(), 0, 1)
        const gain = light * (0.79 + 0.39 * random())
        const range = duff ? 15 : rosette ? 32 : near ? 29 : horizon
        plant(p.x, p.z, r, duff ? r : h, variant, hue, gain, range)
      }
    }
  }
  // Taller, sun-bleached sweeps break up the bare cut below the tower.
  // Leave the near edge mown and the silhouette of the hill intact.
  if (clearing(s, -1) === 1) {
    for (let i = 0; i < 6; i++) {
      const along = s + signed() * stripLength * 0.5
      const axis = course.at(along, 3.8)
      const w = profile(along)
      const edge = w.left - w.shoulder
      const depth = 1.5 + random() * 7.8
      const slant = signed() * 1.4
      const height = 0.29 + 0.18 * random()
      for (let j = 0; j < 20; j++) {
        const t = signed()
        const p = offset(axis, edge - depth - slant * t - signed() * 0.89, 0, t * 3.2)
        const r = 0.39 + 0.18 * random()
        const h = height * (0.73 + 0.49 * random()) * (1 - 0.28 * t * t)
        plant(
          p.x,
          p.z,
          r,
          h,
          random() < 0.7 ? 2 : 1,
          0.45 + 0.37 * random(),
          0.85 + 0.28 * random(),
          horizon,
        )
      }
    }
  }
  return new Float32Array(packed)
}
