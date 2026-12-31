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
import { loadPortraits } from '../portraits'
import { roadside, strollers } from '../paderborn/lakeLife'
import { groundLevel, pavedLevel } from '../paderborn/lakeLife/ground'
import { parking } from '../paderborn/lakeLife/parking'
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
  signal?.throwIfAborted()
  const portraits = loadPortraits(signal)
  let ownedByCrowd = false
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
    const ground = groundLevel(field)
    stages.push(streetLights(course, field.ground))
    stages.push(roadside(course, ground))
    stages.push(parking(pavedLevel(ground)))
    await step()
    stages.push(underpasses(course, field))
    stages.push(neuhaus())
    stages.push(stadium(field))
    stages.push(lippesee(course))
    stages.push(fischteiche(field))
    lakes.setLights(stages)
    await step()
    stages.push(woodland(field, sites))
    await step('people')
    const faces = await portraits
    signal?.throwIfAborted()
    stages.push(strollers(course, ground, faces))
    ownedByCrowd = true
    stages.push(createCyclingLife(course, field.ground))
    if (installFinish) stages.push(installFinish(field.ground))
    return stages
  } catch (error) {
    for (const stage of stages) stage.dispose()
    if (!ownedByCrowd) {
      for (const face of (await portraits) ?? []) {
        face.geometry.dispose()
        face.map.dispose()
      }
    }
    throw error
  }
}
