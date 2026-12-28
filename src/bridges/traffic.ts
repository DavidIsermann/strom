import type { Group, MeshStandardMaterial } from 'three'
import type { Alignment } from './alignment'
import { createTrams } from './tramService'
import { fleet, lane } from '../brueckenverkehr/flow'

function lanesFor(line: Alignment) {
  const { median, lanes, roadway } = line.profile
  const width = ((line.kind === 'central' ? 12.2 : roadway) - median) / lanes
  // Use the same chords and cycleway seams as deck(). Following the shorter
  // survey chords instead would make tyres float or dip at changes of grade.
  const steps = Math.ceil(line.length / 19)
  const stations = Array.from({ length: steps + 1 }, (_, i) => (i * line.length) / steps)
  if (line.ride.length >= 2) stations.push(line.ride[0].s, line.ride.at(-1)!.s)
  const panels = stations.sort((a, b) => a - b).map((s) => line.at(s))
  return [-1, 1].flatMap((sign) =>
    Array.from({ length: lanes }, (_, i) => {
      const d = sign * (median + width * (i + 0.5))
      return lane(
        panels.map((f) => f.at(d, -0.18)),
        sign * (15.8 - 1.6 * i),
        i === lanes - 1 ? 176 : i === 0 ? 287 : 227,
        Math.round(line.length) + sign * 657 + i * 1793,
        0.42,
      )
    }),
  )
}

export function createTraffic(lines: Alignment[], parent: Group, material: MeshStandardMaterial) {
  const cars = fleet(parent, material, ['Kompaktwagen', 'Kombi'], lines.flatMap(lanesFor), 278)
  const trams = createTrams(lines, parent, material)
  return {
    update(x: number, z: number, time: number) {
      cars.update(x, z, time)
      trams.update(x, z, time)
    },
    dispose() {
      cars.dispose()
      trams.dispose()
    },
  }
}
