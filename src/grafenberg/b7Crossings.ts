import type { Path, Section } from '../world/path'
import type { pathProjector, PathSurface } from './paths'

// Across the B7, in metres along the original OSM ways. A crossing
// node is on the road axis. It is not the end of the light surface.
// Match the first segment in sites.streets, including its direction.
const sites = [
  // OSM 312987418. Unmarked access to the opposite path only.
  { line: [6507.8, -2650.7, 6484.4, -2675.2], lanes: [[0, 3.2]], paint: [], half: 0 },
  // OSM 1364726587 and 1130877016, on either side of Blanckertzstraße.
  { line: [6614.6, -2767.6, 6625, -2757], lanes: [[4.6, Infinity]], paint: [[4.8, 8]], half: 1.65 },
  { line: [6649.1, -2779.8, 6638.1, -2790.4], lanes: [[0, 11.25]], paint: [[6.4, 11]], half: 1.65 },
  // OSM 1130876923. Paved cut through the median at Schellbergweg.
  {
    line: [6950.2, -2965.3, 6954.4, -2948.7],
    lanes: [
      [3.5, 7.15],
      [10.5, Infinity],
    ],
    paint: [
      [3.7, 6.9],
      [10.7, 12],
    ],
    half: 1.55,
  },
]

// Stations at the edge of the four-metre path, adjusted for the bend
// and skew where the cambered apron joins the terrain-projected lanes.
export const b7Openings = [
  { from: 12358.95, to: 12361.8 },
  { from: 12393.05, to: 12396.15 },
  { from: 12748, to: 12751.15 },
]

export function b7Crossing(axis: Path, project: ReturnType<typeof pathProjector>) {
  const [p, q] = axis.points
  const site = sites.find(({ line: [x, z, u, v] }) => p.x === x && p.z === z && q.x === u && q.z === v)
  if (!site) return
  return (a: Section, b: Section, paths: PathSurface, roads: PathSurface, dividers: PathSurface) => {
    function strip(surface: PathSurface, from: number, to: number, left = -1, right = 1) {
      const start = Math.max(a.distance, from),
        end = Math.min(b.distance, to)
      if (start < end)
        project(
          surface,
          start === a.distance ? a : axis.at(start),
          end === b.distance ? b : axis.at(end),
          left,
          right,
        )
    }
    let previous = 0
    for (const [from, to] of site.lanes) {
      strip(paths, previous, from)
      strip(roads, from, to)
      previous = to
    }
    strip(paths, previous, axis.length)
    // The sloping apron supplies the remaining dashes on the rider's side.
    for (const [from, to] of site.paint)
      for (let d = from; d + 0.2 < to; d += 1.2)
        for (const r of [-site.half, site.half - 0.15])
          strip(dividers, d, Math.min(d + 0.6, to), r, r + 0.15)
  }
}
