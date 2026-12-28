import { faceFor } from '../portraits'
import { createMotion } from '../promenade-people/motion'
import { dress, fabric, type Outfit } from '../promenade-people/wardrobe'
import { horizontal, seeded, type XYZ } from '../world/path'
import type { Visitor } from './plan'

export const portraitRange = 20
export const range = 160

function bounds(members: Visitor[]) {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  for (const person of members) {
    for (const q of [person, ...(person.path ?? [])]) {
      left = Math.min(left, q.x)
      right = Math.max(right, q.x)
      top = Math.min(top, q.z)
      bottom = Math.max(bottom, q.z)
    }
  }
  return { left, right, top, bottom }
}

type Area = ReturnType<typeof bounds>
export function overlap(a: Area, b: Area, radius: number) {
  const x = Math.max(0, a.left - b.right, b.left - a.right)
  const z = Math.max(0, a.top - b.bottom, b.top - a.bottom)
  return x * x + z * z <= 4 * radius * radius
}

function costume(person: Visitor, index: number, company: Outfit[]) {
  // Pick from the existing wardrobe. Avoid twin portraits and identical
  // jackets wherever two people can appear in the same close-up.
  let look: Outfit
  for (let i = 0; ; i++) {
    look = dress(person, index + i * 137)
    if (
      i === 32 ||
      company.every(
        (other) =>
          faceFor(other) !== faceFor(look) &&
          other.palette[4 * fabric.shirt] !== look.palette[4 * fabric.shirt],
      )
    )
      break
  }
  if (person.role || person.path) {
    look.cup = false
    look.phone = person.role === 'phone'
  }
  if (person.role === 'map') look.pack = true
  if (person.role === 'chat') look.manner = Math.max(0.55, look.manner)
  if (person.role === 'watch' || person.role === 'hound') look.manner *= 0.36
  return look
}

function length(person: Visitor) {
  let prev: XYZ = person,
    total = 0
  for (const q of person.path ?? []) {
    total += horizontal(prev, q)
    prev = q
  }
  return total
}

export function walks(people: Visitor[]) {
  const groups = new Map<number, Visitor[]>()
  for (const p of people) {
    const group = groups.get(p.group)
    if (group) group.push(p)
    else groups.set(p.group, [p])
  }
  // Reserve a face for the whole walk. No per-frame sorting or identity
  // changes when the camera crosses between two neighbouring groups.
  const dressed: { area: Area; look: Outfit }[] = []
  return Array.from(groups, ([id, members]) => {
    const random = seeded(Math.round(id * 100))
    const offset = 11 + 71 * random()
    const area = bounds(members)
    const outfits = dressed
      .filter((other) => overlap(area, other.area, portraitRange))
      .map((other) => other.look)
    let duration = 0
    const actors = members.map((person, index) => {
      const look = costume(person, Math.floor(random() * 10000), outfits)
      outfits.push(look)
      dressed.push({ area, look })
      // Match arrival times even when one companion takes the outside of a
      // bend. Each rig retains its own stride, height, phase and heel strikes.
      const distance = length(person)
      if (!index) duration = distance / look.speed
      const travel = createMotion(person, duration ? distance / duration : look.speed)
      const state = travel(0)
      function sample(t: number) {
        // Small, bounded changes of pace. Using the same adjusted time for
        // trip distance and gait keeps planted feet fixed during a catch-up.
        const variation = 0.068 * Math.sin(t * 0.7 + look.phase * Math.PI * 2)
        return travel(t + offset + variation)
      }
      return { person, look, sample, state, distanceSq: 0 }
    })
    return { actors, ...area }
  })
}
