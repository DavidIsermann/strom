import { Box2, Group, Vector2 } from 'three'
import { completePortraits, type Face } from '../portraits'
import { createFigureBatches } from '../promenade-people/batches'
import type { Point } from '../long-course'
import { contacts } from './contact'
import { matchDay } from './complexion'
import { cast } from './groups'
import { matchKit } from './kit'
import { createFanPose, type Ground } from './pose'
import { kits, printAtlas } from './print'

const range = 168
const closeRange = 17
const closeLimit = 6

export function createSupporters(options: { route: readonly Point[] }, ground: Ground, faces?: Face[]) {
  const root = new Group()
  root.name = 'Stockum · Auf dem Weg zur Arena'
  const fans = cast(options.route)
  const pages = completePortraits(faces)
  const actors = fans.map((fan) => ({ ...fan, state: fan.sample(fan.offset), distance: 0 }))
  const visible: typeof actors = []
  const bounds = new Box2()
  for (const { start, end } of fans) {
    bounds.expandByPoint(new Vector2(start.x, start.z))
    bounds.expandByPoint(new Vector2(end.x, end.z))
  }
  bounds.expandByScalar(range)
  const observer = new Vector2()
  const models = kits.flatMap((kit) =>
    ([0, 1, 2] as const).map((detail) => {
      const portrait = !!pages && detail === 2
      return {
        name: `Fans · ${kit} LOD${2 - detail}`,
        geometry: matchKit(kit, detail, portrait),
        casts: detail > 0,
        portrait,
      }
    }),
  )
  const batches = createFigureBatches(
    models,
    Math.max(1, fans.length),
    printAtlas(),
    2.25,
    false,
    pages,
    closeLimit,
  )
  for (const [i, head] of batches.portraits.entries()) {
    head.name = 'Fans · Porträt ' + (i + 1)
    matchDay(head.material, head.customDepthMaterial!, i)
  }
  const feet = contacts(ground, fans.length)
  root.add(...batches.meshes, feet.mesh)
  const pose = createFanPose(ground)
  let disposed = false

  function update(x: number, z: number, timeSeconds: number) {
    if (disposed) return
    // No motion evaluation, skinning, height queries or uploads away from Stockum.
    if (!bounds.containsPoint(observer.set(x, z))) {
      if (root.visible) {
        batches.reset()
        batches.finish()
        feet.finish()
        root.visible = false
      }
      return
    }
    batches.reset()
    visible.length = 0
    let nearby = 0
    for (const actor of actors) {
      const state = actor.sample(timeSeconds + actor.offset)
      actor.state = state
      actor.distance = (state.x - x) ** 2 + (state.z - z) ** 2
      if (actor.distance < closeRange ** 2) nearby++
      if (actor.distance <= range ** 2) visible.push(actor)
    }
    const crowded = pages && nearby > closeLimit
    if (crowded) visible.sort((a, b) => a.distance - b.distance)
    for (let row = 0; row < visible.length; row++) {
      const { kit, state, look, gaze, wave, distance: d, face } = visible[row]
      state.y = ground(state.x, state.z)
      const close = d < closeRange ** 2 && (!crowded || row < closeLimit)
      const detail = close ? 2 : d < 42 ** 2 ? 1 : 0
      const joints = pose(kit, look, state, timeSeconds, gaze, wave)
      batches.add(row, 3 * kits.indexOf(kit) + detail, state, look, joints, timeSeconds, face)
      if (d < 28 ** 2) feet.add(state, look, joints, d)
    }
    batches.finish()
    feet.finish()
    root.visible = visible.length > 0
  }

  function dispose() {
    if (disposed) return
    disposed = true
    root.removeFromParent()
    root.clear()
    batches.dispose()
    feet.dispose()
  }

  const start = options.route[0]
  update(start?.x ?? 0, start?.z ?? 0, 0)
  return { root, update, dispose }
}
