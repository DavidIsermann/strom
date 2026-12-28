import { Group } from 'three'
import { createPeople } from '../promenade-people'
import type { Face } from '../portraits'
import type { Stage } from '../world/renderer'
import { layout, type Geography, type Ground } from './layout'
import { promenade } from './promenade'

export function createNorthWalks(geography: Geography, ground: Ground, faces?: Face[]): Stage {
  const root = new Group()
  root.name = 'Nordrunde · Spaziergänge'
  const { road, people, benches } = layout(geography, ground)
  const cast = createPeople(people, faces)
  const places = promenade(road, benches)
  root.add(cast.root, places.root)

  // A single cast shares the atlas, pose texture and LOD batches. Skip even
  // motion sampling in the empty stretches, including after a jump or seek.
  const bounds = people.map((p) => {
    let left = p.x,
      right = p.x,
      top = p.z,
      bottom = p.z
    for (const q of p.path ?? []) {
      left = Math.min(left, q.x)
      right = Math.max(right, q.x)
      top = Math.min(top, q.z)
      bottom = Math.max(bottom, q.z)
    }
    return { left: left - 160, right: right + 160, top: top - 160, bottom: bottom + 160 }
  })

  let disposed = false
  function update(x: number, z: number, seconds: number) {
    if (disposed) return
    places.update(x, z)
    cast.root.visible = false
    for (const b of bounds) {
      if (x < b.left || x > b.right || z < b.top || z > b.bottom) continue
      cast.root.visible = true
      // Start mid-stroll, so a standing start doesn't launch everyone at once.
      cast.update(x, z, seconds + 34)
      break
    }
    root.visible = places.root.visible || cast.root.visible
  }

  function dispose() {
    if (disposed) return
    disposed = true
    root.removeFromParent()
    cast.dispose()
    places.dispose()
    root.clear()
  }
  update(geography.route[0].x, geography.route[0].z, 0)
  return { root, update, dispose }
}
