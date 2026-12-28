import * as T from 'three'
import { createGrunewald } from '../../src/grunewald'
import { sections } from '../../src/havel-course'
import { createHavelTerrain } from '../../src/havel-terrain'
import { createHavelweg } from '../../src/havelweg'
import { createHavelwind } from '../../src/havelwind'
import { createKarlsberg, exclusions as tower } from '../../src/karlsberg'
import { createRider } from '../../src/rider'
import { createWaldgrund } from '../../src/waldgrund'
import { createWaldsaum, exclusions as paths } from '../../src/waldsaum'
import { circuits } from '../../src/world/course'
import { orientRider } from '../../src/world/cornering'
import { createFilm } from '../../src/world/film'
import { offset } from '../../src/world/path'
import { rideCamera } from '../../src/world/rideCamera'
import { createSky } from '../../src/world/sky'
import { createWater } from '../../src/world/water'

export async function inspect({ base, eco, light, masks, feet }) {
  const renderer = new T.WebGLRenderer({ antialias: !eco })
  renderer.setSize(1088, 640)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(51, 1088 / 640, 0.12, 4250)
  const sky = createSky(scene, renderer, light)
  const course = circuits.havel
  const terrain = await createHavelTerrain(course, sections)
  if (terrain.root.name.includes('Basismodell') !== base) throw Error(terrain.root.name)
  const { ground } = terrain
  const water = createWater(sky.direction)
  const exclusions = [...paths, ...masks]
  const trees = await createGrunewald(course, sections, ground, [...tower, ...exclusions])
  const start = performance.now()
  const undergrowth = createWaldgrund(course, ground, [...exclusions, ...feet])
  console.log(terrain.root.name, 'Waldgrund', Math.round(performance.now() - start), 'ms')
  const stages = [
    terrain,
    createHavelweg(course, ground),
    createWaldsaum(course, ground),
    createKarlsberg(course, ground),
    createHavelwind(course, ground),
    trees,
    undergrowth,
  ]
  const film = createFilm(renderer)
  const rider = createRider({
    jersey: '#e92438',
    kit: 'rhein',
    bike: '#f5efdf',
    helmet: '#1c2028',
    skin: '#bd7855',
    build: 'regular',
    wheels: 'aero',
  })
  scene.add(water.root, rider.root, ...stages.map((x) => x.root))
  water.setLights(stages)
  water.setDusk(light === 'dusk')
  for (const stage of stages) stage.setDusk?.(light === 'dusk')
  return {
    render(key) {
      const [station, view = 'chase', pitch = '-8', clock = '1.3'] = key.split('_')
      const s = Number(station),
        seconds = Number(clock)
      const p = course.at(s, 3.8),
        front = course.at(s + 4, 4)
      const yaw = (Number(view) * Math.PI) / 180
      const { eye, target, fov } = Number.isFinite(yaw)
        ? {
            eye: offset(p, 0, 1.54),
            target: offset(
              p,
              Math.sin(yaw),
              1.54 + Math.tan((Number(pitch) * Math.PI) / 180),
              Math.cos(yaw),
            ),
            fov: 48,
          }
        : rideCamera(course, s, view)
      camera.fov = fov
      camera.updateProjectionMatrix()
      camera.position.copy(eye)
      camera.lookAt(target.x, target.y, target.z)
      rider.root.visible = !Number.isFinite(yaw) && view !== 'cockpit'
      rider.root.position.copy(p)
      orientRider(rider.root.rotation, p, course.grade(s), 0, 8)
      rider.update(0.05, 8, 83, 0.52)
      sky.update(front.x, front.y, front.z)
      water.update(seconds, 3)
      for (const stage of stages) stage.update(p.x, p.z, seconds)
      film.draw(scene, camera, eco ? 'eco' : 'high', light !== 'day', false)
      const gl = renderer.getContext()
      if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL')
      console.log(key, undergrowth.root.children.map((m) => m.geometry.instanceCount).join('/'))
      return renderer.domElement.toDataURL()
    },
    end() {
      const counts = { ...renderer.info.memory }
      undergrowth.dispose()
      undergrowth.dispose()
      console.log(
        'Waldgrund released',
        counts.geometries - renderer.info.memory.geometries,
        'geometries,',
        counts.textures - renderer.info.memory.textures,
        'maps',
      )
      for (const stage of stages.slice(0, -1)) stage.dispose()
      water.dispose()
      rider.dispose()
      film.dispose()
      sky.dispose()
      renderer.dispose()
    },
  }
}
