import type { Group, Texture } from 'three'
import { northPlan, type Exclusion, type Options } from './plan'
import { renderTrees } from './render'

export async function createNorthTrees(
  options: Options,
  ground: (x: number, z: number) => number,
  exclusions: Exclusion[],
): Promise<{
  root: Group
  atlas?: Texture
  update(x: number, z: number, timeSeconds: number): void
  dispose(): void
}> {
  return renderTrees(await northPlan(options, ground, exclusions))
}
