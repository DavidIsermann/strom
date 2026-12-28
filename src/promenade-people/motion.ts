export type Pedestrian = {
  x: number
  y: number
  z: number
  heading: number
  action: 'sit' | 'stand' | 'walk' | 'run'
  path?: { x: number; y: number; z: number }[]
}

export type Motion = {
  x: number
  y: number
  z: number
  heading: number
  distance: number
  speedFraction: number
  slope: number
  turn: number
  trip?: Trip
}

export type Trip = {
  elapsed: number
  duration: number
  speed: number
  length: number
  ramp: number
  /** Direction of travel, before the half-turn at the end. */
  heading: number
  /** Route at a distance from the start of this trip, extended past both ends. */
  locate(distance: number, target: Footprint): void
}

export type Footprint = Pick<Motion, 'x' | 'y' | 'z' | 'heading' | 'slope'>

/** Integral of the trapezoidal speed profile, also sampled at heel strikes. */
export function travelAt(
  { speed, ramp, length, duration }: Pick<Trip, 'speed' | 'ramp' | 'length' | 'duration'>,
  time: number,
) {
  const remaining = Math.max(0, duration - time)
  return time <= 0
    ? 0
    : time < ramp
      ? (speed * time * time) / (2 * ramp)
      : remaining < ramp
        ? length - (speed * remaining * remaining) / (2 * ramp)
        : speed * (time - ramp / 2)
}

type Point = Pick<Pedestrian, 'x' | 'y' | 'z'>
type Segment = { a: Point; b: Point; start: number; length: number; heading: number }

const smooth = (t: number) => t * t * (3 - 2 * t)
const blendAngle = (a: number, b: number, t: number) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * smooth(t)

/** Arc length on the ground plane. Always stay on the supplied route, including at turns. */
export function createMotion(person: Pedestrian, speed: number) {
  const segments: Segment[] = []
  let a: Point = person
  let length = 0
  if (person.action === 'walk' || person.action === 'run') {
    for (const b of person.path ?? []) {
      const dx = b.x - a.x
      const dz = b.z - a.z
      const span = Math.hypot(dx, dz)
      if (span < 1e-5) continue
      segments.push({ a, b, start: length, length: span, heading: Math.atan2(-dx, -dz) })
      a = b
      length += span
    }
  }

  const state: Motion = {
    x: person.x,
    y: person.y,
    z: person.z,
    heading: person.heading,
    distance: 0,
    speedFraction: 0,
    slope: 0,
    turn: 0,
  }
  // The same for every pace, so companions still arrive together.
  const ramp = Math.min(person.action === 'run' ? 1.3 : 0.8, length / speed)
  const travel = length / speed + ramp
  let outbound = true
  let index = 0

  // Neighbouring lookups start from the last segment. The result only depends
  // on the distance, never on the order of the calls.
  function locate(distance: number, target: Footprint) {
    const along = outbound ? distance : length - distance
    while (index > 0 && segments[index].start >= along) index--
    while (index + 1 < segments.length && segments[index + 1].start < along) index++
    const seg = segments[index]
    const local = along - seg.start
    const f = local / seg.length
    target.x = seg.a.x + f * (seg.b.x - seg.a.x)
    target.y = seg.a.y + f * (seg.b.y - seg.a.y)
    target.z = seg.a.z + f * (seg.b.z - seg.a.z)
    target.slope = ((outbound ? 1 : -1) * (seg.b.y - seg.a.y)) / seg.length
    const before = segments[index - 1]
    const after = segments[index + 1]
    const arc = Math.min(0.65, seg.length / 2)
    let yaw = seg.heading
    if (before && local < arc) yaw = blendAngle(before.heading, yaw, 0.5 + local / (2 * arc))
    else if (after && seg.length - local < arc) {
      yaw = blendAngle(yaw, after.heading, 0.5 - (seg.length - local) / (2 * arc))
    }
    target.heading = outbound ? yaw : yaw + Math.PI
  }

  const trip: Trip = { elapsed: 0, duration: travel, speed, length, ramp, heading: 0, locate }
  if (segments.length) state.trip = trip
  const pause = 1.14
  const half = travel + pause

  function sample(time: number) {
    if (!segments.length) return state
    const elapsed = Math.max(0, time)
    const lap = Math.floor(elapsed / half)
    const t = elapsed - lap * half
    const remaining = Math.max(0, travel - t)
    outbound = lap % 2 === 0
    trip.elapsed = Math.min(t, travel)
    const d = travelAt(trip, t)
    locate(d, state)
    trip.heading = state.heading
    state.distance = lap * length + d
    state.speedFraction = Math.min(1, t / ramp, remaining / ramp)
    const turn = smooth(Math.max(0, (t - travel) / pause))
    state.turn = outbound ? turn : -turn
    state.heading += Math.PI * state.turn
    return state
  }
  return sample
}

/** Neighbouring copies of the same path form a group. Keep their cadence individual. */
export function groupSpeeds(people: Pedestrian[], speeds: number[]) {
  const result = speeds.slice()
  for (let i = 1; i < people.length; i++) {
    const a = people[i]
    if (!a.path?.length || (a.action !== 'walk' && a.action !== 'run')) continue
    for (let j = 0; j < i; j++) {
      const b = people[j]
      if (a.action !== b.action || a.path.length !== b.path?.length) continue
      const dx = a.x - b.x
      const dz = a.z - b.z
      if (dx * dx + dz * dz > 1.8 ** 2 || Math.abs(a.y - b.y) > 0.18) continue
      const other = b.path
      const parallel = a.path.every(
        (p, k) => Math.abs(p.x - other[k].x - dx) < 0.001 && Math.abs(p.z - other[k].z - dz) < 0.001,
      )
      if (parallel) {
        result[i] = result[j]
        break
      }
    }
  }
  return result
}
