import { Color } from 'three'
import { fanSpots } from '../messe'
import { createMotion, type Pedestrian } from '../promenade-people/motion'
import { dress, fabric as f } from '../promenade-people/wardrobe'
import { Path, type XYZ } from '../world/path'
import type { Kit } from './print'

type Traits = { turn?: number; wave?: boolean; skin?: number; hair?: number; shades?: boolean }
type Fan = [
  kit: Kit,
  along: number,
  across: number,
  height: number,
  gaze: number,
  face: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7,
  traits?: Traits,
]
type Group = { walk?: number; pace?: number; offset?: number; fans: Fan[] }

// Along and across are measured on the outbound dike. Positive across points
// inland. The two meeting points use the viewing directions of the fairground.
const groups: Group[] = [
  {
    walk: 8,
    pace: 1.22,
    offset: 6.8,
    fans: [
      ['away', 0.21, -0.19, 0.967, -0.47, 5],
      ['home', -0.32, 0.76, 1.059, 0.55, 4, { skin: 0x884e37, shades: true }],
    ],
  },
  {
    fans: [
      ['terrace', 0, 0.03, 1.044, 0.32, 2, { turn: 1.02 }],
      ['away', 1.18, -0.28, 0.947, 0.47, 1, { turn: 0.56, wave: true }],
      ['home', -1.08, 0.05, 0.985, -0.53, 6, { turn: -0.66 }],
    ],
  },
  {
    walk: 9,
    pace: 1.12,
    offset: 9.75,
    fans: [
      ['retro', 0.28, -0.27, 1.02, -0.46, 0, { shades: true }],
      ['away', 0.56, 0.67, 0.922, 0.56, 3],
      ['home', -0.87, 0.26, 0.848, 0.23, 2],
    ],
  },
  {
    fans: [
      ['classic', 1.24, 0.22, 0.981, 0.46, 3, { turn: -0.73 }],
      ['retro', -1.2, -0.36, 1.059, -0.48, 4, { turn: 0.12, skin: 0x995c42, shades: true }],
      ['home', 0.02, -0.29, 1.004, 0.34, 6, { turn: 1.34, wave: true }],
    ],
  },
  {
    walk: -8.7,
    pace: 1.29,
    offset: 5.2,
    fans: [
      ['home', 0.04, -0.38, 1.007, 0.48, 0],
      ['retro', 0.46, 0.62, 1.039, -0.43, 2],
    ],
  },
  {
    walk: 7,
    pace: 1.19,
    offset: 6,
    fans: [
      ['away', 0.3, -0.54, 1, -0.36, 7, { shades: true, hair: 0x39251d }],
      ['home', 0, 0.46, 1.054, 0.47, 6],
      ['retro', -1.01, -0.35, 0.995, -0.15, 0],
    ],
  },
  {
    walk: 4,
    pace: 1.08,
    offset: 4.5,
    fans: [
      ['retro', -0.34, -0.46, 0.988, -0.36, 2],
      ['away', 0.12, 0.45, 0.969, 0.48, 1, { shades: true }],
    ],
  },
]

function outfit(person: Pedestrian, index: number, kit: Kit, height: number, traits: Traits) {
  const look = dress(person, index)
  const { palette } = look
  const skin = new Color().fromArray(palette, f.skin * 4)
  const locks = new Color().fromArray(palette, f.hair * 4)
  const red = 0xd60624,
    white = 0xfff9ed
  const jeans = [0x29354a, 0x4c6882, 0x2d303f, 0x526576, 0x323441][index % 5]
  const long = kit === 'terrace' || kit === 'home'
  const color = (slot: number, value: number | Color) => new Color(value).toArray(palette, slot * 4)
  if (traits.hair !== undefined) {
    locks.set(traits.hair)
    color(f.hair, locks)
    color(f.brow, locks.clone().multiplyScalar(0.38))
  }
  if (traits.skin !== undefined) {
    skin.set(traits.skin)
    color(f.skin, skin)
    color(f.lip, skin.clone().multiply(new Color(0xab7872)))
  }
  const whiteSleeves = kit === 'home' && index % 2 === 0
  color(f.shirt, 0xffffff)
  color(f.accent, 0xffffff)
  color(f.coffee, red)
  color(f.sleeve, whiteSleeves ? white : red)
  color(f.trim, whiteSleeves ? red : white)
  color(f.trouser, jeans)
  color(f.calf, long ? jeans : skin)
  color(f.sock, long ? jeans : white)
  color(f.shoe, [0xebe9e0, 0x302e3a, 0xbf142b, 0x38435c][index % 4])
  // Two flags in the unused skin alpha channel for the portrait finish.
  const paint = kit === 'classic' || kit === 'retro'
  const beard = kit === 'terrace' || kit === 'retro'
  color(f.jaw, beard ? skin.lerp(locks, 0.72) : skin)
  palette[f.skin * 4 + 3] = Number(paint) + 2 * Number(beard)
  look.manner = 0.65 + 0.35 * look.manner
  look.cup = false
  look.glasses = !!traits.shades
  look.height = height
  look.width = height * (kit === 'terrace' ? 1.086 : kit === 'away' || kit === 'classic' ? 0.954 : 1)
  look.stride = 1.34 * height
  return look
}

// Reject a changed course crossing the swept rectangle of a walk. A segment
// is safe only when both of its endpoints lie beyond the same side. This also
// protects against long segments with no route sample close to the group.
function clear(
  route: readonly XYZ[],
  x: number,
  z: number,
  dx: number,
  dz: number,
  half: number,
  arm: number,
) {
  let prev = 0
  for (let i = 0; i <= route.length; i++) {
    const p = route[i % route.length]
    const u = (p.x - x) * dx + (p.z - z) * dz
    const v = (p.x - x) * -dz + (p.z - z) * dx
    const side = (u < -half - arm ? 1 : u > half + arm ? 2 : 0) | (v < -arm ? 4 : v > arm ? 8 : 0)
    if (i && !(side & prev)) return false
    prev = side
  }
  return true
}

export function cast(route: readonly XYZ[]) {
  if (route.length < 2) return []
  const road = new Path(route)
  let index = 0
  return groups.flatMap(({ walk = 0, pace = 1, offset = 0, fans }, group) => {
    const spot = fanSpots[group]
    const p = road.at(road.project(spot).distance)
    // On the plaza head north along the stadium approach.
    const dx = group < 5 ? p.dx : 0
    const dz = group < 5 ? p.dz : -1
    return fans.flatMap(([kit, along, across, height, gaze, face, traits = {}]) => {
      const id = index++
      const x = spot.x + along * dx - across * dz
      const z = spot.z + along * dz + across * dx
      const reach = kit === 'classic' ? 1.86 : 0.92
      if (!clear(route, x, z, dx, dz, Math.abs(walk), 3 + reach)) return []
      const end = { x: x + walk * dx, y: 0, z: z + walk * dz }
      const start: Pedestrian = {
        x: x - walk * dx,
        y: 0,
        z: z - walk * dz,
        heading: spot.heading + (traits.turn ?? 0),
        action: walk ? 'walk' : 'stand',
        path: [end],
      }
      const sample = createMotion(start, pace)
      const look = outfit(start, id, kit, height, traits)
      return [{ kit, face, group, start, end, sample, look, gaze, wave: !!traits.wave, offset }]
    })
  })
}
