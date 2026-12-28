import {
  type Axis,
  entrance,
  interpolate,
  living,
  stations,
  type Station,
  west,
} from '../../src/handelshafen/survey'

/** Part of a walkway in plan, with the height of its lowest corner. */
export interface Deck {
  name: string
  y: number
  ring: [x: number, z: number][]
}

/** One quad between each pair of stations, from railing to railing. */
export const walkway = (name: string, list: Pick<Station, 'x' | 'z' | 'y' | 'rx' | 'rz' | 'half'>[]) =>
  list.slice(1).map((b, i): Deck => {
    const a = list[i]
    const edge = (p: typeof a, k: number): [number, number] => [
      p.x + k * p.half * p.rx,
      p.z + k * p.half * p.rz,
    ]
    return { name, y: Math.min(a.y, b.y), ring: [edge(a, -1), edge(a, 1), edge(b, 1), edge(b, -1)] }
  })

function straight(axis: Axis, centre: number, half: number, height: (s: number) => number) {
  const n = Math.ceil(axis.length / 6)
  return Array.from({ length: n + 1 }, (_, i) => {
    const s = (axis.length * i) / n
    const [x, y, z] = axis.at(s, centre, height(s))
    return { x, y, z, rx: -axis.dz, rz: axis.dx, half }
  })
}

/**
 * Both footbridges as src/handelshafen draws them, without the eastern ramp: that one follows
 * the course on the other bank. build.py leaves them out of the trees.
 */
export const decks: Deck[] = [
  ...walkway('span', straight(entrance.axis, entrance.centre, entrance.half, entrance.deck)),
  {
    name: 'west platform',
    y: entrance.deck(entrance.axis.length),
    ring: entrance.west.map(([s, t]) => {
      const [x, , z] = entrance.axis.at(s, t, 0)
      return [x, z]
    }),
  },
  ...walkway('west ramp', stations(west)),
  ...walkway(
    'living bridge',
    straight(living.axis, living.centre, living.half, (s) => interpolate(living.deck, s)),
  ),
]
