import type { Surface } from '../world/geometry'
import { clamp, mix, offset, type Section } from '../world/path'
import { sections } from './streets.json'

// Geobasis NRW DOP 350/5679 and 350/5680. The lighter path abuts the B7
// here. Between the two runs are parking bays, stops and the Aprather
// Straße crossing with its own paving and paint.
const runs = [
  [10720, 11156],
  [11684, 12261],
]

// On this side of the B7 the OSM road itself trips the left entrance
// probe. Only the accesses continuing across the path to the right
// need a dropped kerb.
const drives = sections.flatMap(([from, , , , right], i) =>
  right < 0 && runs.some(([a, b]) => from >= a && from < b) ? [[from, sections[i + 1][0]]] : [],
)

// The three-metre access in sites.streets at 12018 crosses the line
// but is missing from the right-hand profile.
drives.push([12016, 12020])

function edge(p: Section, start: number, end: number) {
  const s = p.distance
  const t = clamp(Math.min(s - start, end - s) / 7, 0, 1)
  let rise = 1
  for (const [from, to] of drives) rise = Math.min(rise, clamp(Math.max(from - s, s - to) / 2, 0, 1))

  // Join the ordinary half-metre gravel shoulder at both ends, including
  // its crossfall. The road-side lip drops towards the lower OSM asphalt.
  const outer = mix(2.5, 4.65, t)
  const kerb = (r: number, height: number) => offset(p, -2 - r, mix((-0.059 * r) / 0.5, height, t))
  return {
    tint: 1 + 0.6 * t,
    path: offset(p, -2),
    top: kerb(0.16, mix(-0.008, 0, rise)),
    foot: kerb(0.18, mix(-0.008, -0.035, rise)),
    gutter: kerb(0.42, mix(-0.01, -0.03, rise)),
    outer,
    join: offset(p, -outer, mix(-0.059, -0.029, t)),
    skirt: offset(p, -outer - 0.2, -0.23),
  }
}

/** Build the four-metre riding strip and its left shoulder in the existing
 * road batches. Keep the opposite shoulder and driveway mouths unchanged. */
export function bergischeLandstrasse(a: Section, b: Section, road: Surface, curbs: Surface) {
  const run = runs.find(([start, end]) => b.distance > start && a.distance < end)
  if (!run) return false
  const u = edge(a, run[0], run[1])
  const v = edge(b, run[0], run[1])
  const s = a.distance,
    length = b.distance - s
  for (const r of [-2, 2]) road.quad(a, offset(a, r), offset(b, r), b, 0, s, r, length, u.tint, v.tint)
  curbs.quad(u.path, u.top, v.top, v.path, 0, s, 0.16, length)
  curbs.quad(u.top, u.foot, v.foot, v.top, 0, s, 0.04, length, 0.42)
  curbs.quad(u.foot, u.gutter, v.gutter, v.foot, 0, s, 0.24, length, 0.64)
  road.quad(u.gutter, u.join, v.join, v.gutter, -2.42, s, 2.42 - u.outer, length)
  curbs.quad(u.join, u.skirt, v.skirt, v.join, 0, s, 0.2, length, 0.14)
  return true
}
