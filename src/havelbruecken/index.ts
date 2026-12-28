import { Group } from 'three'
import { bridgeDusk } from '../bridges/dusk'
import { surface } from '../nordbruecken/surface'
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import { offset } from '../world/path'
import { Site, type Ground, type Span } from './model'
import { stoessensee } from './stoessensee'
import { deck } from './deck'
import { railway } from './railway'
import { entrance } from './entrance'
import survey from './survey.json'
import { passage, stairs } from './walks'

// Four LoD2 parts of the hall would fill the opening over track 1.
export const exclusions: { x: number; z: number; radius: number }[] = [
  { x: 587, z: -2032, radius: 4.8 },
  { x: 597, z: -2028, radius: 4.8 },
]

export const treeExclusions = survey.trees.map(([x, z, radius]) => ({ x, z, radius }))

export function createHavelBridges(
  course: Circuit,
  underpasses: readonly Span[],
  ground: Ground,
): Stage {
  const root = new Group()
  root.name = 'Havelrunde · Brücken und Bahnhöfe'
  const material = surface()
  const dusk = bridgeDusk(root, material)
  const sites: Site[] = []
  function create(span: Span, reach: number) {
    const group = new Group()
    group.name = span.name
    root.add(group)
    const center = course.at((span.from + span.to) * 0.5)
    // Include the oblique northern carriageway in the road-light atlas.
    const lights = dusk.add(group, [
      offset(center, 0, 0, -100),
      offset(center, -45),
      offset(center, 0, 0, 74),
    ])
    const site = new Site(group, lights, center, material, reach)
    sites.push(site)
    return site
  }

  for (const span of underpasses) {
    if (span.name !== 'Stößenseebrücke') continue
    const site = create(span, 850)
    stoessensee(site, course, ground)
    site.finish(true)
  }
  for (const span of course.geography.spans) {
    const name = span.name
    if (name !== 'Heerstraßenbrücke' && name !== 'Jafféstraße' && name !== 'Messedamm') continue
    const site = create(span, name === 'Jafféstraße' ? 350 : 540)
    deck(site, course, span, name, ground)
    if (name === 'Heerstraßenbrücke') {
      entrance(site)
      railway(site, false, ground)
    } else if (name === 'Jafféstraße') passage(site, ground)
    else {
      stairs(site)
      railway(site, true, ground)
    }
    site.finish(false)
  }
  let disposed = false
  return {
    root,
    lampPositions: dusk.lampPositions(),
    reflectionLights: dusk.beacons(),
    setDusk: dusk.setDusk,
    update(x, z, time) {
      for (const site of sites) site.update(x, z, time)
    },
    dispose() {
      if (disposed) return
      disposed = true
      dusk.dispose()
      for (const site of sites) site.dispose()
      sites.length = 0
      material.dispose()
      root.removeFromParent()
      root.clear()
    },
  }
}
