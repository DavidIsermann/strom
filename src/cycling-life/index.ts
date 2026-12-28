import { Group, MeshStandardMaterial } from 'three'
import type { Circuit } from '../world/course'
import { clamp } from '../world/path'
import { createModel } from './model'
import { contactShadow } from './shadow'
import { createTraffic, type Ground } from './traffic'

export function createCyclingLife(course: Circuit, ground: Ground) {
  const root = new Group()
  root.name = 'Rheinradweg · Gegenverkehr'
  root.visible = false
  const sample = createTraffic(course, ground)
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.72 })
  material.userData.roadLight = 'figure'
  const models = {
    market: createModel('market', material),
    commuter: createModel('commuter', material),
    courier: createModel('courier', material),
    gravel: createModel('gravel', material),
    road: createModel('road', material),
  }
  const fleet = Object.values(models)
  const shadow = contactShadow()
  root.add(...fleet.map((m) => m.mesh), shadow.mesh)
  let disposed = false
  let passage = 0,
    lastTime = -Infinity

  // Lightweight draw proxies share the rider's real buffers and skeleton.
  // Do not advance traffic, show the group or mutate a pending encounter.
  function warmup() {
    const far = models.market.mesh.clone(false)
    const close = models.commuter.mesh.clone(false)
    far.material = models.market.distant
    close.castShadow = true
    for (const bike of [far, close]) {
      bike.visible = true
      bike.frustumCulled = false
      bike.position.z = -4
    }
    return [far, close, shadow.mesh]
  }

  function update(x: number, z: number, timeSeconds: number, distanceM?: number) {
    if (disposed) return
    const riders = sample(x, z, timeSeconds, distanceM)
    // Close in before a wheel can cross the sightline. Keep room behind
    // the bike for the camera, including the second member of a pair.
    let nearest = Infinity
    for (const { adjacentGap } of riders) {
      if (adjacentGap !== undefined && adjacentGap >= -7) nearest = Math.min(nearest, adjacentGap)
    }
    const dt = timeSeconds - lastTime
    passage = Math.max(clamp((50 - nearest) / 42, 0, 1), dt >= 0 ? passage - dt / 2.5 : 0)
    lastTime = timeSeconds
    root.visible = !!riders.length
    if (!root.visible) return
    for (const model of fleet) model.mesh.visible = false
    shadow.mesh.count = 0
    for (const rider of riders) {
      const distance = Math.hypot(rider.x - x, rider.z - z)
      models[rider.style].pose(rider, distance, timeSeconds)
      if (distance < 51) shadow.add(rider)
    }
    shadow.mesh.visible = shadow.mesh.count > 0
    if (shadow.mesh.visible) shadow.mesh.instanceMatrix.needsUpdate = true
  }

  function dispose() {
    if (disposed) return
    disposed = true
    root.removeFromParent()
    root.clear()
    for (const model of fleet) model.dispose()
    material.dispose()
    shadow.dispose()
  }

  return {
    root,
    warmup,
    update,
    dispose,
    get sidePass() {
      return passage * passage * (3 - 2 * passage)
    },
  }
}
