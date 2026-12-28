import type { Tree } from '../grunewald/plan'
import { clamp, seeded, type Path, type XYZ } from '../world/path'

import { crossings, type Paving } from './footprint'

type Kind = 7 | 8 | 9 | 10 | 11 | 12 | 13

export type Well = { tree: Tree; street: boolean }

/** Preserve surveyed stems in parking bays and on sidewalks. Shrubs from
 * a sampled forest boundary must never sprout in the middle of a footway. */
export function streetTrees(plants: Tree[], paving: Paving, road = crossings(paving.asphalt)) {
  const slab = crossings(paving.sidewalk)
  const cobble = crossings(paving.mosaic)
  const motorway = crossings(paving.motorway)
  const wells: Well[] = []
  const trees = plants.filter((tree) => {
    const { x, z } = tree
    if (motorway(x, z)) return false
    const street = road(x, z)
    if (!street && !slab(x, z) && !cobble(x, z)) return true
    if (tree.species === 'S') return false
    wells.push({ tree, street })
    return true
  })
  return { trees, wells }
}

/** Small raised planting islands between parked cars, flatter beds in the
 * slabs. Faces are batched into the adjacent road tiles and use their LOD.
 * Fit each corner to local grade and keep the cycling lane and gutter clear. */
export function treeWells(
  wells: readonly Well[],
  course: Path,
  level: (x: number, z: number) => number,
  quad: (a: XYZ, b: XYZ, c: XYZ, d: XYZ, kind: Kind) => void,
) {
  const rand = seeded(193506)
  for (const { tree, street } of wells) {
    const { distance, separation } = course.project(tree)
    const { dx, dz, x, z } = course.at(distance, 1)
    const edge = (tree.z - z) * dx - (tree.x - x) * dz > 0 ? 2.33 : 3.83
    const available = Math.max(0.39, separation - edge - 0.08)
    const w = Math.min(available, street ? 0.83 : 0.55 + tree.diameter * 0.13)
    const l = street ? 1.15 + rand() * 0.28 : w * 1.12
    const curve = street ? 0.24 : 0.095
    const outline = [
      [-w + curve, -l],
      [w - curve, -l],
      [w, -l + curve],
      [w, l - curve],
      [w - curve, l],
      [-w + curve, l],
      [-w, l - curve],
      [-w, -l + curve],
    ]
    const point = (r: number, f: number, h: number) => {
      const u = tree.x + dx * f - dz * r
      const v = tree.z + dz * f + dx * r
      return { x: u, y: level(u, v) + h, z: v }
    }
    const p = (i: number, s: number, h: number) => point(outline[i % 8][0] * s, outline[i % 8][1] * s, h)
    const lip = street ? 0.176 : 0.147
    const soil = lip - 0.026
    for (let i = 0; i < 8; i++) {
      const j = i + 1
      quad(p(i, 1, -0.12), p(j, 1, -0.12), p(j, 1, lip - 0.018), p(i, 1, lip - 0.018), 7)
      quad(p(i, 1, lip - 0.018), p(j, 1, lip - 0.018), p(j, 0.964, lip), p(i, 0.964, lip), 8)
      quad(p(i, 0.964, lip), p(j, 0.964, lip), p(j, 0.832, lip), p(i, 0.832, lip), i % 2 ? 9 : 8)
      quad(p(i, 0.832, lip), p(j, 0.832, lip), p(j, 0.806, soil), p(i, 0.806, soil), 7)
      if (i % 2 === 0)
        quad(p(i, 0.806, soil), p(j, 0.806, soil), p(i + 2, 0.806, soil), point(0, 0, soil), 10)
    }
    if (!street) continue
    for (let i = 0; i < 18; i++) {
      const r = (rand() - 0.5) * w * 1.3,
        f = (rand() - 0.5) * l * 1.3
      if (r * r + f * f < (tree.diameter * 0.6) ** 2) continue
      const h = 0.07 + rand() * 0.12
      const dir = rand() * Math.PI * 2
      for (let j = 0; j < 3; j++) {
        const a = dir + j * 2.1,
          dr = Math.cos(a) * h,
          df = Math.sin(a) * h
        quad(
          point(r - 0.2 * df, f + 0.2 * dr, soil - 0.025),
          point(r + 0.2 * df, f - 0.2 * dr, soil - 0.025),
          point(r + 0.6 * dr + 0.04 * df, f + 0.6 * df - 0.04 * dr, soil + h),
          point(r + 0.6 * dr - 0.04 * df, f + 0.6 * df + 0.04 * dr, soil + h),
          j === 0 ? 11 : j === 1 ? 12 : 13,
        )
      }
    }
  }
}
