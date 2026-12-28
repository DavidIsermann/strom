import { DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three'
import { Block, type Ground } from '../am-strom/mesh'
import type { Pedestrian } from '../promenade-people'
import type { Circuit } from '../world/course'
import { disposeGroup } from '../world/geometry'
import type { Stage } from '../world/renderer'
import { park, ehrenhof, tonhalle } from './banks'
import { hotelShip } from './ship'
import { skatepark, strand } from './bridge'
import { schlossufer } from './shore'
import { steiger } from './steigers'
import { buedchen } from './buedchen'
import { passage } from './passage'
import { glowMask, lettering } from './print'
import { contactMesh, Site } from './site'

const areas: [string, (b: Site) => void, number][] = [
  ['Robert-Lehr-Ufer', park, 190],
  ['Anleger 1', (b) => steiger(b, true), 312],
  ['Ehrenhof', ehrenhof, 203],
  ['Anleger 8', (b) => steiger(b, false), 323],
  ['Hotelschiff', hotelShip, 488],
  ['Tonhallenufer', tonhalle, 198],
  ['Joseph-Beuys-Ufer · Büdchen am Rhein', buedchen, 210],
  ['Joseph-Beuys-Ufer · Tonhallenpassage', passage, 120],
  ['Oberkasseler Brücke · Skateanlage', skatepark, 180],
  ['Stadtstrand', strand, 195],
  ['Schlossufer', schlossufer, 213],
]

export function createTonhallenufer(course: Circuit, ground: Ground): Stage & { people: Pedestrian[] } {
  const root = new Group()
  root.name = 'Tonhallenufer · Ehrenhof'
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
  const shade = new Block(course, ground)
  const lamps: { x: number; y: number; z: number }[] = []
  const material = new MeshStandardMaterial({
    vertexColors: true,
    side: DoubleSide,
    roughness: 0.8,
    map: lettering(),
    alphaTest: 0.49,
    emissive: 0xffdca6,
    emissiveMap: glowMask(),
  })
  material.userData.roadLight = true
  const parts = areas.map(([name, place, range]) => {
    const b = new Site(course, ground, people, shade)
    place(b)
    lamps.push(...b.lamps)
    const { geometry, counts } = b.build()
    const mesh = new Mesh(geometry, material)
    mesh.name = name
    mesh.receiveShadow = true
    root.add(mesh)
    const { min, max } = geometry.boundingBox!
    return { mesh, min, max, counts, range }
  })
  const contact = contactMesh(shade)
  root.add(contact)
  function update(x: number, z: number) {
    let nearby = false
    for (const { mesh, min, max, counts, range } of parts) {
      const sq = Math.max(0, min.x - x, x - max.x) ** 2 + Math.max(0, min.z - z, z - max.z) ** 2
      mesh.visible = sq < range ** 2
      mesh.castShadow = sq < 39 ** 2
      mesh.geometry.setDrawRange(0, counts[sq < 48 ** 2 ? 2 : sq < 105 ** 2 ? 1 : 0])
      nearby ||= sq < 72 ** 2
    }
    contact.visible = nearby
  }
  function setDusk(enabled: boolean) {
    material.emissiveIntensity = enabled ? 1.3 : 0.16
  }
  setDusk(false)
  update(course.points[0].x, course.points[0].z)
  return {
    root,
    people,
    lamps,
    setDusk,
    update,
    dispose() {
      disposeGroup(root)
      parts.length = 0
    },
  }
}
