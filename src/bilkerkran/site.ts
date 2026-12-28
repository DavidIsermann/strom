import { project } from '../course'
import {
  banks,
  interpolate,
  spacing,
  walkWidth,
  type Bank,
  type Ground,
} from '../parlamentsufer/profile'
import type { Circuit } from '../world/course'
import { mix, offset, type XYZ } from '../world/path'

/** Slewing centre derived from the OSM node, the DOP and DOM1. The jib has been
 * locked in this direction, 36.7° north of east. */
const angle = (36.7 * Math.PI) / 180
const node = project(51.2185457, 6.7603322)
export const jib = { x: Math.cos(angle), z: -Math.sin(angle) }
export const surveyed = { x: node.x + jib.x * 2.55, z: node.z + jib.z * 2.55 }

/** The simulated cycle path runs across the real plinth. The crane moves
 * straight towards the river, onto the lawn between path and river walk. */
export const lateral = 7.9
/** Radius of the concrete ring, the only part that touches the ground. */
export const plinth = 2.8

export interface Site {
  /** Metres from the start of the lap. */
  at: number
  centre: XYZ
  /** Lowest point of the plinth, buried on every side. */
  footing: number
}

/** Upper surface of the finished bank between two of its sections. */
function surface(a: Bank, b: Bank, t: number, right: number) {
  const height = (bank: Bank) => {
    if (right < bank.edge - walkWidth) return interpolate(bank.lawn, right)
    if (right < bank.edge) return bank.level
    return interpolate([...bank.pitch, ...bank.rubble.slice(1)], right)
  }
  return mix(height(a), height(b), t)
}

/** Undefined on other routes and wherever the bank itself is missing. */
export function locate(course: Circuit, ground: Ground, list = banks(course, ground)): Site | undefined {
  if (!list.length) return
  const at = course.project(surveyed).distance
  const p = course.at(at, 4.4)
  const first = list[0].p.distance
  let top = -Infinity,
    low = Infinity
  for (let x = -plinth; x <= plinth; x += 0.35)
    for (let z = -plinth; z <= plinth; z += 0.35) {
      if (Math.hypot(x, z) > plinth) continue
      const k = (at + x - first) / spacing
      const i = Math.floor(k)
      if (i < 0 || i > list.length - 2) return
      const q = offset(p, lateral + z, 0, x)
      const soil = ground(q.x, q.z)
      const finished = Math.max(soil, surface(list[i], list[i + 1], k - i, lateral + z))
      top = Math.max(top, finished)
      low = Math.min(low, soil, finished)
    }
  return { at, centre: { ...offset(p, lateral), y: top + 0.04 }, footing: low - 0.5 }
}
