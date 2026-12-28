import { karlsberg, yaw } from '../karlsberg/site'
import { arena } from '../messewest/plaza'
import type { Pedestrian } from '../promenade-people'
import { seat } from '../promenade-people/rig'
import { patch, type Ground } from '../rheinpark/sites'
import { arms, places } from '../waldsaum/sites'
import { rows } from '../waldsaum/tracks'
import type { Circuit } from '../world/course'
import { clamp, mix, offset, type XYZ } from '../world/path'

export type Visitor = Pedestrian & {
  /** Stable rendezvous in course metres. Companions share this key and a travel clock. */
  group: number
  role?: 'map' | 'chat' | 'phone' | 'watch' | 'hound'
  bench?: number
}

type Point = Pick<XYZ, 'x' | 'z'>
const rad = Math.PI / 180
const facing = (a: Point, b: Point) => Math.atan2(a.x - b.x, a.z - b.z)

function frame({ x, z }: Point, heading: number) {
  const c = Math.cos(heading),
    s = Math.sin(heading)
  return (u: number, v: number) => ({ x: x + c * u + s * v, z: z - s * u + c * v })
}

/** Top of Eichkamp's slab walks. Sample the same crossfall along the
 * selected parallel strips, including the transition back to natural grade. */
function sidewalk(y: number, right: number, soil: number) {
  const t = clamp((Math.abs(right) - (right > 0 ? 2.33 : 3.83) - 0.48) / 3.3, 0, 1)
  const street = mix(y - 0.005, soil + 0.135, t * t * (3 - 2 * t))
  return 0.092 + (t === 0 ? street : Math.max(soil + 0.091, street))
}

// Clear only grass and ferns on the worn lines beside the road. The trees,
// avenue markings and understorey already have space for these paths.
type Outing = [from: number, to: number, right: number, pace: 'walk' | 'run', size?: number]
const spacing = 1.14
const verge: Outing[] = [
  [647, 571, -4.71, 'run'],
  [701, 739, 3.55, 'walk'],
  [1443, 1400, -4.73, 'walk'],
  [1584, 1621, -4.71, 'walk', 2],
  [1820, 1774, 3.54, 'run'],
  [2466, 2350, 3.55, 'run'],
  [2737, 2898, -4.72, 'run'],
  [3279, 3248, 3.52, 'walk', 2],
  [3498, 3381, 3.49, 'run'],
  [3959, 3997, -4.72, 'walk', 2],
  [4302, 4151, 3.58, 'run', 3],
  [4625, 4691, 3.53, 'walk'],
  [5141, 5205, 3.54, 'run', 2],
  [5834, 5740, -4.62, 'walk'],
  [6032, 5976, 3.55, 'run'],
  [6376, 6337, 3.52, 'walk', 2],
  [7184, 7299, -7.43, 'run'],
  [8729, 8591, -7.42, 'walk'],
  [8865, 8995, -7.43, 'run'],
  [9492, 9241, -7.41, 'run'],
  [10283, 10236, 3.54, 'walk'],
  [10652, 10754, -7.42, 'run'],
  [11557, 11454, -7.45, 'walk'],
  [12758, 12799, 3.58, 'run'],
  [15180, 15139, -7.45, 'walk'],
]
const lookouts: [number, number, number, number, Visitor['role']?][] = [
  [6610, 6608.8, -4.75, 12, 'chat'],
  [6610, 6610.3, -4.87, -162, 'chat'],
  [8336, 8335.5, -7.62, -40],
  [8336, 8336.92, -7.57, -106],
  [9784, 9783.6, -7.61, -39],
  [9784, 9784.97, -7.56, -91],
  [14654, 14653.58, -7.62, -32],
  [14654, 14654.91, -7.54, -117],
  [15325, 15325, -7.53, -41],
]
function sniffing(course: Circuit, ground: Ground) {
  return patch(course, ground, 1965, 4.23, 1.17)
}

type Disc = { x: number; z: number; radius: number }

export function groundExclusions(course: Circuit): Disc[] {
  const circles: Disc[] = []
  function protect(p: Point, radius: number) {
    circles.push({ x: p.x, z: p.z, radius })
  }
  for (const [from, to, right, , size = 1] of verge) {
    const half = size === 1 ? 0 : spacing / 2
    const n = Math.ceil(Math.abs(from - to) / 1.12)
    const lane = right + Math.sign(right) * half
    for (let i = 0; i <= n; i++) protect(offset(course.at(mix(from, to, i / n)), lane), 0.81 + half)
    if (size === 3) protect(offset(course.at(from), lane, 0, -Math.sign(to - from) * 1.6), 1.08)
  }
  for (const [, s, r] of lookouts) protect(offset(course.at(s), r), 0.79)
  const dog = sniffing(course, () => 0)
  protect(dog, 1.11)
  protect(dog.guest(0, 1.74, 0), 1.48)
  return circles
}

