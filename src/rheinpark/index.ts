import { DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three'
import type { Pedestrian } from '../promenade-people'
import type { Circuit } from '../world/course'
import { disposeGroup } from '../world/geometry'
import type { Stage } from '../world/renderer'
import { hound } from './hound'
import { picnic } from './picnic'
import { patch, trails, type Ground, type Patch, type Picnic } from './sites'

export function createParkLife(course: Circuit, ground: Ground): Stage & { people: Pedestrian[] } {
  const root = new Group()
  root.name = 'Rheinpark · Wiesen'
  const people: Pedestrian[] = []
  if (course.id === 'long')
    return {
      root,
      people,
      update() {},
      dispose() {
        root.removeFromParent()
      },
    }
  people.push(...trails(course, ground))
  const canvas = new MeshStandardMaterial({ vertexColors: true, roughness: 0.93, side: DoubleSide })
  const props: { mesh: Mesh; distant: number }[] = []
  function place(mesh: Mesh, site: Patch) {
    mesh.position.set(site.x, site.y, site.z)
    mesh.rotation.y = site.heading
    mesh.receiveShadow = true
    mesh.visible = false
    root.add(mesh)
  }
  function stop(s: number, right: number, angle: number, kind: Picnic) {
    const site = patch(course, ground, s, right, angle)
    const { geometry, distant } = picnic(site, kind, people)
    const mesh = new Mesh(geometry, canvas)
    mesh.name = 'Rheinpark · ' + kind
    place(mesh, site)
    props.push({ mesh, distant })
  }
  const north = course.id === 'north'
  stop(4051.15, 15.6, 2.77, 'basket')
  if (north) stop(6569, -15.6, -2.36, 'match')
  stop(north ? 11300 : 7128, -6.8, -2.32, 'tea')
  const site = patch(course, ground, north ? 11513 : 7495, -6.4, -1.1)
  const dog = hound(site, people, canvas)
  place(dog.mesh, site)
  let disposed = false
  return {
    root,
    people,
    update(x, z, timeSeconds) {
      if (disposed) return
      for (const { mesh, distant } of props) {
        const d = (x - mesh.position.x) ** 2 + (z - mesh.position.z) ** 2
        mesh.visible = d < 160 ** 2
        if (!mesh.visible) continue
        mesh.castShadow = d < 34 ** 2
        mesh.geometry.setDrawRange(0, d < 48 ** 2 ? Infinity : distant)
      }
      const d = (x - site.x) ** 2 + (z - site.z) ** 2
      dog.mesh.visible = d < 88 ** 2
      dog.mesh.castShadow = d < 34 ** 2
      if (dog.mesh.visible) dog.pose(timeSeconds)
    },
    dispose() {
      if (disposed) return
      disposed = true
      dog.mesh.skeleton.dispose()
      disposeGroup(root)
    },
  }
}
