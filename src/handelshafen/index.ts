import { Group, Mesh } from 'three'
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import { harbourEntrance } from './entrance'
import { livingBridge } from './living'
import { laceMaterial, solidMaterial } from './material'
import { Filigree, Shape } from './shape'
import { fits, type Ground } from './survey'

/** Metres from the rider. The shadow map reaches 28 m around the bicycle. */
export const ranges = { solid: 2300, lace: 900, shadow: 96 }

/** Outline of the entrance bridge with both ramps, west to east and north to south. */
const extent = { west: -1058, east: -793, north: 1283, south: 1373 }

/**
 * The two footbridges at the Handelshafen: the cable-stayed harbour entrance bridge of 1992
 * and the Living Bridge behind it. Empty where the terrain has no harbour. See README.md.
 */
export function createHandelshafen(course: Circuit, ground: Ground): Stage {
  const root = new Group()
  root.name = 'Handelshafen'
  root.matrixAutoUpdate = false
  const none = { root, update() {}, dispose: () => void root.removeFromParent() }
  if (!course.downtownRhine) return none
  const shape = new Shape()
  const filigree = new Filigree()
  if (fits.entrance(ground)) harbourEntrance(shape, filigree, course, ground)
  if (fits.living(ground)) livingBridge(shape, ground)
  if (shape.empty) return none

  const dusk = { value: 0 }
  const { material, map } = solidMaterial(dusk)
  const solid = new Mesh(shape.build(), material)
  solid.name = 'Handelshafen · Brücken'
  solid.receiveShadow = true
  const lace = new Mesh(filigree.build(), laceMaterial())
  lace.name = 'Handelshafen · Geländer und Seile'
  // After the sky, before the wakes and other transparent water effects.
  lace.renderOrder = 1
  for (const mesh of [solid, lace]) {
    mesh.matrixAutoUpdate = false
    root.add(mesh)
  }

  let disposed = false
  function update(x: number, z: number) {
    const distance = Math.hypot(
      Math.max(0, extent.west - x, x - extent.east),
      Math.max(0, extent.north - z, z - extent.south),
    )
    solid.visible = distance < ranges.solid
    lace.visible = distance < ranges.lace
    solid.castShadow = distance < ranges.shadow
  }
  update(course.points[0].x, course.points[0].z)
  return {
    root,
    update,
    setDusk(enabled) {
      dusk.value = +enabled
    },
    dispose() {
      if (disposed) return
      disposed = true
      root.removeFromParent()
      root.clear()
      for (const mesh of [solid, lace]) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
      map.dispose()
    },
  }
}
