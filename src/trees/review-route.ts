import * as T from 'three'
import { createSky, type LightMode } from '../world/sky'
import { circuits } from '../world/course'
import { createRoad } from '../world/road'
import { offset } from '../world/path'
import { createFallback } from '../world/ground'
import { plantBanks } from '../world/planting'
import { createQuay } from '../world/quay'
import { createWater } from '../world/water'
import { createCity } from '../city'
import { createBridges } from '../bridges'
import { createLandmarks } from '../landmarks'

const scene = new T.Scene()
const renderer = new T.WebGLRenderer({ antialias: true })
const cam = new T.PerspectiveCamera(65, 16 / 9, 0.12, 4250)
const sky = createSky(scene, renderer, 'day')
const course = circuits.city
const terrain = createFallback(course)
const trees = plantBanks(course, terrain.ground)
const water = createWater(sky.direction)
const stages = [
  createRoad(course, terrain.ground),
  terrain,
  createBridges(course.geography),
  createCity(course.geography),
  createLandmarks(),
  createQuay(course),
  trees,
]
export function init(width: number) {
  renderer.setSize(width, Math.round((width * 9) / 16))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.info.autoReset = false
  scene.add(...stages.map((m) => m.root), water.root)
  return course.length
}
export function shot(mode: LightMode, name: string) {
  const dist = Number(name)
  const eye = offset(course.at(dist + 0.28, 5), 0, 1.57)
  const aim = offset(course.at(dist + 15, 5), 0, 1.08)
  cam.position.copy(eye)
  cam.lookAt(aim.x, aim.y, aim.z)
  sky.change(mode)
  sky.update(eye.x, eye.y, eye.z)
  for (const s of stages) s.update(eye.x, eye.z, 17)
  water.update(17, 1)
  renderer.info.reset()
  renderer.render(scene, cam)
  const { triangles, calls } = renderer.info.render
  return { png: renderer.domElement.toDataURL(), triangles, calls }
}
