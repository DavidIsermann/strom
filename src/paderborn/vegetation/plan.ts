import type { Species, Tree } from '../../grunewald/plan'
import type { Plant } from '../../trees'
import type { Circuit } from '../../world/course'
import { clamp } from '../../world/path'
import survey from '../trees.json'

export type Exclusion = { x: number; z: number; radius: number }
export type Ground = (x: number, z: number) => number

/** L broadleaf, I the same inside a wood, K conifer, B birch, T street tree, P poplar,
 * S shrub in a wood, H hedge or garden shrub. */
export type Kind = 'L' | 'I' | 'K' | 'B' | 'T' | 'P' | 'S' | 'H'
export type Site = { x: number; z: number; height: number; crown: number; kind: Kind }

// Free width beside the riding line in metres. Spectators stand 5.5 to 6.3 m away from it.
// tools/paderborn-course/plants.py moves the stems out to these limits, with 15 cm to spare, more than rounding takes away.
export const TRUNK_CLEARANCE = 7.1
export const SAPLING_CLEARANCE = 7.6
export const SHRUB_CLEARANCE = 6.2
export const SHRUB_SPREAD = 1.25
/** Added to each exclusion disc, for stems and for the spread of a shrub. */
const EXCLUSION_MARGIN = 1.2
/** Only trees this far from the line may move sideways to stay visible longer. */
const CARRY_FROM = 30

export const need = ({ kind, height }: Pick<Site, 'kind' | 'height'>) =>
  kind === 'S' || kind === 'H'
    ? SHRUB_CLEARANCE + SHRUB_SPREAD * height
    : height < 11
      ? SAPLING_CLEARANCE
      : TRUNK_CLEARANCE

/** Eight characters per plant: x, z and height in decimetres, crown in half metres, kind. */
export function* sites(): Generator<Site> {
  const { block, trees } = survey as unknown as { block: number; trees: [number, number, string][] }
  for (const [a, b, codes] of trees) {
    for (let i = 0; i < codes.length; i += 8) {
      const number = (at: number) => parseInt(codes.slice(i + at, i + at + 2), 36) / 10
      yield {
        x: a * block + number(0),
        z: b * block + number(2),
        height: number(4),
        crown: parseInt(codes[i + 6], 36) / 2,
        kind: codes[i + 7] as Kind,
      }
    }
  }
}

const SIZE = 32
const cell = (v: number) => Math.floor(v / SIZE)
const key = (i: number, j: number) => i * 65536 + j

/** Distance to the closed riding line, up to a limit. */
export function distance(course: Pick<Circuit, 'points'>, limit: number) {
  const { points } = course
  const edges = new Map<number, number[]>()
  points.forEach((a, k) => {
    const b = points[(k + 1) % points.length]
    for (let i = cell(Math.min(a.x, b.x) - limit); i <= cell(Math.max(a.x, b.x) + limit); i++)
      for (let j = cell(Math.min(a.z, b.z) - limit); j <= cell(Math.max(a.z, b.z) + limit); j++) {
        const list = edges.get(key(i, j))
        if (list) list.push(k)
        else edges.set(key(i, j), [k])
      }
  })
  return (x: number, z: number) => {
    let best = limit * limit
    for (const k of edges.get(key(cell(x), cell(z))) ?? []) {
      const a = points[k],
        b = points[(k + 1) % points.length]
      const dx = b.x - a.x,
        dz = b.z - a.z
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1)
      best = Math.min(best, (x - a.x - t * dx) ** 2 + (z - a.z - t * dz) ** 2)
    }
    return Math.sqrt(best)
  }
}

/** The forest renderer derives the visible range of a tree from its position (edge in
 * src/grunewald/render.ts), so that dense woods thin out with distance. In open country every
 * missing tree shows. Move those by at most 1.44 m, less than a crown leans, into the longest range. */
export function carry(x: number, z: number) {
  const seed = x * 0.34765625 + z * 0.12890625
  const turn = 0.95 - (seed - Math.floor(seed)) + 0.5
  return x + (turn - Math.floor(turn) - 0.5) / 0.34765625
}

/** A crown wider than this share of the height would look like a parasol. */
const WIDEST = 0.72

// Crown width per metre of height, stem diameter and height of the forest models.
const shapes: Record<'L' | 'K' | 'B', [spread: number, stem: number]> = {
  L: [0.8, 0.0246],
  K: [0.51, 0.0185],
  B: [0.61, 0.0161],
}

function stem(species: 'L' | 'K' | 'B', height: number, crown: number) {
  const [spread, ratio] = shapes[species]
  // Solve the span formula of the renderer for the diameter. It limits the result itself.
  return Math.max(0.04, ((Math.min(crown, WIDEST * height) / spread - 0.46 * height) / 0.54) * ratio)
}

/** Sort the survey by the renderer that draws it. */
export function plan(course: Circuit, ground: Ground, exclusions: readonly Exclusion[]) {
  const forest: Tree[] = []
  const open: Plant[] = []
  const gap = distance(course, 32)
  const discs = new Map<number, Exclusion[]>()
  for (const disc of exclusions) {
    const r = disc.radius + EXCLUSION_MARGIN + 6
    for (let i = cell(disc.x - r); i <= cell(disc.x + r); i++)
      for (let j = cell(disc.z - r); j <= cell(disc.z + r); j++) {
        const list = discs.get(key(i, j))
        if (list) list.push(disc)
        else discs.set(key(i, j), [disc])
      }
  }
  for (const site of sites()) {
    const { z, height, crown, kind } = site
    const far = gap(site.x, z)
    if (far < need(site)) continue
    const x = kind === 'L' && far > CARRY_FROM ? carry(site.x, z) : site.x
    const shrub = kind === 'S' || kind === 'H'
    const reach = EXCLUSION_MARGIN + (shrub ? height : 0)
    if (
      discs
        .get(key(cell(x), cell(z)))
        ?.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.radius + reach) ** 2)
    )
      continue
    const y = ground(x, z)
    if (!Number.isFinite(y)) continue
    if (kind === 'H') open.push({ x, z, y: y - 0.13, height, kind: 'bush' })
    else if (kind === 'T') open.push({ x, z, y: y - 0.28, height, kind: 'plane' })
    else if (kind === 'P') open.push({ x, z, y: y - 0.28, height, kind: 'poplar' })
    else {
      const species: Species = kind === 'I' ? 'L' : kind
      const diameter = species === 'S' ? 0 : stem(species as 'L' | 'K' | 'B', height, crown)
      forest.push({ x, z, y, species, height, diameter })
    }
  }
  return { forest, open }
}
