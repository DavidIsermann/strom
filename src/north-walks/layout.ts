import type { Pedestrian } from '../promenade-people'
import { Path, mix, offset, type XYZ } from '../world/path'

export type Ground = (x: number, z: number) => number
export type Geography = { route: readonly XYZ[] }
export type Bench = XYZ & { heading: number; plinth: boolean }

export const pavingHeight = 0.02
const radians = Math.PI / 180

// Up from the river wall through the opening opposite the landing. The
// stone surface and the walk use the same breakpoints on the incline.
export const marketRamp = [
  [5.25, 0],
  [6.25, 0.056],
  [7.25, 0.158],
  [9.75, 0.482],
  [11.25, 0.631],
  [12.25, 0.675],
  [16.4, 0.691],
  [17.25, 0.69],
] as const

export function marketPoint(road: Path, s: number, i: number) {
  const [depth, rise] = marketRamp[i]
  return offset(road.at(s), -depth, pavingHeight + rise)
}

/** Local +X runs along the seat, -Z is the view from the bench. */
export function onBench(b: Bench, x: number, z = 0): XYZ {
  const c = Math.cos(b.heading),
    s = Math.sin(b.heading)
  return { x: b.x + c * x + s * z, y: b.y, z: b.z - s * x + c * z }
}

/** Signed offsets from the ridden line, never from the middle of the shared road.
 * Stationing follows the smoothed 3D loop, including the outbound Golzheim leg. */
