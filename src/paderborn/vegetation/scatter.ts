import type { Circuit } from '../../world/course'
import { clamp, offset, seeded } from '../../world/path'
import { contactRange, fern, litter, stride } from '../../waldgrund/scatter'
import { town } from '../road'
import { streets } from '../streets.json'
import { parcelAt } from './fields'
import type { Exclusion, Ground } from './plan'
import { cover, edges, station } from './roadside.json'

export { contactRange, stride }

/** Metres. Undergrowth only appears close to the rider. */
export const HORIZON = 46
export const RANGE = { sward: 29, meadow: 40, crop: HORIZON, fern: 34, litter: 16 }
/** Patches of plants per strip and side. */
export const PATCHES = 44
/** Outer edge of gravel verge and pavement, seen from the riding line. */
export const VERGE = { country: 2.78, town: 5 }
/** Closer than this, everything stays as low as a mown verge. Spectators stand here. */
export const MOWN = 6.7
export const MOWN_HEIGHT = 0.26
export const HERB_HEIGHT = 0.19
/** Half a drill row in metres, matches the pattern of the ground shader. */
const DRILL = { stubble: 0.5, grain: 0.5, green: 0.75 }

export const strips = cover.length
export const length = station
const bands = edges.length - 1

/** Land cover beside the riding line, from OSM, the aerial image and the canopy. */
export function coverAt(strip: number, side: number, metres: number) {
  let band = 0
  while (band < bands - 1 && metres >= edges[band + 1]) band++
  return cover[strip][side < 0 ? band : bands + band]
}

type Clear = (x: number, z: number, radius: number) => boolean
const size = 16
const cell = (v: number) => Math.floor(v / size)
const key = (i: number, j: number) => i * 65536 + j

/** Side roads and reserved places. Houses and squares are already missing in the cover table. */
export function clearance(exclusions: readonly Exclusion[]): Clear {
  const grid = new Map<number, number[]>()
  function add(x0: number, z0: number, x1: number, z1: number, radius: number) {
    const r = radius + 1
    for (let i = cell(Math.min(x0, x1) - r); i <= cell(Math.max(x0, x1) + r); i++)
      for (let j = cell(Math.min(z0, z1) - r); j <= cell(Math.max(z0, z1) + r); j++) {
        const list = grid.get(key(i, j))
        if (list) list.push(x0, z0, x1 - x0, z1 - z0, radius)
        else grid.set(key(i, j), [x0, z0, x1 - x0, z1 - z0, radius])
      }
  }
  for (const [width, ...p] of streets)
    for (let i = 2; i < p.length; i += 2)
      add(p[i - 2] / 10, p[i - 1] / 10, p[i] / 10, p[i + 1] / 10, width / 2 + 0.1)
  for (const { x, z, radius } of exclusions) add(x, z, x, z, radius)
  return (x, z, radius) => {
    const list = grid.get(key(cell(x), cell(z)))
    if (!list) return true
    for (let i = 0; i < list.length; i += 5) {
      const u = x - list[i],
        v = z - list[i + 1],
        dx = list[i + 2],
        dz = list[i + 3]
      const t = clamp((u * dx + v * dz) / (dx * dx + dz * dz || 1), 0, 1)
      if ((u - t * dx) ** 2 + (v - t * dz) ** 2 < (radius + list[i + 4]) ** 2) return false
    }
    return true
  }
}

/** Plants of one strip, three vec4 each as in src/waldgrund/scatter.ts. Independent of the direction
 * of travel. Tiles: 0–1 grass, 2–3 dry grass, 4–5 nettles, 6–7 broad leaves, 8–9 flowers. */
