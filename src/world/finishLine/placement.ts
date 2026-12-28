import type { Circuit } from '../course'
import { offset, wrap, type Section } from '../path'
import { carriageway, type Carriageway } from './profile'
import { mounts } from './mounts'

export type Ground = (x: number, z: number) => number
export type Side = -1 | 1

export const banner = {
  wide: 0.6,
  slim: 0.4,
  /** Height of the panel above the riding line. Raised panels clear the railings on the bridges. */
  low: 0.62,
  lowered: 0.45,
  raised: 1.5,
  height: 2.33,
  /** Distance between the panel and the centre of its pole. */
  pole: 0.035,
} as const
/** A mast may stand this far from the line if a tree, bench or bollard takes the place beside it. */
export const slip = 9
/**
 * Base plate of a pole: half its width, and how far it reaches below and above the foot. It goes down
 * to the slab in the gutter beside the kerbs of the northern bridges, 9 cm below the road.
 */
export const plate = { half: 0.085, down: 0.11, up: 0.022 } as const
/** Lowest and highest ground a pole can stand on, relative to the riding line. */
const depth = 2.5,
  rise = 0.3
/** Beside the line first, then in steps of half a metre beyond it and before it. */
const shifts = [0, ...Array.from({ length: 2 * slip }, (_, i) => [(i + 1) / 2, -(i + 1) / 2]).flat()]

/** One stretch of the course with the same free place beside it. `centre` is a distance to the riding line. */
export type Mount = { from: number; centre: number; width: number; raised: boolean; lowered?: boolean }
export type Mast = {
  side: Side
  /** Cross-section in which the mast stands. Usually that of the line itself. */
  section: Section
  /** Lateral positions, positive to the rider's right. */
  centre: number
  pole: number
  width: number
  /** Heights relative to the riding line. */
  bottom: number
  foot: number
}
export type Placement = { at: number; section: Section; road: Carriageway; masts: Mast[] }

/** The table reads `metres centre-in-decimetres kind`: w wide, s slim, r raised over a railing, u under a bridge, - none. */
export function readMounts(table: string): Mount[] {
  return table.split(' ').map((entry) => {
    const [, from, centre, kind] = /^(\d+):(\d*)([wsru-])$/.exec(entry)!
    return {
      from: +from,
      centre: +centre / 10,
      width: kind === '-' ? 0 : kind === 'w' ? banner.wide : banner.slim,
      raised: kind === 'r',
      lowered: kind === 'u',
    }
  })
}
const known = new Map<string, Mount[]>()
function table(course: Circuit, side: Side) {
  const key = course.id + side
  let list = known.get(key)
  if (!list) known.set(key, (list = readMounts(mounts[course.id][side < 0 ? 'left' : 'right'])))
  return list
}

function mountAt(list: Mount[], s: number) {
  let lo = 0,
    hi = list.length
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (list[mid].from <= s) lo = mid
    else hi = mid
  }
  return list[lo]
}

/** The deck of a bridge, its ramps and the stones of the quay are not part of the terrain. */
const built = (course: Circuit, s: number) => course.viaduct(s) || course.quayside(s)
/** Distance to the joint between such a structure and the ground. */
const joint = 0.5

/** The same survey metre for flags and people, even after many laps of fractional length. */
export function finishMetre(course: Circuit, distance: number) {
  const local = wrap(distance, course.length)
  return course.length - local < 1e-6 ? 0 : Math.round(local * 1e6) / 1e6
}

function mast(course: Circuit, s: number, side: Side, ground: Ground): Mast | undefined {
  const mount = mountAt(table(course, side), finishMetre(course, s))
  const { width, raised } = mount
  if (!width || built(course, s - joint) !== built(course, s + joint)) return
  const section = course.at(s, 3.8)
  const centre = side * mount.centre
  // On a bridge the pole stands inside the railing and the panel reaches out over it.
  const pole = centre + (raised ? -side : side) * (width / 2 + banner.pole)
  // The survey only admits places on a structure where the whole base plate rests on it.
  let foot = 0
  if (!built(course, s)) {
    // On a bank the lowest corner counts, so that no edge of the plate hangs in the air.
    foot = rise
    for (const across of [-plate.half, plate.half])
      for (const along of [-plate.half, plate.half]) {
        const at = offset(section, pole + across, 0, along)
        foot = Math.min(foot, ground(at.x, at.z) - section.y)
      }
    if (foot < -depth) return
  }
  const bottom = raised ? banner.raised : mount.lowered ? banner.lowered : banner.low
  return { side, section, centre, pole, width, bottom, foot }
}

/**
 * Both masts beside the line if possible. Otherwise they give way together: a pair close to each other
 * counts more than one mast at the line, and the shorter way wins among equal pairs.
 */
function pair(course: Circuit, metres: number, ground: Ground): Mast[] {
  const free = ([-1, 1] as const).map((side) => {
    const known = new Map<number, Mast | undefined>()
    return (shift: number) => {
      if (!known.has(shift)) known.set(shift, mast(course, metres + shift, side, ground))
      return known.get(shift)
    }
  })
  let best: Mast[] = [],
    least = Infinity
  for (const a of shifts)
    for (const b of shifts) {
      const cost = Math.abs(a - b) + (Math.abs(a) + Math.abs(b)) / 2
      if (cost >= least) continue
      const left = free[0](a),
        right = left && free[1](b)
      if (!right) continue
      least = cost
      best = [left, right]
    }
  if (best.length) return best
  // A few short stretches only have room on one side.
  for (const shift of shifts)
    for (const side of free) {
      const single = side(shift)
      if (single) return [single]
    }
  return []
}

/** Everything that depends on the place, without any geometry. `metres` may run over several laps. */
export function placement(course: Circuit, metres: number, ground: Ground): Placement {
  const section = course.at(metres, 3.8)
  const masts = pair(course, metres, ground)
  return { at: metres, section, road: carriageway(course, metres, section), masts }
}