export function layout({ route }: Geography, ground: Ground) {
  const road = new Path(route)
  const people: Pedestrian[] = []
  const benches: Bench[] = []

  function foot(s: number, right: number, paved: boolean) {
    const p = offset(road.at(s), right, pavingHeight)
    if (!paved) p.y = ground(p.x, p.z)
    return p
  }

  // Bearings clockwise from the direction of travel. Three.js looks down -Z.
  function bearing(s: number, degrees: number) {
    const p = road.at(s)
    return Math.atan2(-p.dx, -p.dz) - degrees * radians
  }

  function wait(s: number, right: number, degrees: number, paved = false) {
    people.push({ ...foot(s, right, paved), heading: bearing(s, degrees), action: 'stand' })
  }

  function bench(s: number, right: number, degrees: number, pair: boolean, paved = false) {
    const b = { ...foot(s, right, paved), heading: bearing(s, degrees), plinth: !paved }
    if (b.plinth) {
      // Level the small stone pad, including the space in front of both shoes.
      for (const x of [-1.22, 1.22]) {
        for (const z of [-0.95, 0.49]) {
          const p = onBench(b, x, z)
          b.y = Math.max(b.y, ground(p.x, p.z))
        }
      }
      b.y += 0.025
    }
    benches.push(b)
    for (const x of pair ? [-0.44, 0.44] : [0.27]) {
      people.push({ ...onBench(b, x), heading: b.heading + (pair ? x * 0.32 : 0), action: 'sit' })
    }
  }

  function pass(
    from: number,
    to: number,
    right: number,
    { run = false, pair = false, paved = false } = {},
  ) {
    const action = run ? 'run' : 'walk'
    const n = Math.ceil(Math.abs(to - from) / 2.5)
    const points = Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n
      const drift = 0.085 * Math.sin(t * Math.PI * 2)
      return foot(mix(from, to, t), right + drift, paved)
    })
    function add([p, ...path]: XYZ[]) {
      people.push({ ...p, action, heading: Math.atan2(p.x - path[0].x, p.z - path[0].z), path })
    }
    add(points)
    if (!pair) return

    // A fixed translation, including a slight lead, lets createPeople match
    // the two speeds through turns. Re-sample the second line's own heights.
    const centre = road.at((from + to) / 2)
    const other = offset(centre, Math.sign(right) * 1.02, 0, from < to ? 0.23 : -0.23)
    add(
      points.map((p) => {
        const x = p.x + (other.x - centre.x)
        const z = p.z + (other.z - centre.z)
        return { x, z, y: paved ? p.y : ground(x, z) }
      }),
    )
  }

  // Golzheim and Nordpark. The same people are encountered from the other
  // direction on the homeward leg. Leave the opposite lane to the cyclists.
  pass(94.2, 24, 2.39, { pair: true, paved: true })
  wait(124, -6.18, -124)
  bench(151, 3.78, -96, true, true)
  pass(179, 312, 2.64, { run: true, paved: true })
  pass(396, 335, 3.28, { paved: true })
  wait(432, 2.79, 23, true)
  wait(433.34, 3.21, -148, true)
  pass(500.2, 557, 2.36, { pair: true, paved: true })
  bench(605, 3.87, -83, false, true)
  pass(784, 654, 2.78, { run: true, paved: true })
  wait(829, 3.05, -66, true)
  pass(1171, 1106, 2.74, { pair: true })
  pass(1355, 1510, 3.09, { run: true })

  // No overlap with the Arena gatherings or the bridge ramps. Long gaps on
  // the dikes, no foot traffic in the industrial port or on the field roads.
  pass(2644, 2476, 2.74, { run: true })
  pass(8940, 9004, 2.87, { pair: true })
  wait(22148, 3.52, 121)

  // Bockumer Ufer and Wittlaer. Keep clear of the 759 marker, the two rails
  // at Schwarzbach and the wooden fence on the house side of Haus Werth.
  pass(23928, 23857, 2.93, { pair: true })
  bench(24283, -4.48, 96, false)
  pass(24830, 25011, 3.05, { run: true })
  wait(25385, 3.69, 74)
  wait(25386.21, 3.52, 133)
  wait(25707, 2.34, 91)
  pass(25961, 25851, 2.87)
  bench(26277, -4.41, 86, true)
  wait(26601, 3.27, -56)
  pass(26631.3, 26704, 2.82, { pair: true })
  pass(27309, 27162, 3.15, { run: true })

  // Herbert-Eulenberg-Weg. Single file between the cycleway and the rail.
  pass(27861.7, 27783, 2.78, { pair: true })
  pass(27904, 27983, 2.64, { paved: true })
  wait(28011, 2.47, 105, true)
  pass(28069, 28026, 2.47, { paved: true })
  // Market entrance between the ends of the flood wall. The lantern stands
  // at 28100.14 m. Leave the centre of the passenger gangway unobstructed.
  wait(28086.3, 2.51, 83, true)
  wait(28088.1, -4.32, 35, true)
  wait(28089.48, -4.09, 166, true)
  const [start, ...path] = marketRamp
    .slice(0, -1)
    .map((_, i) => marketPoint(road, 28085.2, i))
    .reverse()
  path.push(foot(28085.2, -4.12, true))
  people.push({ ...start, heading: bearing(28085.2, 90), action: 'walk', path })
  pass(28123, 28181, 2.51, { paved: true })
  wait(28209.7, 2.41, 71, true)

  // Beyond the anchor and stairs, look inland at the Kaiserpfalz. Walkers
  // below the Burghof terrace stay on the river side, away from its steps.
  wait(28323, 3.27, -53)
  wait(28324.3, 3.46, -106)
  pass(28457.1, 28386, 2.96, { pair: true })

  // The actual car ferry is west of the hairpin. Two people watch from the
  // bend, two wait on the bank outside the traffic lanes at the Fährerweg.
  bench(28642, 3.58, 93, true)
  for (const [x, z] of [
    [-2884.8, -7451.6],
    [-2884.1, -7450.5],
  ]) {
    people.push({ x, z, y: ground(x, z), action: 'stand', heading: Math.atan2(x + 2916, z + 7470) })
  }
  pass(28843, 28903, 3.19)
  pass(29910, 29739, 2.93, { run: true })

  // The park loop has its own single carriageway before the timing line.
  pass(36236, 36310, 2.78, { pair: true })
  pass(36762, 36636, 3.18, { run: true })
  // Keep the Nierst runner last. Changing cast order also changes outfits.
  pass(11398, 11247, 3.08, { run: true })

  return { road, people, benches }
}
