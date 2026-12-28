import type { Circuit, RouteId } from '../course'
import { offset, wrap } from '../path'
import { finishMetre, placement } from '../finishLine/placement'
import { points, zones } from './zones'

export type Ground = (x: number, z: number) => number
export type Side = -1 | 1

/** Space that belongs to one person, in metres. */
export const body = {
  /** Feet and torso. */
  feet: 0.35,
  /** Elbows and hands in every gesture. */
  reach: 0.6,
  /** Hands above the head. */
  height: 2.3,
} as const

/** Nobody stands further from the line, measured along the course. */
export const along = 11
/** Fewer than this do not look like an audience. The finish then stays without people. */
export const fewest = 3
/** Free space between two people, and between a person and the banner beside the line. */
const apart = 0.9,
  clear = 0.8
/** Without the data package the banks differ. Leave out what is no longer level with the road. */
const step = 0.75,
  slope = 0.24

/** One stretch of the course in which a person may stand between `near` and `far`, sideways from the riding line. */
export type Zone = { from: number; near: number; far: number }

/** The table reads `metres:near-far` with distances in decimetres. A lone `-` leaves the stretch empty. */
export function readZones(table: string): Zone[] {
  return table.split(' ').map((entry) => {
    const [, from, near, far] = /^(\d+):(?:(\d+)-(\d+)|-)$/.exec(entry)!
    return near
      ? { from: +from, near: +near / 10, far: +far / 10 }
      : { from: +from, near: Infinity, far: 0 }
  })
}

/** Single places are at least this far from the riding line. */
export const nearest = 2.9
const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
export const writePoint = (row: number) => letters[row]
/**
 * Single places, one entry for every full metre of the course: the distance to the riding line, or 0.
 * In the table a number skips that many metres, and a letter is a place, 10 cm further out than the one before.
 */
export function readPointOffsets(table: string, length: number): Uint8Array {
  // One byte in decimetres per metre. Skip the empty stretches in place.
  const offsets = new Uint8Array(table ? Math.ceil(length) : 0)
  const base = Math.round(10 * nearest)
  let at = 0,
    skip = 0
  for (let i = 0; i < table.length; i++) {
    const digit = table.charCodeAt(i) - 48
    if (digit >= 0 && digit <= 9) {
      skip = 10 * skip + digit
      continue
    }
    const row = letters.indexOf(table[i])
    at += skip
    if (row === -1 || at >= offsets.length) throw new RangeError('Invalid finish crowd table')
    offsets[at++] = base + row
    skip = 0
  }
  return offsets
}

const known = new Map<string, Zone[]>()
function table(id: RouteId, side: Side) {
  const key = id + side
  let list = known.get(key)
  if (!list) known.set(key, (list = readZones(zones[id][side < 0 ? 'left' : 'right'])))
  return list
}

/** The surveyed space beside a place on the course. `near` is infinite where nobody can stand. */
export function zoneAt(course: Circuit, metres: number, side: Side) {
  const list = table(course.id, side),
    s = wrap(metres, course.length)
  let lo = 0,
    hi = list.length
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (list[mid].from <= s) lo = mid
    else hi = mid
  }
  return list[lo]
}

const singles = new Map<string, Uint8Array>()
/** Distance of the single place at a full metre of the course, or 0 if there is none. */
export function pointAt(course: Circuit, metre: number, side: Side) {
  const key = course.id + side
  let list = singles.get(key)
  if (!list) {
    list = readPointOffsets(points[course.id]?.[side < 0 ? 'left' : 'right'] ?? '', course.length)
    singles.set(key, list)
  }
  return (list[metre] ?? 0) / 10
}

/** Decode only the course of this ride, before the final seconds of a timed goal. */
export function prepareSites(course: Circuit) {
  for (const side of [-1, 1] as const) {
    table(course.id, side)
    pointAt(course, 0, side)
  }
}

export type Spot = {
  /** Index of the person in the crew. */
  member: number
  x: number
  y: number
  z: number
  heading: number
  /** Position relative to the line and to the riding line. */
  along: number
  right: number
  /** On the quay the pavement carries the feet, not the terrain below it. */
  paved: boolean
}

// People who came together. Each entry is a member, metres along the course and metres behind the front row.
type Member = readonly [member: number, along: number, behind: number]
const groups: readonly { side: Side; at: number; members: readonly Member[] }[] = [
  {
    side: 1,
    at: 1.4,
    members: [
      [1, 0, 0],
      [6, 0.98, 0.14],
      [0, -0.93, 0.34],
    ],
  },
  {
    side: -1,
    at: 2.6,
    members: [
      [2, 0, 0.08],
      [5, 1.04, 0],
      [7, -0.96, 0.3],
    ],
  },
  {
    side: 1,
    at: 5.9,
    members: [
      [4, 0, 0],
      [3, 1.02, 0.18],
    ],
  },
]
/** Beside the preferred place first, then in steps of one metre and finally across the road. */
const shifts = [0, ...Array.from({ length: 2 * along }, (_, i) => [i + 1, -i - 1]).flat()]
const across = 3
/** People who came together stand no further from each other on single places. */
const close = 1.9

// On the inside of a bend two metres along the road span less than two metres of ground.
const near = (p: Spot, q: Spot) => Math.hypot(p.x - q.x, p.z - q.z)

