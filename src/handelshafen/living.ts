import { coat, type Shape } from './shape'
import { interpolate, living, type Ground, type Vec } from './survey'

const wood = 0x91806f
const corten = 0x5e3d2c
const concrete = 0xa09c93
const frame = 0x4e5a60

/** Seen across 250 to 700 m of water. Only what reaches the rider's eye is built. */
export function livingBridge(shape: Shape, ground: Ground) {
  const { axis, centre, half, girder, deck, house, pier } = living
  const at = (s: number, t: number, y: number) => axis.at(s, centre + t, y)
  const depth = (s: number) => 1.3 - 0.41 * Math.abs((2 * s) / axis.length - 1)
  // Four seating steps on either side lie 60 cm below the walk.
  const section = ([s, y]: readonly [number, number]): Vec[] => [
    at(s, -3.3, y),
    at(s, 3.3, y),
    at(s, half, y - 0.6),
    at(s, half, y - 0.78),
    at(s, girder, y - 0.72),
    at(s, girder, y - depth(s)),
    at(s, -girder, y - depth(s)),
    at(s, -girder, y - 0.72),
    at(s, -half, y - 0.78),
    at(s, -half, y - 0.6),
  ]
  const { planks, steel } = coat
  deck.slice(1).forEach((b, i) => {
    const a = deck[i]
    shape.sweep(
      section(a),
      section(b),
      [planks, planks, coat.lamp, planks, steel, steel, steel, planks, coat.lamp, planks],
      [wood, wood, wood, wood, corten, corten, corten, wood, wood, wood],
      { start: a[0] },
    )
  })
  // Seats of acrylic glass along both edges of the walk. They glow after dark.
  for (let s = 6; s < axis.length - 3; s += 4)
    for (const k of [-1, 1]) {
      const [x, y, z] = at(s, k * 3.45, interpolate(deck, s) - 0.05)
      shape.block([x, y, z], 0.5, 0.45, 0.45, [axis.dx, axis.dz], coat.lamp, 0xe6ebea)
    }
  const across = [-axis.dz, axis.dx] as const
  const [x, , z] = at(pier, 0, 0)
  const low = Math.min(ground(x, z), -0.5) - 0.6
  shape.block(
    [x, low, z],
    interpolate(deck, pier) - 1.2 - low,
    4.2,
    1.1,
    across,
    coat.concrete,
    concrete,
  )

  // Bridge house: flood-proof base, glazed cube with louvres and its link to the walk.
  const [s0, s1] = house.s
  const [t0, t1] = house.t
  const c = axis.at((s0 + s1) / 2, (t0 + t1) / 2, 0)
  const base = Math.min(ground(c[0], c[2]), -0.5) - 0.6
  const cube = (
    y: number,
    h: number,
    grow: number,
    kind: typeof coat.glass | typeof coat.concrete | typeof coat.steel,
    color: number,
  ) => shape.block([c[0], y, c[2]], h, t1 - t0 + grow, s1 - s0 + grow, across, kind, color)
  cube(base, house.base - base, 0.3, coat.concrete, concrete)
  cube(house.base, house.top - 0.35 - house.base, 0, coat.glass, 0x7d95a0)
  cube(house.top - 0.35, 0.35, 0.25, coat.steel, frame)
  const y = interpolate(deck, 48) - 0.75
  shape.beam(axis.at(48, t1, y), axis.at(48, centre - half + 0.3, y), 2.6, 0.3, coat.planks, wood)
}
