import { Color } from 'three'
import { strideLength } from './gait'
import type { Pedestrian } from './motion'

export const fabric = {
  skin: 0,
  hair: 1,
  shirt: 2,
  trouser: 3,
  calf: 4,
  shoe: 5,
  sole: 6,
  trim: 7,
  frame: 8,
  lens: 9,
  lip: 10,
  coffee: 11,
  sock: 12,
  brow: 13,
  sleeve: 14,
  accent: 15,
  jaw: 16,
  eye: 17,
  iris: 18,
  brass: 19,
  pack: 20,
  rubber: 21,
  panel: 22,
  lowerSleeve: 23,
} as const

// Pigments are paired to keep neighbouring garments distinct at riding distance.
const outfits = [
  [0xc36a4a, 0x344559, 0xe7d5b3],
  [0xf0e6cf, 0x66765e, 0x78483a],
  [0x457876, 0xc3a17a, 0x33373f],
  [0x405579, 0xd4c09a, 0xe4ddca],
  [0xc7994e, 0x40535a, 0xb77250],
  [0xead6cb, 0x644b50, 0xc7b19e],
  [0x7d9fac, 0x383d49, 0xe9e0cc],
  [0xa24a47, 0x524e4b, 0x392e32],
  [0x839475, 0x403f4d, 0xa0785e],
  [0xe8c08f, 0x746561, 0xe9e1d6],
  [0x48736a, 0x353c3b, 0xb9684c],
  [0x945869, 0x3e4659, 0xd1c4ac],
  [0xe7e2d4, 0x4f6378, 0x373431],
  [0x343a44, 0xa49982, 0xd1d5cc],
]
const complexions = [0xc78a67, 0xedb38a, 0xe5ac85, 0x995c42, 0xcb926a, 0xf0c39e, 0x7b4a36, 0xd19c7a]
const hair = [0x382921, 0x493733, 0xa16e43, 0x2a2221, 0x684734, 0xc2a273, 0x8c8175, 0x352c2a]

export function dress(person: Pedestrian, index: number) {
  let seed = Math.imul(index + 1, 0x9e3779b1) ^ Math.round(person.x * 139 + person.z * 457)
  function random() {
    seed = Math.imul(seed ^ (seed >>> 16), 0x21f0aaad)
    seed = Math.imul(seed ^ (seed >>> 15), 0x735a2d97)
    return ((seed ^ (seed >>> 15)) >>> 0) / 4294967296
  }
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)]
  const running = person.action === 'run'
  const style = running ? pick([0, 1, 3]) : Math.floor(random() * 4)
  const slim = style % 2 === 1
  const height = (slim ? 0.908 : 0.966) + random() * 0.102
  const width = (slim ? 0.86 : 0.945) + random() * 0.162
  const skin = pick(complexions)
  const locks = skin === 0x7b4a36 || skin === 0x995c42 ? pick(hair.slice(0, 4)) : pick(hair)
  const [base, trouser, shoe] = pick(outfits)
  // Use alternating storm-shell dyes to break up adjacent light jackets.
  const shirt = style === 2 && index % 2 ? [0x424e66, 0x44615f, 0x864939][index % 3] : base
  const long = !running && (style === 2 || (random() < 0.25 && slim))
  const trim = new Color(shirt).multiplyScalar(0.52)
  const accent = new Color(shirt)
  if (running || style === 2 || index % 4 === 1) {
    accent.lerp(new Color(index % 3 ? 0xe6d6b7 : 0x243b51), running ? 0.69 : 0.48)
  }
  if (style === 2) accent.copy(trim)
  if (style === 1 && !running && index % 2 === 0) accent.multiplyScalar(0.64)
  const jaw = new Color(skin)
  if (!slim && index % 3 !== 2) jaw.lerp(new Color(locks).multiplyScalar(0.48), 0.34)
  const colors = [
    new Color(skin),
    new Color(locks),
    new Color(shirt),
    new Color(trouser),
    new Color(long ? trouser : skin),
    new Color(shoe),
    new Color(0xece7db),
    trim,
    new Color(0x30292b),
    new Color(0x253642),
    new Color(skin).multiply(new Color(0xc69390)),
    new Color(0x4e2f20),
    new Color(long ? trouser : index % 4 === 3 ? 0x394252 : 0xe5e2d9),
    new Color(locks).multiplyScalar(0.38),
    new Color(style === 3 ? skin : shirt),
    accent,
    jaw,
    new Color(0xb9a893),
    new Color(0x302529),
    new Color(0xc59b61),
    new Color([0x704734, 0x253544, 0x525b50, 0x74423b][index % 4]),
    new Color(0x3c3937),
    new Color(shoe).lerp(new Color(0xede6d9), 0.32),
    new Color(style === 2 ? shirt : skin),
  ]
  const palette = new Float32Array(colors.length * 4)
  colors.forEach((color, i) => color.toArray(palette, i * 4))
  const look = {
    palette,
    height,
    width,
    style,
    running,
    sitting: person.action === 'sit',
    glasses: random() < 0.32,
    cup: person.action === 'sit' && random() < 0.72,
    speed: height * (running ? 2.5 + random() * 0.83 : 1.17 + random() * 0.33),
    phase: random(),
    lean: random() - 0.5,
  }
  const stand = person.action === 'stand'
  const cup = look.cup || (stand && random() < 0.19)
  const props = {
    ...look,
    cup,
    phone: !cup && !running && random() < (stand ? 0.28 : 0.095),
    pack: !look.sitting && !running && random() < (stand ? 0.29 : 0.5),
    visor: style === 0 && (running || random() < 0.23),
    manner: random(),
  }
  return {
    ...props,
    stride: height * strideLength(running, look.speed / height, props.manner),
  }
}

export type Outfit = ReturnType<typeof dress>
