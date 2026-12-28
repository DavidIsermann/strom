import type { LoadingManager } from 'three'
import { createCyclingLife } from '../cycling-life'
import { airfield } from '../paderborn/airfield'
import { createField } from '../paderborn/field'
import { createLandmarks, replaced } from '../paderborn/landmarks'
import { places } from '../paderborn/places'
import { createValleyRoad, streetLights } from '../paderborn/road'
import { landscape } from '../paderborn/terrain'
import { district, woodland } from '../paderborn/town'
import type { Checkpoint } from './assembly'
import type { Circuit } from './course'
import type { InstallFinish } from './finishScene'
import type { Stage } from './renderer'

export async function paderborn(
  course: Circuit,
  manager: LoadingManager,
  step: Checkpoint,
  installFinish?: InstallFinish,
): Promise<Stage[]> {
  const stages: Stage[] = []
  try {
    await step('terrain')
    const field = createField(course)
    stages.push(await landscape(course, field, step))
    await step('route')
    stages.push(createValleyRoad(course, manager))
    await step('buildings')
    stages.push(await district(field, step, replaced))
    await step('places')
    stages.push(streetLights(course))
    stages.push(airfield(course, field))
    stages.push(places(course, field))
    stages.push(createLandmarks(course, field))
    await step()
    stages.push(woodland(field))
    await step('people')
    stages.push(createCyclingLife(course, field.ground))
    if (installFinish) stages.push(installFinish(field.ground))
    return stages
  } catch (error) {
    for (const stage of stages) stage.dispose()
    throw error
  }
}
