import type { Circuit } from '../world/course'

export type Ground = (x: number, z: number) => number
export type Name = 'Havelchaussee' | 'Lindwerder'
export type Target = 'Pfaueninsel' | 'Messe Nord'
type Spot = { place: Name; x: number; z: number }

/** Bearing of the rider in the horizontal plane, from east towards south. */
export type Mast = Spot & { target: Target; ride: number }
export type Shelter = Spot & { ride: number; side: -1 | 1; length: number; depth: number }
/** Station and lateral range of the mapped asphalt footpath beside the stop. */
export type Walk = { place: Name; from: number; to: number; centre: number; width: number }

// Local metres of the Havel circuit. Positions, roof outlines and heights are
// fitted to the 2021 airborne laser scan, see README.md. Only the right-hand
// mast at Havelchaussee stands 25 cm further out, since our road is wider.
export const masts: Mast[] = [
  { place: 'Havelchaussee', target: 'Pfaueninsel', x: -4053.77, z: 3467.29, ride: -1.3403 },
  { place: 'Havelchaussee', target: 'Messe Nord', x: -4053.46, z: 3500.58, ride: -1.2683 },
  { place: 'Lindwerder', target: 'Pfaueninsel', x: -3631.77, z: 2521.45, ride: -1.5569 },
  { place: 'Lindwerder', target: 'Messe Nord', x: -3623.28, z: 2569.16, ride: -1.5603 },
]
export const shelters: Shelter[] = [
  {
    place: 'Havelchaussee',
    x: -4056.66,
    z: 3457.62,
    ride: -1.3573,
    side: -1,
    length: 4.84,
    depth: 1.77,
  },
  { place: 'Havelchaussee', x: -4051.9, z: 3502.15, ride: -1.2973, side: 1, length: 4.09, depth: 1.75 },
  { place: 'Lindwerder', x: -3636.61, z: 2528.88, ride: -1.5491, side: -1, length: 4.92, depth: 1.76 },
]
export const walks: Walk[] = [
  { place: 'Havelchaussee', from: 8793, to: 8823, centre: -8.8, width: 2.1 },
  { place: 'Lindwerder', from: 9877, to: 9910, centre: -8.8, width: 2.1 },
]

/** Ground heights below a rectangle, X along the road and Z towards the road. */
export function footprint({ x, z, ride, side, length, depth }: Shelter, ground: Ground) {
  const c = Math.cos(ride) * -side,
    s = Math.sin(ride) * -side
  let low = Infinity,
    high = -Infinity
  for (let i = 0; i <= 8; i++)
    for (let j = 0; j <= 4; j++) {
      const u = length * (i / 8 - 0.5),
        v = depth * (j / 4 - 0.5)
      const y = ground(x + u * c - v * s, z + u * s + v * c)
      low = Math.min(low, y)
      high = Math.max(high, y)
    }
  return { low, high }
}

type Disc = { x: number; z: number; radius: number }

/** A row of circles along a shelter, moved towards the road by `shift`. */
function row({ x, z, ride, side, length }: Shelter, radius: number, shift: number): Disc[] {
  const c = Math.cos(ride),
    s = Math.sin(ride)
  return [-1, -0.5, 0, 0.5, 1].map((u) => {
    const d = u * (length / 2 - 0.45)
    return { x: x + d * c + side * shift * s, z: z + d * s - side * shift * c, radius }
  })
}
const posts = masts.map(({ x, z }) => ({ x, z, radius: 0.42 }))

/** For the forest plan, which adds 2.7 m for trunks and more for shrubs.
 * Trunks stay two metres behind the glass. The surveyed oak 2 m behind the
 * shelter at Lindwerder keeps its place. */
export const stopExclusions: Disc[] = [...posts, ...shelters.flatMap((site) => row(site, 0.5, 0.34))]

/** For ferns and grass: the entire slabs, the signs and the open footpath. */
export function groundExclusions(course: Circuit): Disc[] {
  return [
    ...posts,
    ...shelters.flatMap((site) => row(site, site.depth / 2 + 0.06, 0)),
    ...walks.flatMap(({ from, to, centre, width }) => {
      const n = Math.ceil((to - from) / 1.4)
      return Array.from({ length: n + 1 }, (_, i) => {
        const p = course.at(from + ((to - from) * i) / n)
        return { x: p.x - p.dz * centre, z: p.z + p.dx * centre, radius: width / 2 }
      })
    }),
  ]
}
