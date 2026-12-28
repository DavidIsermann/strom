import { groundExclusions as stopVerge, stopExclusions } from '../ausflugslinie/sites'
import { treeExclusions as avus } from '../avus'
import { treeExclusions as corners } from '../eichkamp'
import { track } from '../eichkamp/pavement'
import streets from '../eichkamp/streets.json'
import { treeExclusions as cutting } from '../gleisbogen'
import { exclusions as stations, treeExclusions as rails } from '../havelbruecken'
import { groundExclusions } from '../havelmenschen'
import { lightsAlong } from '../havelweg/lights'
import { vergeExclusions as drive } from '../karlsberg/drive'
import { exclusions as tower } from '../karlsberg/site'
import { exclusions as fair, treeExclusions as fairTrees } from '../messewest/sites'
import { treeExclusions as square } from '../schmetterling'
import { exclusions as paths } from '../waldsaum/exclusions'
import type { Circuit } from './course'

// Keep one shared set of cutouts for buildings, traffic and vegetation.
// The first two traffic paths carry both directions, the last two are one-way.
export function havelSites(course: Circuit, ground: (x: number, z: number) => number) {
  const buildings = [...tower, ...fair, ...stations]
  const traffic = streets.paths.map((coords, i) => ({
    path: track(coords),
    clearance: [5.05, 3.54, 2.1, 2.1][i],
  }))
  const streetscape = [...buildings, ...corners, ...paths, ...fairTrees, ...rails]
  const lights = lightsAlong(course, ground, streetscape, traffic)
  const trees = [
    ...streetscape,
    ...stopExclusions,
    ...avus,
    ...square,
    ...cutting,
    ...lights.map(({ x, z }) => ({ x, z, radius: 0.52 })),
  ]
  // Tower tree masks open a wide view across the meadow. Low grasses
  // belong there. Forest trail edges are fitted by the verge generator.
  const verges = [
    ...drive,
    ...stopVerge(course),
    ...corners,
    ...rails,
    ...avus,
    ...square,
    ...cutting,
    ...groundExclusions(course),
    ...lights.map(({ x, z }) => ({ x, z, radius: 0.45 })),
  ]
  return { buildings, lights, trees, verges }
}