/** Places for everyone who fits beside the finish. Pure data, also for a marker or a test. */
export function gather(course: Circuit, distance: number, ground: Ground): Spot[] {
  // The single places and the edge of their search window sit on whole metres.
  // Remove lap rounding noise before testing that edge and ranking equally close places.
  const metres = finishMetre(course, distance)
  const spots: Spot[] = []
  let single: Spot[] | undefined
  let masts: ReturnType<typeof placement>['masts'] | undefined

  function blocksBanner(at: number, right: number) {
    masts ??= placement(course, metres, ground).masts
    return masts.some(({ centre, width, section }) => {
      const pole = section.distance - metres
      const beside = Math.max(0, Math.abs(right - centre) - width / 2)
      if (Math.hypot(at - pole, beside) < clear) return true
      if (at > pole) return false
      // Seen from the approaching rider, nobody stands in front of the panel.
      return [9, 13, 20, 32, 55, 100].some((distance) => {
        const eye = -0.5
        const t = (distance + at) / (distance + pole)
        return Math.abs(eye + (centre - eye) * t - right) < (width / 2) * t + 0.3
      })
    })
  }

  function stand([member, offsetAlong, behind]: Member, side: Side, at: number, front: number) {
    const place = at + offsetAlong
    if (front + behind > zoneAt(course, metres + place, side).far) return
    return settle(member, place, side * (front + behind))
  }

  function settle(member: number, place: number, right: number): Spot | undefined {
    if (Math.abs(place) > along) return
    if (blocksBanner(place, right)) return
    const section = course.at(metres + place, 3.8)
    const { x, z } = offset(section, right)
    if (spots.some((p) => Math.hypot(p.x - x, p.z - z) < apart)) return
    const paved = course.quayside(metres + place)
    // The carriageway falls by a centimetre towards its edges where the lower quay ends.
    const y = paved ? section.y - (course.werft(metres + place) ? 0 : 0.01) : ground(x, z)
    if (!paved) {
      if (Math.abs(y - section.y) > step) return
      for (const [dx, dz] of [
        [0.3, 0],
        [0, 0.3],
      ])
        if (Math.abs(ground(x + dx, z + dz) - ground(x - dx, z - dz)) > 0.6 * slope) return
    }
    // Look a few metres up the road, towards the riders who are still to come.
    const side = Math.sign(right)
    const turn = Math.min(1, Math.max(0.12, Math.atan2(place + 5.5, Math.abs(right))))
    const c = side * Math.cos(turn),
      s = Math.sin(turn)
    const dx = section.dz * c - section.dx * s,
      dz = -section.dx * c - section.dz * s
    const heading = Math.atan2(-dx, -dz)
    return { member, x, y, z, heading, along: place, right, paved }
  }

  for (const { side, at, members } of groups) {
    const places = [side, -side as Side]
      .flatMap((s) =>
        shifts.map((shift) => ({
          side: s,
          at: at + shift,
          cost: Math.abs(shift) + (s === side ? 0 : across),
        })),
      )
      .sort((a, b) => a.cost - b.cost)
    // A group stays together. If there is no room for all of them, the last one is missing.
    fit: for (const team of members.length > 2 ? [members, members.slice(0, 2)] : [members])
      for (const place of places) {
        const front = Math.max(
          ...team.map(([, a]) => zoneAt(course, metres + place.at + a, place.side).near),
        )
        if (front === Infinity) continue
        const found = team.map((member) => stand(member, place.side, place.at, front))
        if (!found.every((p) => !!p)) continue
        if (found.some((p, i) => found.some((q, j) => i < j && near(p, q) < apart))) continue
        spots.push(...found)
        break fit
      }
  }
  for (const group of groups) fill(group)
  return spots.length < fewest ? [] : spots

  /** Whoever found no room in a strip goes to single places, with the others or at least in company. */
  function fill({ side, at, members }: (typeof groups)[number]) {
    const missing = members.filter(([member]) => !spots.some((p) => p.member === member))
    if (!missing.length) return
    const mates = spots.filter((p) => members.some(([member]) => member === p.member))
    const cost = (p: Spot) => Math.abs(p.along - at) + (Math.sign(p.right) === side ? 0 : across)
    const free = (single ??= alone())
      .filter((p) => spots.every((q) => near(p, q) >= apart))
      .sort((p, q) => cost(p) - cost(q))
    let best: Spot[] = []
    for (const first of free) {
      if (mates.length && !mates.some((p) => near(p, first) < close)) continue
      const team = [first]
      while (team.length < missing.length) {
        const next = free.find(
          (p) =>
            team.every((q) => near(p, q) >= apart) &&
            [...team, ...mates].some((q) => near(p, q) < close),
        )
        if (!next) break
        team.push(next)
      }
      if (team.length > best.length) best = team
      if (best.length === missing.length) break
    }
    if (best.length + mates.length < 2) return
    spots.push(...best.map((spot, i) => ({ ...spot, member: missing[i][0] })))
  }

  /** The surveyed single places on both sides, also across the seam between two laps. */
  function alone() {
    const list: Spot[] = []
    for (const lap of [-course.length, 0, course.length])
      for (
        let metre = Math.max(0, Math.ceil(metres - along - lap));
        metre <= metres + along - lap && metre < course.length;
        metre++
      )
        for (const side of [-1, 1] as const) {
          const right = side * pointAt(course, metre, side)
          const spot = right && settle(0, metre + lap - metres, right)
          if (spot) list.push(spot)
        }
    return list
  }
}
