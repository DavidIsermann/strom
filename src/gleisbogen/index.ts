import { Group, Mesh } from 'three'
import { offset } from '../world/path'
import { circuits, type Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import { finish, wire } from './finish'
import { Cells, type Ground } from './mesh'
import { railway, lines } from './railway'
import { crossing, structures } from './structures'
import { createTankstelle } from './tankstelle'
import { planting } from './tankstelle/planting'
import { clearings } from './tankstelle/survey'
import { verge } from './verge'

// Added to the radius of a cell of about 106 m, in metres.
export const baseRange = 275
const detailRange = 86

export const treeExclusions: { x: number; z: number; radius: number }[] = [
  ...Object.values(lines).flatMap((path) => path.sections(6).map(({ x, z }) => ({ x, z, radius: 4.7 }))),
  ...crossing.sections(5).map(({ x, z }) => ({ x, z, radius: 6.25 })),
  // The mapped footway borders the railings, including the two corners
  // of Harbigstraße. Prevent registered tree trunks in the paving.
  ...Array.from({ length: 209 }, (_, i) => {
    const { x, z } = offset(circuits.havel.at(19465 + 5 * i), 4.94)
    return { x, z, radius: 1.04 }
  }),
  ...clearings,
]

export function createGleisbogen(course: Circuit, ground: Ground): Stage {
  const root = new Group()
  root.name = 'Jafféstraße · Berliner Bahneinschnitt'
  if (course.id !== 'havel')
    return {
      root,
      update() {},
      dispose() {
        root.removeFromParent()
      },
    }
  const cells = new Cells()
  railway(cells, ground)
  structures(cells, ground)
  verge(cells, course, ground)
  planting(cells, course, ground)
  const corner = createTankstelle(course, ground)
  const material = finish()
  const weave = wire()
  const pieces = Array.from(cells.batches, ([cell, g]) => {
    const { geometry, coarse } = g.build()
    const { center, radius } = geometry.boundingSphere!
    const chain = cell === Cells.wire
    const mesh = new Mesh(geometry, chain ? weave : material)
    mesh.matrixAutoUpdate = false
    mesh.receiveShadow = true
    mesh.name = 'Jafféstraße · ' + (chain ? 'Maschendraht' : 'Gleise und Bahndamm ' + cell)
    root.add(mesh)
    return { mesh, center, coarse, far: (radius + baseRange) ** 2, near: (radius + detailRange) ** 2 }
  })
  root.add(corner.mesh)
  root.visible = false
  let disposed = false
  return {
    root,
    update(x, z) {
      let visible = corner.update(x, z)
      for (const { mesh, center, coarse, far, near } of pieces) {
        const d = (center.x - x) ** 2 + (center.z - z) ** 2
        mesh.visible = d < far
        if (!mesh.visible) continue
        visible = true
        mesh.geometry.setDrawRange(0, d < near ? mesh.geometry.index!.count : coarse)
      }
      root.visible = visible
    },
    setDusk: corner.setDusk,
    dispose() {
      if (disposed) return
      disposed = true
      for (const { mesh } of pieces) mesh.geometry.dispose()
      pieces.length = 0
      corner.dispose()
      material.map?.dispose()
      material.dispose()
      weave.dispose()
      root.removeFromParent()
      root.clear()
    },
  }
}
