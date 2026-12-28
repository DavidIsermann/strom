import { sections, underpasses } from '../havel-course'
import { createHavelTerrain } from '../havel-terrain'
import { createHavelstadt } from '../havelstadt'
import { createHavelweg } from '../havelweg'
import { createStops } from '../ausflugslinie'
import { createLine218 } from '../havelverkehr/line218'
import { createTraditionsbus } from '../traditionsbus'
import { createKarlsberg } from '../karlsberg'
import { createMesseWest, plantJaffe } from '../messewest'
import { growTrees } from '../grunewald'
import { plan } from '../grunewald/plan'
import { crossings } from '../eichkamp/footprint'
import { streetTrees } from '../eichkamp/tree-wells'
import { data as paving } from '../eichkamp/pavement'
import { createWaldgrund } from '../waldgrund'
import { createWaldsaum } from '../waldsaum'
import { createHavelwind } from '../havelwind'
import { createSchilf } from '../schilf'
import { createHavelLights } from '../havelweg/lights'
import { createGleisbogen } from '../gleisbogen'
import { createHavelBridges } from '../havelbruecken'
import { createSchmetterling } from '../schmetterling'
import { createAVUS } from '../avus'
import { createEichkamp } from '../eichkamp'
import { createWestend } from '../westend'
import { createFernhain } from '../fernhain'
import { havelSites } from './havelSites'
import { createCyclingLife } from '../cycling-life'
import { createHavelPeople } from '../havelmenschen'
import { loadPortraits } from '../portraits'
import type { Circuit } from './course'
import type { Stage } from './renderer'
import type { InstallFinish } from './finishScene'
import { assembly, type Checkpoint } from './assembly'

/** One shared local coordinate frame for the terrain, the road and every
 * landmark. Release completed stages too if the user switches cities. */
export async function havel(
  course: Circuit,
  signal?: AbortSignal,
  step: Checkpoint = assembly(signal),
  installFinish?: InstallFinish,
): Promise<Stage[]> {
  signal?.throwIfAborted()
  const stages: Stage[] = []
  const terrain = await createHavelTerrain(course, sections, signal)
  const ground = terrain.ground
  stages.push(terrain)
  // Decode the optional faces while the road and the trees are built.
  const portraits = loadPortraits(signal)
  let ownedByCrowd = false
  try {
    await step('route')
    stages.push(createHavelweg(course, ground))
    await step()
    stages.push(createWaldsaum(course, ground))
    await step()
    const { buildings, trees, lights, verges } = havelSites(course, ground)
    stages.push(createHavelLights(lights))
    await step()
    const road = crossings(paving.asphalt)
    const planned = await plan(course, sections, ground, trees, signal)
    const forest = streetTrees(plantJaffe(planned, ground, trees), paving, road)
    const posts = lights.filter((p) => road(p.x, p.z))
    stages.push(await growTrees(forest.trees, signal))
    await step()
    stages.push(createWaldgrund(course, ground, verges))
    await step('buildings')
    stages.push(await createHavelstadt(course, sections, ground, buildings, signal))
    await step('places')
    stages.push(createHavelBridges(course, underpasses, ground))
    await step()
    stages.push(createGleisbogen(course, ground))
    await step()
    stages.push(createAVUS(course, ground))
    await step()
    stages.push(createSchmetterling(course, ground))
    await step()
    stages.push(createEichkamp(course, ground, forest.wells, posts))
    await step()
    stages.push(createWestend(course, ground))
    await step()
    stages.push(createKarlsberg(course, ground))
    await step()
    stages.push(createStops(course, ground))
    stages.push(createLine218(course, createTraditionsbus()))
    await step()
    stages.push(createHavelwind(course, ground))
    await step()
    stages.push(createSchilf(course, ground))
    await step()
    stages.push(createMesseWest(course, ground))
    await step()
    stages.push(createFernhain(course, ground))
    await step('people')
    const faces = await portraits
    signal?.throwIfAborted()
    stages.push(createHavelPeople(course, ground, faces))
    ownedByCrowd = true
    await step()
    stages.push(createCyclingLife(course, ground))
    if (installFinish) stages.push(installFinish(ground, faces))
    return stages
  } catch (err) {
    for (const stage of stages) stage.dispose()
    if (!ownedByCrowd) {
      for (const face of (await portraits) ?? []) {
        face.geometry.dispose()
        face.map.dispose()
      }
    }
    throw err
  }
}
