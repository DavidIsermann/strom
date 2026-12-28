import { Color } from 'three'
import { dress, fabric as f, type Outfit } from '../../promenade-people/wardrobe'

export type Gesture = 'clap' | 'high' | 'raise' | 'wave' | 'fist' | 'hips'
type Person = {
  /** Portrait page and the cut that belongs to it: 0 running shirt, 1 sports shirt, 2 windbreaker, 3 singlet. */
  face: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7
  style: 0 | 1 | 2 | 3
  height: number
  skin: number
  hair: number
  shirt: number
  accent: number
  trouser: number
  shoe: number
  /** Long tights instead of shorts. */
  long?: boolean
  beard?: boolean
  glasses?: boolean
  visor?: boolean
  /** Contrapposto, from the left to the right leg. */
  lean: number
  /** What the person does between two rounds of applause, and as the rider comes past. */
  rest: 'hang' | 'hips' | 'ready'
  cheer: 'raise' | 'wave' | 'fist' | 'high'
  hand: -1 | 1
  /** Claps per second. */
  rate: number
}

// Everyday sportswear in the muted dyes of the promenade, without prints of a club or a brand.
// Every face appears once, so two people never look alike.
export const crew: readonly Person[] = [
  {
    face: 0,
    style: 0,
    height: 1.02,
    skin: 0xd19c7a,
    hair: 0x382921,
    shirt: 0x457876,
    accent: 0xd9d2be,
    trouser: 0x33373f,
    shoe: 0xe4ddca,
    beard: true,
    lean: 0.34,
    rest: 'hang',
    cheer: 'fist',
    hand: 1,
    rate: 3.3,
  },
  {
    face: 1,
    style: 1,
    height: 0.945,
    skin: 0xedb38a,
    hair: 0xa16e43,
    shirt: 0xe7e2d4,
    accent: 0x7d9fac,
    trouser: 0x3e4659,
    shoe: 0xb77250,
    long: true,
    lean: -0.28,
    rest: 'ready',
    cheer: 'raise',
    hand: 1,
    rate: 3.7,
  },
  {
    face: 2,
    style: 2,
    height: 1.045,
    skin: 0xe5ac85,
    hair: 0x8c8175,
    shirt: 0x424e66,
    accent: 0x222936,
    trouser: 0x403f4d,
    shoe: 0xa0785e,
    long: true,
    glasses: true,
    lean: -0.38,
    rest: 'ready',
    cheer: 'high',
    hand: -1,
    rate: 2.7,
  },
  {
    face: 3,
    style: 3,
    height: 0.955,
    skin: 0xcb926a,
    hair: 0x493733,
    shirt: 0x945869,
    accent: 0x945869,
    trouser: 0x343a44,
    shoe: 0xd1d5cc,
    lean: 0.3,
    rest: 'hips',
    cheer: 'wave',
    hand: -1,
    rate: 3.5,
  },
  {
    face: 4,
    style: 0,
    height: 1.035,
    skin: 0x7b4a36,
    hair: 0x2a2221,
    shirt: 0xc7994e,
    accent: 0x40535a,
    trouser: 0x40535a,
    shoe: 0xe9e1d6,
    lean: -0.22,
    rest: 'hang',
    cheer: 'raise',
    hand: 1,
    rate: 3.1,
  },
  {
    face: 5,
    style: 1,
    height: 0.965,
    skin: 0xf0c39e,
    hair: 0xc2a273,
    shirt: 0x839475,
    accent: 0x56624c,
    trouser: 0x4f6378,
    shoe: 0xe9e0cc,
    glasses: true,
    lean: 0.4,
    rest: 'hang',
    cheer: 'high',
    hand: 1,
    rate: 3.9,
  },
  {
    face: 6,
    style: 0,
    height: 0.99,
    skin: 0xc78a67,
    hair: 0x352c2a,
    shirt: 0xead6cb,
    accent: 0x5d6f7d,
    trouser: 0x524e4b,
    shoe: 0x392e32,
    visor: true,
    lean: -0.36,
    rest: 'hips',
    cheer: 'wave',
    hand: 1,
    rate: 2.9,
  },
  {
    face: 7,
    style: 1,
    height: 0.98,
    skin: 0x995c42,
    hair: 0x2a2221,
    shirt: 0xa24a47,
    accent: 0xe1cfb4,
    trouser: 0x353c3b,
    shoe: 0xd1c4ac,
    long: true,
    lean: 0.2,
    rest: 'ready',
    cheer: 'raise',
    hand: -1,
    rate: 3.4,
  },
]

/** The shared wardrobe with fixed colours. Independent of the place, so nobody changes clothes. */
export function outfit(index: number): Outfit {
  const person = crew[index]
  const { style, height, long, accent } = person
  const look = dress({ x: 0, y: 0, z: 0, heading: 0, action: 'stand' }, index)
  const { palette } = look
  const skin = new Color(person.skin),
    hair = new Color(person.hair),
    shirt = new Color(person.shirt),
    trouser = new Color(person.trouser),
    shoe = new Color(person.shoe)
  const paint = (slot: number, color: Color | number) => new Color(color).toArray(palette, 4 * slot)
  paint(f.skin, skin)
  paint(f.hair, hair)
  paint(f.brow, hair.clone().multiplyScalar(0.38))
  paint(f.lip, skin.clone().multiply(new Color(0xc69390)))
  paint(f.jaw, person.beard ? skin.clone().lerp(hair.clone().multiplyScalar(0.48), 0.34) : skin)
  paint(f.shirt, shirt)
  paint(f.accent, accent)
  paint(f.trim, shirt.clone().multiplyScalar(0.52))
  paint(f.sleeve, style === 3 ? skin : shirt)
  paint(f.lowerSleeve, style === 2 ? shirt : skin)
  paint(f.trouser, trouser)
  paint(f.calf, long ? trouser : skin)
  paint(f.sock, long ? trouser : 0xe5e2d9)
  paint(f.shoe, shoe)
  paint(f.panel, shoe.lerp(new Color(0xede6d9), 0.32))
  return {
    ...look,
    style,
    height,
    width: height * (style % 2 ? 0.95 : 1.01),
    lean: person.lean,
    phase: (0.137 + index * 0.618) % 1,
    // A friendly face: `manner` lifts the corners of the mouth.
    manner: 0.86 + 0.04 * (index % 4),
    glasses: !!person.glasses,
    visor: !!person.visor,
    cup: false,
    phone: false,
    pack: false,
  }
}
