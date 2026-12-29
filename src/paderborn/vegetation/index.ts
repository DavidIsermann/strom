import { atlas } from '../../grunewald/atlas'
import { model, species } from '../../grunewald/growth'
import { render } from '../../grunewald/render'
import { renderTrees } from '../../nordgruen/render'
import type { Checkpoint } from '../../world/assembly'
import type { Circuit } from '../../world/course'
import type { Stage } from '../../world/renderer'
import { plan, type Exclusion, type Ground } from './plan'
import { understorey } from './understorey'
import { createUndergrowth } from './undergrowth'

export type { Exclusion } from './plan'

/** Measured trees, hedges and the ground flora. `exclusions` keep landmarks free of plants. */
export async function vegetation(
  course: Circuit,
  ground: Ground,
  exclusions: readonly Exclusion[] = [],
  step: Checkpoint = async () => {},
): Promise<Stage[]> {
  const stages: Stage[] = []
  try {
    const { forest, open } = plan(course, ground, exclusions)
    await step()
    forest.push(...understorey(course, ground, exclusions, forest))
    const models = species.map((_, i) => model(i))
    const woods = render(forest, models, await atlas(models))
    woods.root.name = 'Paderborn · Laubwald und Gärten'
    stages.push(woods)
    await step()
    const avenues = renderTrees(open)
    avenues.root.name = 'Paderborn · Hecken und Straßenbäume'
    stages.push(avenues)
    await step()
    stages.push(createUndergrowth(course, ground, exclusions))
    return stages
  } catch (error) {
    for (const stage of stages) stage.dispose()
    throw error
  }
}
