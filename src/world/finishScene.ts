import { Group, Mesh, type Material } from 'three'
import type { Face } from '../portraits'
import { FinishPosition, type FinishPlan, type FinishPlace } from '../training/finishPosition'
import type { Circuit } from './course'
import { createFinishLine } from './finishLine'
import type { Ground } from './finishLine/placement'
import { createFinishCrowd } from './finishCrowd'
import type { Stage } from './renderer'

export interface FinishScene extends Stage {
  /** Warm shared clothing and the current course's seats before the finish comes into view. */
  prepare(): void
  select(place: FinishPlace | null, seconds: number): void
}

/** The terrain and the portraits belong to the route. Install the finish while
 * both are available, before the lamp and film passes visit all materials. */
export type InstallFinish = (ground: Ground, faces?: Face[]) => FinishScene

// A predicted finish comes into view only a few seconds before the end.
// Compile its materials in the correct mode from the start. Only materials
// owned by this finish are affected, never the shared portrait maps.
function timedFade(root: Group) {
  const values = new Map<Material, number>()
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return
    const material = node.material as Material
    // The alpha cutouts for hair only appear within 17 m, after this fade.
    // Keep them in the opaque pass so the layers do not show through.
    if (material.alphaTest) return
    material.transparent = true
    material.forceSinglePass = true
    values.set(material, material.opacity)
  })
  let last = -1
  return (age: number) => {
    const t = Math.max(0, Math.min(1, age))
    if (t !== last) {
      last = t
      const amount = t * t * (3 - 2 * t)
      for (const [material, opacity] of values) material.opacity = opacity * amount
    }
    return t > 0
  }
}

export function createFinishScene(
  course: Circuit,
  ground: Ground,
  faces: Face[] | undefined,
  plan: FinishPlan,
  enabled: boolean,
): FinishScene {
  const root = new Group()
  root.name = 'Ziel'
  root.visible = false
  const line = createFinishLine(course, ground)
  const crowd = createFinishCrowd(course, ground, faces)
  root.add(line.root, crowd.root)
  const fade = !plan.targetKm && plan.targetMinutes ? timedFade(root) : undefined
  let at: number | undefined
  function select(place: FinishPlace | null, seconds: number) {
    // Hiding the finish (settings or seeking backwards) keeps a prepared
    // audience in place. Revisiting the same second must not rebuild it.
    root.visible = false
    if (!place) return
    if (at !== place.line) {
      line.place(place.line)
      crowd.place(place.line)
      at = place.line
    }
    root.visible = !fade || fade(seconds - place.since)
  }
  function prepare() {
    if (at !== undefined) return
    if (plan.targetKm) select(new FinishPosition(plan).place, 0)
    else if (fade) crowd.prepare()
  }
  if (enabled) prepare()
  return {
    root,
    prepare,
    select,
    setDusk(enabled) {
      line.setDusk?.(enabled)
    },
    update(x, z, time, distanceM) {
      if (!root.visible) return
      line.update(x, z, time, distanceM)
      crowd.update(x, z, time, distanceM)
    },
    dispose() {
      line.dispose()
      crowd.dispose()
      root.clear()
      root.removeFromParent()
    },
  }
}
