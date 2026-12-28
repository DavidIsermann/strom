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
import { district, woodland } from '../paderborn/town'
import grid from '../paderborn/lake-relief.json'
import { createField } from '../paderborn/field'
import { createValleyRoad, streetLights } from '../paderborn/road'
import { landscape } from '../paderborn/terrain'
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
): Promise<Stage[]> {
  const stages: Stage[] = []
  try {
    await step('terrain')
    const field = createField(course, grid, water)
    stages.push(await landscape(course, field, step))
    const lakes = lakeSurfaces(water, sun, quality)
    stages.push(lakes)
    await step('route')
    stages.push(createValleyRoad(course, manager))
    await step('buildings')
    stages.push(await district(field, step, sites))
    await step('places')
    stages.push(streetLights(course, field.ground))
    stages.push(underpasses(course, field))
    stages.push(neuhaus())
    stages.push(stadium(field))
    stages.push(lippesee(course))
    stages.push(fischteiche(field))
    lakes.setLights(stages)
    await step()
    stages.push(woodland(field, sites, true))
    await step('people')
    stages.push(createCyclingLife(course, field.ground))
    if (installFinish) stages.push(installFinish(field.ground))
    return stages
  } catch (error) {
    for (const stage of stages) stage.dispose()
    throw error
  }
}
