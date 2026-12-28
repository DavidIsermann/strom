import * as T from 'three'
import { createHavelTerrain } from 'preview-ground'
import { createKarlsberg, exclusions } from 'preview-tower'
import type { Terrain } from '../../src/world/ground'
import { createGrunewald } from '../../src/grunewald'
import { createSky, type LightMode } from '../../src/world/sky'
import { offset, type XYZ } from '../../src/world/path'
import { Circuit } from '../../src/world/course'
import type { Stage } from '../../src/world/renderer'
import type { Section } from '../../src/grunewald/plan'

const scene = new T.Scene()
const camera = new T.PerspectiveCamera(61, 16 / 9, 0.12, 3200)
let terrain: Terrain | undefined
let tower: Stage | undefined
let renderer: T.WebGLRenderer, stage: Stage, course: Circuit, sky: ReturnType<typeof createSky>
type Survey = { route: XYZ[]; sections: Section[]; spans: { from: number; to: number; name: string }[] }

export async function init({ width, route, aa }: { width: number; route: Survey; aa: boolean }) {
  renderer = new T.WebGLRenderer({ antialias: aa })
  renderer.setSize(width, Math.round((width * 9) / 16))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.info.autoReset = false
  sky = createSky(scene, renderer, 'day')
  const points = createHavelTerrain ? route.route : route.route.map((p) => ({ ...p, y: 1.14 }))
  course = new Circuit('city', 'Waldprobe', points, [])
  Object.assign(course.geography, { spans: route.spans })
  const road = new T.BufferGeometry(),
    pos: number[] = [],
    indices: number[] = []
  for (const p of course.sections(3)) {
    const kind = route.sections.find((s) => p.distance >= s.from && p.distance <= s.to)?.kind
    const n = pos.length / 3
    for (const side of kind === 'chaussee'
      ? [-5.8, 1.7]
      : kind === 'krone'
        ? [-3.15, 1.65]
        : [-3, 1.5]) {
      const v = offset(p, side)
      pos.push(v.x, v.y, v.z)
    }
    if (n) indices.push(n - 2, n - 1, n, n - 1, n + 1, n)
  }
  road.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  road.setIndex(indices)
  road.computeVertexNormals()
  const strip = new T.Mesh(road, new T.MeshLambertMaterial({ color: 0x85827e, side: T.DoubleSide }))
  const ground = new T.Mesh(
    new T.PlaneGeometry(16000, 16000, 128, 128),
    new T.MeshLambertMaterial({ color: 0x837842 }),
  )
  ground.position.y = 1
  ground.rotation.x = -Math.PI / 2
  strip.receiveShadow = ground.receiveShadow = true
  terrain = await createHavelTerrain?.(course, route.sections)
  scene.add(strip, terrain?.root ?? ground)
  if (terrain && createKarlsberg) {
    const landmark: Stage = createKarlsberg(course, terrain.ground)
    scene.add(landmark.root)
    tower = landmark
  }
  const start = performance.now()
  stage = await createGrunewald(course, route.sections, terrain?.ground ?? (() => 1), exclusions)
  scene.add(stage.root)
  return { setup: performance.now() - start }
}

export function shot(name: string) {
  const [metres, angle = '0', pitch = '0', mode = 'day', fov = '58', time = '3.7'] = name.split('_')
  sky.change(mode as LightMode)
  const p = course.at(Number(metres))
  terrain?.update(p.x, p.z)
  tower?.setDusk?.(mode === 'dusk')
  tower?.update(p.x, p.z, Number(time))
  stage.update(p.x, p.z, Number(time))
  const ahead = course.at(p.distance + 5)
  sky.update(ahead.x, ahead.y, ahead.z)
  const a = (Number(angle) * Math.PI) / 180
  camera.fov = Number(fov)
  camera.updateProjectionMatrix()
  camera.position.set(p.x, p.y + 1.57, p.z)
  const target = offset(p, Math.sin(a), Math.tan((Number(pitch) * Math.PI) / 180) - 0.032, Math.cos(a))
  camera.lookAt(target.x, target.y + 1.57, target.z)
  renderer.info.reset()
  renderer.render(scene, camera)
  const { calls, triangles } = renderer.info.render
  let forestDraws = 0,
    forestTris = 0
  for (const mesh of stage.root.children as T.InstancedMesh[]) {
    if (mesh.visible) {
      forestDraws += mesh.castShadow ? 2 : 1
      forestTris += (mesh.geometry.index!.count / 3) * mesh.count * (mesh.castShadow ? 2 : 1)
    }
  }
  const gl = renderer.getContext()
  if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL error')
  return { calls, triangles, forestDraws, forestTris, png: renderer.domElement.toDataURL() }
}
