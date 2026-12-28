import { Mesh, MeshStandardMaterial } from 'three'
import type { Circuit } from '../course'
import type { Stage } from '../renderer'
import { finishGeometry } from './model'
import { placement, type Ground, type Placement } from './placement'

export type { Placement } from './placement'

/** Distances in metres along the ride. A stronger graphics level can raise them. */
export const range = {
  /** The masts appear here. Stop moving the target once the rider is closer. */
  masts: 340,
  /** Beyond this the strip is thinner than a pixel. */
  strip: 130,
  shadow: 45,
  /** How long the finish stays behind the rider, for the wide camera and the replay. */
  behind: 60,
} as const

/** Smaller shifts of the target are not visible and leave the buffers alone. */
const still = 0.02

export interface FinishLine extends Stage {
  /**
   * Moves the finish to a position in metres of `Motion.distanceM`, which counts on over several laps.
   * `null` removes it. Returns where the parts stand, for a marker on the map.
   */
  place(metres: number | null): Placement | null
  readonly placement: Placement | null
}

/** Strip across the road and two slim banners. One draw call, no textures, nothing to do per frame. */
export function createFinishLine(course: Circuit, ground: Ground): FinishLine {
  const model = finishGeometry()
  const material = new MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.55 })
  material.name = 'Zielband · Lack und Glas'
  // Street lamps and the bicycle light reach the panels as they do any other street furniture.
  material.userData.roadLight = 'figure'
  const dusk = { value: 0 }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.finishDusk = dusk
    // Reflective foil: bright colours keep a little of their own light at dusk, dark parts stay dark.
    shader.fragmentShader =
      'uniform float finishDusk;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*finishDusk;',
      )
  }
  const root = new Mesh(model.geometry, material)
  root.name = 'Zielband'
  root.matrixAutoUpdate = false
  root.receiveShadow = true
  root.visible = false
  let current: Placement | null = null

  return {
    root,
    get placement() {
      return current
    },
    place(metres) {
      if (metres === null || !Number.isFinite(metres)) {
        current = null
        root.visible = false
      } else if (!current || Math.abs(current.at - metres) > still) {
        current = placement(course, metres, ground)
        model.write(course, current)
      }
      return current
    },
    update(x, z, _timeSeconds, distanceM) {
      root.visible = false
      if (!current) return
      const { at, section } = current
      const away = Math.hypot(section.x - x, section.z - z)
      // The same place passes by on every lap, and on the dike once in each direction.
      const ahead = distanceM === undefined ? away : at - distanceM
      if (away > range.masts || ahead > range.masts || ahead < -range.behind) return
      root.visible = true
      root.castShadow = away < range.shadow
      model.detail(away < range.strip)
    },
    setDusk(enabled) {
      dusk.value = enabled ? 0.34 : 0
    },
    dispose() {
      current = null
      root.removeFromParent()
      model.geometry.dispose()
      material.dispose()
    },
  }
}
