import type { Circuit } from '../world/course'
import { Path, clamp, wrap, type Section, type XYZ } from '../world/path'

export const tau = 2 * Math.PI
export function ramp(x: number) {
  const u = clamp(x, 0, 1)
  return u * u * (3 - 2 * u)
}

// Signed chainage along the actual banks, positive on the east side.
// The near leg can run either with or against the riders. Start distances
// in metres are fixed independently of rider speed and frame rate.
type Site = [bank: number, birds: number, offshore: number, start: number, speed: number]
const urban: Site[] = [
  [6487, 3, 21, 24, 10.1], // Burgplatz
  [6920, 3, 15, 229, -11.4], // Werft
  [7588, 3, 17, 317, -10.1], // Landtag
  [4338, 3, 18, 242, 11.8], // Rheinpark
  [5390, 5, 17, 115, -11.2], // Tonhalle
]
const deich: Site[] = [
  [18386, 4, 15, 37, 10.7], // Golzheim, both directions
  [17450, 3, 18, 171, -11.4], // Messe
  [16282, 3, 18, 239, -11.6], // Lohausen
  [-3590, 4, 16, 202, -10.4], // Hafenkopf
  [4638, 3, 18, 77, 11.6], // Serm
  [6426, 5, 14, 131, -10.5], // Bockum
  [7539, 3, 16, 229, 11.1], // Wittlaer
  [8570, 4, 18, 146, -11.8],
  [10378, 4, 21, 68, 10.4], // Kaiserswerth, clear of the ferry
]

export type Reach = Section & {
  side: number
  birds: number
  offshore: number
  start: number
  speed: number
}

export function reaches(course: Circuit): Reach[] {
  const east = new Path(course.geography.eastBank, false)
  const west = new Path(course.geography.westBank, false)
  const sites = course.id === 'long' ? deich : urban.slice()
  if (course.id === 'north') sites.push([-2000, 4, 14, 171, -11.4])
  return sites.map(([bank, birds, offshore, start, speed]) => ({
    ...(bank > 0 ? east : west).at(Math.abs(bank), 100),
    side: Math.sign(bank),
    birds,
    offshore,
    start,
    speed,
  }))
}

const straight = 186
const radius = 30
const half = straight + Math.PI * radius
const stagger = [0, 8, 19, 28, 40]

// Two leads gradually separate from the rest and rejoin. All offsets are
// distances along the arc, so even at the ends the birds keep their spacing.
export function flight(reach: Reach, index: number, seconds: number, out: XYZ) {
  const t = seconds + reach.start * 0.13
  const gap = 0.5 - 0.5 * Math.cos(0.081 * t)
  const split = 0.5 - 0.5 * Math.cos(0.051 * t + 0.65)
  const delay = stagger[index] + (index > 1 ? 61 * split : 0) + index * 6 * gap
  const phase = 2.4 * index
  const dist =
    reach.start +
    reach.speed * seconds -
    Math.sign(reach.speed) * delay +
    1.6 * Math.sin(0.34 * t + phase)
  const s = wrap(dist, 2 * half)
  const u = s % half
  const arc = Math.max(0, u - straight) / radius
  const sign = s < half ? 1 : -1
  const drift = 4.7 * Math.sin(0.28 * t + phase) + 2.4 * Math.cos(0.51 * t - phase)
  // Drift follows the local normal, including around both ends. Reduce
  // it in the turns and match tangential velocity at both transitions.
  const r = radius - drift * (1 - 0.6 * Math.sin(arc) ** 2)
  const turn = arc + 0.5 * (radius / r - 1) * Math.sin(2 * arc)
  const along = sign * (Math.min(u, straight) - straight / 2 + r * Math.sin(turn))
  const across = reach.side * (reach.offshore + radius - sign * r * Math.cos(turn))
  out.x = reach.x + along * reach.dx - across * reach.dz
  out.z = reach.z + along * reach.dz + across * reach.dx

  // Shorter, powered climb and a long sink. A second, slower lift cycle
  // lets a bird gain height in a turn with its wings fully extended.
  const cycle = (0.418 + index * 0.013) * t + phase + 0.38 * Math.sin(0.13 * t + phase)
  const rise = cycle + 0.43 * Math.sin(cycle)
  const power = ramp((Math.cos(cycle) - 0.48) / 0.47)
  out.y = 16.4 + index * 0.87 + 2.35 * Math.sin(rise) + 1.31 * Math.sin(0.195 * t - phase)
  return power
}
