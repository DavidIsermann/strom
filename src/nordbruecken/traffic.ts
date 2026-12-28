import type { Group, MeshStandardMaterial } from 'three'
import { fleet, lane } from '../brueckenverkehr/flow'
import { offset } from '../world/path'
import { asphaltHeight } from './deck'
import type { Crossing } from './model'

export function traffic(bridge: Crossing, group: Group, material: MeshStandardMaterial) {
  const { axis, road } = bridge
  const motorway = bridge.kind === 'airport'
  // Match deck()'s nine-metre panels and the paint lines on both carriageways.
  const sections = axis.sections(9)
  const lanes = [-1, 1].flatMap((sign) =>
    Array.from({ length: motorway ? 3 : 1 }, (_, i) => {
      const d = sign * (motorway ? 1.63 + ((i + 0.5) * (road - 4.08)) / 3 : (road - 0.24) / 2)
      const speed = motorway ? 31.7 - 4.05 * i : 13.6
      return lane(
        sections.map((f) => offset(f, d, asphaltHeight)),
        sign * speed,
        motorway ? [255, 187, 137][i] : 153,
        (motorway ? 4481 : 2887) + sign * 647 + i * 2441,
        !motorway || i === 2 ? 0.27 : 0,
      )
    }),
  )
  // The northern stage owns and releases all meshes and geometries in the group.
  return fleet(group, material, ['Pkw', 'Transporter'], lanes, 330).update
}
