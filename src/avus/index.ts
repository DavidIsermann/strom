import { DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three'
import type { Circuit } from '../world/course'
import { disposeGroup } from '../world/geometry'
import type { Stage } from '../world/renderer'
import { alignment, station, type Ground } from './alignment'
import { road } from './road'
import { scrub } from './scrub'
import { fence } from './fence'
import { traffic } from './traffic'
import { grosserStern } from './stern'

export { treeExclusions } from './alignment'

export function createAVUS(course: Circuit, ground: Ground): Stage {
  const root = new Group()
  root.name = 'Grunewald · AVUS'
  const material = new MeshStandardMaterial({ side: DoubleSide, vertexColors: true, roughness: 0.87 })
  const rows = alignment(ground)
  const boundary = fence(course, ground)
  root.add(boundary.mesh)
  const tiles: { mesh: Mesh; x: number; z: number; max: number }[] = []
  for (let i = 0; i < rows.length - 1; i += 36) {
    const geometry = road(rows, i, Math.min(i + 36, rows.length - 1), ground, boundary.posts, course)
    const mesh = new Mesh(geometry, material)
    mesh.name = 'AVUS · ' + rows[i].u
    mesh.matrixAutoUpdate = false
    mesh.receiveShadow = true
    root.add(mesh)
    const { center, radius } = geometry.boundingSphere!
    tiles.push({ mesh, x: center.x, z: center.z, max: (radius + 285) ** 2 })
  }
  const cars = traffic(root, rows)
  const square = grosserStern(course, ground, cars.material)
  root.add(...square.meshes)
  const planting = scrub(ground)
  root.add(planting.mesh)
  let disposed = false
  function update(x: number, z: number, time: number) {
    if (disposed) return
    root.visible = false
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i]
      t.mesh.visible = (x - t.x) ** 2 + (z - t.z) ** 2 < t.max
      root.visible ||= t.mesh.visible
    }
    square.select(x, z)
    if (root.visible) {
      const u = station(x, z)
      cars.update(u, time)
      planting.select(u)
      boundary.select(u)
    }
  }
  update(course.points[0].x, course.points[0].z, 0)
  return {
    root,
    update,
    setDusk: cars.setDusk,
    dispose() {
      if (disposed) return
      disposed = true
      disposeGroup(root)
    },
  }
}
