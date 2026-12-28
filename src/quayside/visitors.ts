import type { Walker } from '../world/quay'
import { deck } from './baeckertreppe'
import { siteOf, type Side } from './profile'
import { level, plan } from './rheinort'

/** Guests at the two parapets. Upright figures only, nobody on the stairs. */
export function visitors(station: (i: number) => Side, people: Walker[]) {
  const { frame, top } = siteOf(station, 'rheinort').survey
  const stand = (s: number, right: number, height: number, turn: number) => {
    const here = frame(s, right, height),
      ahead = frame(s + 1, right, height)
    const yaw = Math.atan2(ahead.x - here.x, ahead.z - here.z)
    people.push({ ...here, action: 'stand', heading: yaw + Math.PI / 2 + turn })
  }
  const terrace = plan.face - 0.72,
    bay = plan.bay.face - 0.72
  stand(345.1, terrace, level.deck, -0.2)
  stand(349.2, bay, level.deck, 0.35)
  stand(350.15, bay, level.deck, -0.45)
  stand(353.1, bay, level.deck, 0.1)
  stand(357, terrace, level.deck, 0.5)
  stand(357.9, terrace - 0.05, level.deck, -0.6)
  stand(517.1, deck.face - 0.74, top(518) + 0.018, 0.15)
}
