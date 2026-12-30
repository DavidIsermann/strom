import type { LoadingManager, Vector3 } from 'three'
import { stadium } from '../loensstadion'
import { lippesee } from '../lippesee'
import { fischteiche } from '../fischteiche'
import { neuhaus } from '../neuhaus'
import { underpasses } from '../paderborn/underpasses'
import { createCyclingLife } from '../cycling-life'
import sites from '../paderborn/lake-sites.json'
import { water } from '../paderborn/lakes.json'
import { lakeSurfaces } from '../paderborn/lakes'
import { createPaderbornCity } from '../paderborn/city'
import { district, woodland } from '../paderborn/lakeTown'
import grid from '../paderborn/lake-relief.json'
import { createField } from '../paderborn/lakeField'
import { createLakeRoad, streetLights } from '../paderborn/lakeRoad'
import { landscape } from '../paderborn/lakeTerrain'
import type { Checkpoint } from './assembly'
import type { Circuit } from './course'
import type { InstallFinish } from './finishScene'
import type { Stage } from './renderer'

export async function seentour(
  course: Circuit,
  manager: LoadingManager,
  step: Checkpoint,
  installFinish?: InstallFinish,
  sun?: Vector3,
  quality?: () => string,
  signal?: AbortSignal,
): Promise<Stage[]> {
  const stages: Stage[] = []
  try {
    await step('terrain')
    const field = createField(course, grid, water)
    stages.push(await landscape(field, step))
    const lakes = lakeSurfaces(water, sun, quality)
    stages.push(lakes)
    await step('route')
    stages.push(createLakeRoad(course, manager))
    await step('buildings')
    stages.push(await district(field, step, sites))
    stages.push(await createPaderbornCity(course, field.ground, [], signal))
    await step('places')
    stages.push(streetLights(course, field.ground))
    stages.push(underpasses(course, field))
    stages.push(neuhaus())
    stages.push(stadium(field))
    stages.push(lippesee(course))
    stages.push(fischteiche(field))
    lakes.setLights(stages)
    await step()
    stages.push(woodland(field, sites))
    await step('people')
    stages.push(createCyclingLife(course, field.ground))
    if (installFinish) stages.push(installFinish(field.ground))
    return stages
  } catch (error) {
    for (const stage of stages) stage.dispose()
    throw error
  }
}
