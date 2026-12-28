import { Group, type Texture } from 'three'
import { beacons } from '../riverlife/beacons'
import { waterside } from './berths'
import { boathouseSite, floatingBoathouse } from './boathouse'
import { freight } from './freight'
import { Yard, type Ground } from './geometry'
import { createGrove } from './grove'
import { industry, plantSites } from './industry'
import { mills, millSites } from './mills'
import { paint } from './paint'
import { church, muendelheim } from './muendelheim'
import { junction } from './roundabout'
import { roadside } from './roadside'
import { terminal } from './terminal'

type Point = { x: number; y: number; z: number }
export type Options = { route: Point[]; basins: Point[][]; westBank?: Point[] }
export const exclusions: { x: number; z: number; radius: number }[] = [
  ...millSites,
  ...plantSites,
  church,
  boathouseSite,
]

export function createPort(options: Options, ground: Ground, treeAtlas?: Texture) {
  const root = new Group()
  root.name = 'Krefeld · Rheinhafen'
  const yard = new Yard(ground)
  mills(yard)
  muendelheim(yard)
  terminal(yard)
  freight(yard)
  industry(yard)
  waterside(yard, options.basins, options.westBank)
  roadside(yard, options.route)
  floatingBoathouse(yard)
  const grove = junction(yard, options.route) ? createGrove(ground, treeAtlas) : null
  const dusk = { value: false }
  const material = paint(dusk)
  const tiles = yard.finish(material)
  for (const { mesh } of tiles) root.add(mesh)
  if (grove) root.add(grove.root)
  const lenses = yard.fixtures.filter((p) => p.range > 0)
  const lights = beacons(root, dusk, lenses.length, (plot) => {
    for (const p of lenses) plot(p.x, p.y, p.z, p.tint, p.range, p.gain)
  })
  function update(x: number, z: number, timeSeconds: number) {
    root.visible = tiles.length > 0 && x > -10100 && x < -2900 && z > -15800 && z < -9300
    lights.update(x, z)
    if (!root.visible) return
    for (const tile of tiles) tile.update(x, z)
    grove?.update(x, z, timeSeconds)
  }
  function dispose() {
    if (!tiles.length) return
    lights.dispose()
    grove?.dispose()
    root.removeFromParent()
    for (const { mesh } of tiles) mesh.geometry.dispose()
    tiles.length = 0
    root.clear()
    material.map?.dispose()
    material.dispose()
  }
  update(0, 0, 0)
  return {
    root,
    update,
    dispose,
    lamps: yard.lamps,
    setDusk: lights.setDusk,
    reflectionLights: lights.reflectionLights,
  }
}
