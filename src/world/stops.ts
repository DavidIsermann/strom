import { arenaSpot, havelViews, wittlaer759, type Circuit } from './course'
import { wrap } from './path'

export type Stop = { name: string; at: number }

/** Where a ride from each section begins, in the order of the course. */
export function sectionStarts(course: Circuit): Stop[] {
  return course.splits.map(({ name, at }) => ({ name, at: startMetres(course, at) }))
}

/** Every named place a rider can start from. */
export function routeStops(course: Circuit): Stop[] {
  const stops = sectionStarts(course)
  if (course.id === 'long') {
    stops.push(
      { name: 'Rheinkilometer 759', at: wittlaer759 - 28 },
      { name: 'Blick zur Arena', at: arenaSpot },
    )
  } else if (course.id === 'havel') {
    stops.push(
      { name: 'Fähre Lindwerder', at: havelViews.lindwerder },
      { name: 'Blick zum Grunewaldturm', at: havelViews.tower },
      { name: 'Segelhafen', at: havelViews.marina },
      { name: 'Unter dem Stahlbogen', at: havelViews.truss },
      { name: 'Blick zum Funkturm', at: havelViews.radio },
      { name: 'Blick zur Messe', at: havelViews.fair },
    )
  } else if (course.downtownRhine) {
    stops.push({ name: 'Jachthafen', at: 1538 }, { name: 'Büdchen am Rhein', at: course.length - 710 })
  }
  stops.sort((a, b) => a.at - b.at)
  return stops
}

// Arc-length wrapping can move an exact split a fraction of a nanometre into the previous segment.
function startMetres(course: Circuit, metres: number) {
  return wrap(metres, course.length) < metres ? metres + 1e-8 : metres
}
