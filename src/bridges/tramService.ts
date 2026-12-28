import {
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Vector3,
  type Group,
  type MeshStandardMaterial,
} from 'three'
import type { Alignment } from './alignment'
import { createTramCar } from './tram'
import { car, carAt, lines as services, track, tramAt } from './tramMotion'

// Top of the rails laid by deck().
const railhead = 0.07
const visible = 950
const saloon = 340
const readable = 170

/** One instanced draw for the only train that is on the bridge at any time. */
export function createTrams(lines: Alignment[], parent: Group, material: MeshStandardMaterial) {
  const { geometry, ranges, show } = createTramCar(services.flatMap(({ east, west }) => [east, west]))
  const mesh = new InstancedMesh(geometry, material, 2)
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.name = 'Stadtbahn'
  mesh.castShadow = mesh.receiveShadow = true
  mesh.count = 0
  mesh.visible = false
  let drawn = ranges.shell
  geometry.setDrawRange(0, drawn)
  mesh.onBeforeShadow = () => geometry.setDrawRange(...ranges.caster)
  mesh.onAfterShadow = () => geometry.setDrawRange(0, drawn)
  parent.add(mesh)

  const matrix = new Matrix4()
  const forward = new Vector3(),
    up = new Vector3(),
    right = new Vector3()
  const routes = lines
    .filter((l) => l.kind === 'central')
    .map((line) => ({ line, center: line.at(line.length / 2).center }))

  return {
    update(x: number, z: number, time: number) {
      mesh.count = 0
      let nearest = Infinity
      for (const { line, center } of routes) {
        if ((center.x - x) ** 2 + (center.z - z) ** 2 >= visible ** 2) continue
        const trip = tramAt(line.length, time)
        for (let i = 0; i < trip.cars; i++) {
          const carriage = carAt(line.length, trip, i)
          if (!carriage) continue
          const { direction } = trip
          const { station, scale } = carriage
          const at = (d: number) => line.at(station + direction * d).at(direction * track, railhead)
          // Both end bogies stay on the rails over the crest.
          const reach = car.pivot * scale
          const a = at(-reach),
            b = at(reach)
          forward.subVectors(b, a).normalize()
          right.set(-forward.z, 0, forward.x).normalize()
          up.crossVectors(right, forward)
          a.lerp(b, 0.5)
          matrix.makeBasis(forward.multiplyScalar(scale), up, right).setPosition(a)
          mesh.setMatrixAt(mesh.count++, matrix)
          nearest = Math.min(nearest, Math.hypot(a.x - x, a.z - z))
        }
        if (mesh.count) {
          show(trip.service)
          break
        }
      }
      mesh.visible = mesh.count > 0
      if (!mesh.visible) return
      drawn = nearest < readable ? ranges.signs : nearest < saloon ? ranges.detail : ranges.shell
      geometry.setDrawRange(0, drawn)
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    },
    dispose() {
      geometry.dispose()
      mesh.dispose()
    },
  }
}