export function scatter(
  course: Circuit,
  strip: number,
  ground: Ground,
  clear: Clear,
  gap: (x: number, z: number) => number,
) {
  const s = (strip + 0.5) * length
  const random = seeded(Math.imul(strip + 1, 0x5f356495) ^ 0x2c1b3c6d)
  const signed = () => random() * 2 - 1
  const packed: number[] = []
  if (s >= course.length || course.viaduct(s - 5) || course.viaduct(s) || course.viaduct(s + 5))
    return new Float32Array()
  const verge = town(s - length) || town(s) || town(s + length) ? VERGE.town : VERGE.country

  function plant(
    x: number,
    z: number,
    r: number,
    h: number,
    tile: number,
    warmth: number,
    light: number,
    range: number,
    turn = random() * Math.PI * 2,
  ) {
    const limit = range * (0.78 + 0.22 * random())
    const radius = r + 0.055 * h
    // Bends bring the other end of the road close. Measure against the whole line.
    if (gap(x, z) < verge + radius || !clear(x, z, radius)) return
    const y = ground(x, z)
    const east = ground(x + r, z),
      west = ground(x - r, z),
      north = ground(x, z - r),
      south = ground(x, z + r)
    const dx = (east - west) / (2 * r),
      dz = (south - north) / (2 * r)
    if (!(dx * dx + dz * dz < 0.72 ** 2)) return
    const uneven = Math.max(Math.abs(east + west - 2 * y), Math.abs(north + south - 2 * y)) * 0.5
    if (uneven > (tile >= litter ? 0.014 : 0.05 + h * 0.16)) return
    packed.push(x, y, z, h, r * Math.cos(turn), r * Math.sin(turn), dx, dz, tile, warmth, light, limit)
  }

  for (const side of [-1, 1]) {
    const phase = s * 0.071 + side * 1.9
    const lush = 0.58 + 0.22 * Math.sin(phase) + 0.2 * Math.sin(s * 0.027 - side * 0.7)
    for (let patch = 0; patch < PATCHES; patch++) {
      const along = s + signed() * length * 0.55
      // Two thirds of the patches line the road, where the wheels pass closest.
      const near = patch < PATCHES * 0.6
      const d = verge + (near ? random() ** 1.5 * 5 : 2.5 + random() ** 1.5 * 36)
      const roll = random(),
        tone = random(),
        shade = random(),
        extent = random()
      const letter = coverAt(strip, side, d)
      if (letter === 'p') continue
      const axis = course.at(along, 3.8)
      const mown = d < MOWN
      const field = letter === 'f' && d > verge + 2.6
      const middle = offset(axis, side * d)
      const parcel = field ? parcelAt(middle.x, middle.z) : undefined
      if (parcel?.crop === 'soil') continue
      const wood = letter === 'w',
        lawn = letter === 'l'

      let tile = roll < 0.24 - 0.1 * lush ? 2 : 0
      let height = 0.23,
        count = 10 + 6 * lush,
        spread = near ? 0.55 : 1.1,
        range = near ? RANGE.sward : RANGE.meadow
      if (parcel) {
        // Standing crops keep their distance and grow in the drill rows.
        tile = parcel.crop === 'green' ? 6 : 2
        height = parcel.crop === 'stubble' ? 0.15 : parcel.crop === 'grain' ? 0.62 : 0.34
        count = 15
        spread = 1.7
        range = RANGE.crop
      } else if (wood) {
        if (roll < 0.34) tile = litter
        else if (!mown && roll < 0.5) tile = fern
        else if (roll < 0.66) tile = 6
        else if (!mown && roll < 0.78) tile = 4
        height = tile === fern ? 0.58 : tile === 4 ? 0.52 : 0.27
        count = tile === fern ? 3 : tile === litter ? 5 : 9
        spread = 1.2
        range = tile === fern ? RANGE.fern : tile === litter ? RANGE.litter : range
      } else if (lawn) {
        tile = roll < 0.05 ? 8 : 0
        height = 0.1
        count = 9
        range = RANGE.sward
      } else {
        // The rough strip behind the mown verge, and scrub: nettles, cow parsley, tall grass.
        const rough = !mown && (letter === 's' || d < 11)
        if (roll > 0.93) tile = 8
        else if (rough && roll > 0.74) tile = 4
        else if (roll > 0.68) tile = 6
        height = mown ? 0.23 : rough ? 0.55 : 0.36
      }
      const scale = 0.72 + 0.5 * tone
      const warmth = clamp((tile === 2 ? 0.62 : 0.3) + 0.5 * (shade - 0.5) - 0.16 * (lush - 0.5), 0, 1)
      const light = (0.72 + 0.4 * shade) * (wood ? 0.82 : 1)
      for (let j = 0; j < count * (0.6 + 0.7 * extent); j++) {
        const t = signed(),
          a = signed()
        const p = offset(axis, side * (d + a * spread), 0, t * 1.9)
        let { x, z } = p
        if (letter !== coverAt(strip, side, d + a * spread)) continue
        let turn: number | undefined
        if (parcel && parcel.crop !== 'none') {
          const pitch = DRILL[parcel.crop]
          const c = Math.cos(parcel.angle),
            n = Math.sin(parcel.angle)
          const across = z * c - x * n
          const shift = Math.round(across / pitch) * pitch - across
          x -= n * shift
          z += c * shift
          turn = -parcel.angle + 0.16 * signed()
        }
        let h = height * scale * (0.68 + 0.58 * random())
        const duff = tile >= litter
        const r = duff
          ? 0.13 + 0.22 * random()
          : tile === fern
            ? Math.min(0.72, h * (0.8 + 0.4 * random()))
            : Math.min(0.55, 0.17 + 0.16 * random() + h * 0.42)
        if (gap(x, z) - r < MOWN) h = Math.min(h, tile > 3 ? HERB_HEIGHT : MOWN_HEIGHT)
        const variant = duff ? litter + (random() < 0.14 ? 1 : 0) : tile + (random() < 0.5 ? 1 : 0)
        plant(
          x,
          z,
          r,
          duff ? r : h,
          variant,
          clamp(warmth + 0.12 * signed(), 0, 1),
          light * (0.82 + 0.34 * random()),
          range,
          turn,
        )
      }
    }
  }
  return new Float32Array(packed)
}
