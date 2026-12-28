import type { Tree } from '../../grunewald/plan'
import type { Circuit } from '../../world/course'
import { offset, seeded } from '../../world/path'
import { distance, need, SHRUB_CLEARANCE, SHRUB_SPREAD, type Exclusion, type Ground } from './plan'
import { clearance, coverAt, length, strips } from './scatter'

/** Shrubs per roadside strip of six metres and side, in the wood only. The renderer hides them
 * beyond about 86 m. A later level for stronger machines can raise both values. */
export const DENSITY = 0.8
/** Metres from the riding line. */
export const REACH = 34
const STEM_GAP = 1.9

/** Hazel, elder and young beech below the canopy. No survey shows them from above: the laser only
 * proves the wood itself. Position and height are estimated, unlike everything in plan.ts. */
export function understorey(
  course: Circuit,
  ground: Ground,
  exclusions: readonly Exclusion[],
  trees: readonly Tree[],
): Tree[] {
  const clear = clearance(exclusions)
  const gap = distance(course, REACH + 4)
  const stems = new Set<number>()
  const cell = (x: number, z: number) => Math.floor(x / STEM_GAP) * 65536 + Math.floor(z / STEM_GAP)
  for (const { x, z } of trees) stems.add(cell(x, z))
  const shrubs: Tree[] = []
  for (let strip = 0; strip < strips; strip++) {
    const s = (strip + 0.5) * length
    if (s >= course.length || course.viaduct(s)) continue
    const random = seeded(Math.imul(strip + 1, 0x1d872b41) ^ 0x6b43a9b5)
    for (const side of [-1, 1]) {
      const chosen = random(),
        height = 1 + 1.7 * random() ** 1.4,
        reach = random()
      // Clumps with glades between them.
      const clump = 0.5 + 0.5 * Math.sin(s * 0.043 + side * 2.3) * Math.sin(s * 0.0171)
      if (chosen > DENSITY * (0.45 + 0.9 * clump)) continue
      const least = SHRUB_CLEARANCE + SHRUB_SPREAD * height + 0.2
      const d = least + (REACH - least) * reach ** 1.5
      if (coverAt(strip, side, d) !== 'w') continue
      const { x, z } = offset(course.at(s, 3.8), side * d)
      if (gap(x, z) < need({ kind: 'S', height }) || stems.has(cell(x, z))) continue
      if (!clear(x, z, height)) continue
      const y = ground(x, z)
      if (Number.isFinite(y)) shrubs.push({ x, z, y, species: 'S', height, diameter: 0 })
    }
  }
  return shrubs
}
