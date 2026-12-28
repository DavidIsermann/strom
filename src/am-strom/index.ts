import { DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three'
import type { Pedestrian } from '../promenade-people'
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import { Block, type Ground } from './mesh'
import { quays } from './quays'
import { stoneMap } from './masonry'
import { atlas } from './print'
import { terrace } from './cafe'
import { gallery, harbour } from './harbour'
import { park, avenue, approach } from './park'
import { parliament } from './parliament'

const sites = [
  ['Hafenbogen', harbour],
  ['Zollhof · Terrasse', terrace],
  ['Am Handelshafen', gallery],
  ['Bürgerpark', park],
  ['Baumreihe', avenue],
  ['Platz des Landtags', parliament],
  ['Rheinknie · Vorplatz', approach],
] as const

export function createAmStrom(course: Circuit, ground: Ground): Stage & { people: Pedestrian[] } {
  const people: Pedestrian[] = []
  const root = new Group()
  root.name = 'Am Strom'
  if (course.id === 'long')
    return {
      root,
      people,
      update() {},
      dispose() {
        root.removeFromParent()
      },
    }
  const map = atlas()
  const material = new MeshStandardMaterial({
    vertexColors: true,
    side: DoubleSide,
    roughness: 0.79,
    map,
    alphaTest: 0.47,
  })
  function attach(name: string, block: Block, paint: MeshStandardMaterial) {
    people.push(...block.people)
    const { geometry, counts } = block.build()
    const mesh = new Mesh(geometry, paint)
    mesh.name = name
    mesh.receiveShadow = true
    root.add(mesh)
    const { min, max } = geometry.boundingBox!
    return { mesh, min, max, counts }
  }
  const blocks = sites.map(([name, place]) => {
    const block = new Block(course, ground)
    place(block)
    return attach(name, block, material)
  })
  const walls = quays(course, ground)
  const stone = walls.length
    ? new MeshStandardMaterial({
        vertexColors: true,
        side: DoubleSide,
        roughness: 0.92,
        map: stoneMap(),
      })
    : null
  if (stone) for (const [name, block] of walls) blocks.push(attach(name, block, stone))
  function update(x: number, z: number) {
    for (const { mesh, min, max, counts } of blocks) {
      const dx = Math.max(0, min.x - x, x - max.x)
      const dz = Math.max(0, min.z - z, z - max.z)
      const d = dx * dx + dz * dz
      const wall = mesh.material === stone
      mesh.visible = d < (wall ? 138 : 175) ** 2
      mesh.castShadow = !wall && d < 41 ** 2
      mesh.geometry.setDrawRange(0, counts[d < 52 ** 2 ? 2 : d < 108 ** 2 ? 1 : 0])
    }
  }
  update(0, 0)
  return {
    root,
    people,
    update,
    dispose() {
      root.removeFromParent()
      root.clear()
      if (!blocks.length) return
      for (const { mesh } of blocks) mesh.geometry.dispose()
      blocks.length = 0
      stone?.map?.dispose()
      stone?.dispose()
      material.dispose()
      map?.dispose()
    },
  }
}