// No runtime tree search, relocation or random retries. The same horizontal
// envelopes are used in both terrain modes and by the offline clearance sweep.
export const treeExclusions: Disc[] = []

export function planHavelPeople(course: Circuit, ground: Ground) {
  const people: Visitor[] = []
  const dogs: ReturnType<typeof patch>[] = []

  function foot(p: Point, rise = 0): XYZ {
    return { x: p.x, z: p.z, y: ground(p.x, p.z) + rise }
  }
  function route(group: number, action: 'walk' | 'run', [p, ...path]: XYZ[]) {
    people.push({ ...p, action, heading: facing(p, path[0]), path, group })
  }
  function stand(group: number, p: XYZ, heading: number, role: Visitor['role'] = 'watch') {
    people.push({ ...p, action: 'stand', heading, group, role })
  }
  function along(s: number, right: number, paved: boolean) {
    const p = offset(course.at(s), right)
    const soil = ground(p.x, p.z)
    p.y = paved ? sidewalk(p.y, right, soil) : soil
    return p
  }
  function wait(group: number, s: number, right: number, degrees: number, role?: Visitor['role']) {
    const p = course.at(s)
    stand(group, along(s, right, s < 380 || s > 16160), Math.atan2(-p.dx, -p.dz) - degrees * rad, role)
  }

  // A loose leading pair and a third runner tucked in behind. Each follows
  // their own arclength and camber. Keep the two outside lines on bends.
  function pass(from: number, to: number, right: number, action: 'walk' | 'run', count = 1) {
    const n = Math.ceil(Math.abs(to - from) / 0.86)
    const paved = from < 380 || from > 16160
    const direction = Math.sign(to - from)
    for (let k = 0; k < count; k++) {
      const advance = [0, 0.33, -1.96][k] * direction
      const lane = right + [0, spacing, spacing / 2][k] * Math.sign(right)
      const points: XYZ[] = []
      for (let j = 0; j <= n; j++) {
        const s = mix(from, to, j / n) + advance
        points.push(along(s, lane + 0.054 * Math.sin(s * 0.157 + k), paved))
      }
      route(from, action, points)
    }
  }

  // Step on the actual crown of the surveyed approach, well short of its
  // feathered end. The sign of the station chooses the bank at a crossroads.
  function trail(s: number, from: number, to: number, pair = false) {
    const arm = arms.find((a) => Math.round(a[1]) * Math.sign(a[2]) === s)!
    const strip = rows(course, ground, arm).filter(
      (row) => row[0].d >= Math.min(from, to) && row[0].d <= Math.max(from, to),
    )
    if (from > to) strip.reverse()
    for (const lateral of pair ? [-0.56, 0.56] : [0]) {
      const points = strip.map((row) => {
        const mid = (row.length - 1) / 2
        const index = mid + lateral / row[mid + 1].u
        const i = Math.floor(index),
          t = index - i
        const a = row[i],
          b = row[i + 1]
        return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t) }
      })
      route(s, 'walk', points)
    }
  }
  function rest(id: number, ...spots: number[]) {
    const [, , s, x, z, angle] = places.find(([key]) => key === id)!
    const local = frame({ x, z }, -angle)
    for (const u of spots) {
      // The slats top out at 46 cm. The backrest is on local -Z.
      people.push({
        ...local(u, 0.046),
        y: ground(x, z) + 0.46 - seat,
        action: 'sit',
        bench: id,
        heading: Math.PI - angle - 0.24 * u,
        group: s,
      })
    }
  }

  for (const route of verge) pass(...route)
  for (const spot of lookouts) wait(...spot)

  // S Grunewald, Pappelplatz and the wooded edge of the Krone.
  wait(144, 143.5, -4.91, 13, 'chat')
  wait(144, 144.98, -4.92, 161, 'chat')
  rest(1142506668, -0.56, 0.51)
  trail(1100, 27, 8, true)
  trail(1478, 3, 26)
  const dog = sniffing(course, ground)
  dogs.push(dog)
  // Same belt and companion anchors as the Rheinpark hound, kept in the
  // CPU plan even when no Three.js model has been constructed.
  people.push(
    { ...dog.guest(0.67, 1.38, 0.8), group: 1965, role: 'hound' },
    { ...dog.guest(-0.81, 2.25, -1.08), group: 1965, role: 'chat' },
  )
  trail(2234, 6, 24)

  // Two hikers comparing the map at Hüttenweg. Face the printed (+Z) side.
  const [, , metre, x, z, angle] = places.find(([id]) => id === 648259576)!
  const map = frame({ x, z }, -angle)
  for (const u of [-0.59, 0.57]) {
    const p = map(u, 1.39 + 0.19 * u)
    stand(metre, foot(p, 0.023), facing(p, map(u * 0.27, 0)), 'map')
  }
  trail(2992, 28, 4, true)
  trail(3365, 3.1, 26)
  trail(3748, 30, 8, true)
  rest(9505529198, 0.55)
  trail(4505, 7, 26)
  trail(4882, 31, 9, true)
  rest(410058281, -0.33)
  trail(5646, 11, 31)
  trail(6059, 26, 9, true)

  // Havelchaussee. Stay outside the full carriageway, even where it widens.
  trail(7055, 26, 8, true)
  trail(7537, 9, 26)
  trail(-7860, 20, 9, true)
  trail(-8495, 4, 18)
  trail(-9936, 24, 15, true)
  trail(-10064, 11, 23)
  trail(-10119, 16, 6, true)
  trail(10781, 27, 9, true)

  // Grunewaldturm. The approach leads towards the break in the
  // chain fence in front of the steps. Two people on the podium.
  const tower = frame(karlsberg, yaw)
  for (const u of [0.08, 1.23]) {
    route(
      11330,
      'walk',
      Array.from({ length: 69 }, (_, i) => foot(tower(u, 77 - i * 0.76))),
    )
  }
  const podium = ground(karlsberg.x, karlsberg.z) + 3.5
  for (const u of [-9.42, -8.17])
    stand(11308, { ...tower(u, 10.84), y: podium }, yaw + Math.PI + (u + 8.8) * 0.46)
  for (const v of [-13.84, -15.1])
    stand(11282, foot(tower(-22.85, v)), yaw + (v > -14 ? 0.25 : Math.PI - 0.32), 'chat')
  trail(-11638, 21, 7)
  trail(-12063, 6.5, 20, true)
  trail(-12453, 21, 8)
  trail(13047, 31, 9, true)
  trail(13293, 11, 30)
  trail(-13566, 29, 12, true)
  trail(-14363, 9, 19)

  // Westend. Walk on raised pavement, pause by the shelters, then return
  // across the station forecourts. Leave the bridges and cycle tracks empty.
  pass(16278, 16257, 3.72, 'walk')
  wait(16419, 16419, -4.98, 76)
  wait(16945, 16945, -4.88, 108, 'phone')
  pass(17188, 17172, -4.54, 'walk')
  wait(17696, 17694, 7.49, 0, 'phone')
  pass(17985, 17961, -4.61, 'walk')
  wait(18079, 18083.55, -4.95, -137, 'phone')
  pass(18348, 18412, -4.56, 'walk')
  wait(18613, 18606.58, -4.58, 61)
  pass(18885, 18817, -4.96, 'walk', 2)
  pass(19029, 19043, 6.32, 'walk', 2)
  pass(19377, 19339, 3.69, 'walk', 2)

  const plaza = frame(arena, arena.yaw)
  for (const u of [-24.57, -23.43]) {
    route(
      20431,
      'walk',
      Array.from({ length: 33 }, (_, i) => foot(plaza(u, 154 - i * 0.86), 0.097)),
    )
  }
  for (const u of [-7.52, -6.14])
    stand(20452, foot(plaza(u, 145), 0.097), arena.yaw + (u + 6.83) * 1.78, 'chat')
  pass(20663, 20649, 3.68, 'walk')
  pass(20709, 20758, 3.6, 'walk')
  wait(20995, 20992, -8.88, -124, 'phone')
  pass(21107, 21025, -4.55, 'walk')
  wait(21328, 21330, 3.77, 134)
  pass(21364, 21447, -4.51, 'walk')
  wait(21735, 21733.3, -5.05, 92, 'phone')
  pass(21948, 21828, -4.53, 'run')
  wait(22063, 22063.05, 3.86, -87)
  wait(22104, 22103.5, 9.65, 131, 'phone')
  wait(22115, 22113.81, 28.96, 32)
  wait(4, 1.7, 15.43, -124, 'phone')
  wait(4, -2.05, 14.43, 45)
  return { people, dogs }
}
