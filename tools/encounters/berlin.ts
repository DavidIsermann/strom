import { InstancedMesh, Matrix4, Vector3 } from 'three'
import { createAVUS } from '../../src/avus'
import type { Ground } from '../../src/cycling-life/traffic'
import { createEichkamp } from '../../src/eichkamp'
import { underpasses } from '../../src/havel-course'
import { createHavelBridges } from '../../src/havelbruecken'
import { planHavelPeople } from '../../src/havelmenschen'
import type { Circuit } from '../../src/world/course'
import type { XYZ } from '../../src/world/path'
import type { Stage } from '../../src/world/renderer'
import type { Sweep } from './sweep'

export function berlinVisitors(course: Circuit, ground: Ground, sweep: Sweep) {
  const { people, dogs } = planHavelPeople(course, ground)
  const counts = { walk: 0, run: 0, sit: 0, stand: 0, dogs: dogs.length }
  for (const [index, person] of people.entries()) {
    counts[person.action]++
    let previous: XYZ = person
    for (const next of person.path?.length ? person.path : [person]) {
      sweep.walk('Berlin · ' + person.action + ' ' + index, previous, next, 1.05, 2.2)
      previous = next
    }
  }
  for (const site of dogs) {
    sweep.walk('Hund', site.guest(0, -0.7, 0), site, 1.05, 1.25)
    sweep.walk('Leine', site, site.guest(0.67, 1.38, 0), 0.45, 1.4)
  }
  return counts
}

// Read the actual world matrices after culling and suspension tilt. Sample
// overlapping neighbourhoods with the full train timetable at Messe Süd.
// Extend local bounds by at least half the distance travelled between samples.
// The player sweep already includes every segment of road and the lap seam.
export function berlinVehicles(course: Circuit, ground: Ground, sweep: Sweep) {
  function probe(
    stage: Stage,
    pattern: RegExp,
    from: number,
    to: number,
    seconds: number,
    step: number,
    maxSpeed: number,
    train = false,
  ) {
    try {
      const meshes: InstancedMesh[] = []
      stage.root.traverse((node) => {
        if (node instanceof InstancedMesh && pattern.test(node.name)) meshes.push(node)
      })
      if (!meshes.length) throw new Error('Empty transport stage ' + stage.root.name)
      const ranges = meshes.map((mesh) => {
        mesh.geometry.computeBoundingBox()
        const bounds = mesh.geometry.boundingBox!.clone()
        const extension = mesh.name.includes('Parkbucht') ? 0 : step * maxSpeed * 0.5
        bounds.expandByVector(new Vector3(train ? extension : 0.06, 0.06, train ? 0.06 : extension))
        return bounds
      })
      const matrix = new Matrix4()
      for (let d = from; d <= to; d += 140) {
        const { x, z } = course.position(d)
        for (let tick = 0; tick <= Math.ceil(seconds / step); tick++) {
          stage.update(x, z, tick * step)
          if (!stage.root.visible) continue
          for (const [i, mesh] of meshes.entries()) {
            if (!mesh.visible || !mesh.parent?.visible) continue
            if (tick && mesh.name.includes('Parkbucht')) continue
            mesh.updateWorldMatrix(true, false)
            for (let k = 0; k < mesh.count; k++) {
              mesh.getMatrixAt(k, matrix)
              sweep.place(mesh.name, matrix.premultiply(mesh.matrixWorld), ranges[i])
            }
          }
        }
      }
    } finally {
      stage.dispose()
    }
  }
  probe(createAVUS(course, ground), /^AVUS · (Pkw|Transporter)$/, 280, 6800, 20, 0.125, 29)
  probe(
    createEichkamp(course, ground),
    /^Eichkamp · (Verkehr|Parkbucht)$/,
    16000,
    course.length + 380,
    40,
    0.125,
    22,
  )
  const station = course.geography.spans.find((span) => span.name === 'Messedamm')!
  probe(
    createHavelBridges(course, underpasses, ground),
    /^S-Bahn · /,
    station.from - 110,
    station.to + 110,
    112,
    0.125,
    14,
    true,
  )
}
