import * as T from 'three'
import { createHavelwind } from '../../src/havelwind'
import { createSky } from '../../src/world/sky'
import { createWater } from '../../src/world/water'
import { Path } from '../../src/world/path'
import { rideCamera } from '../../src/world/rideCamera'
import { createHavelTerrain } from 'terrain-stage'
import { createGrunewald } from 'forest-stage'

async function start() {
  const data = await fetch('/course.json').then((r) => r.json())
  const course = Object.assign(new Path(data.route), { geography: data })
  const scene = new T.Scene()
  const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(960, 540)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.info.autoReset = false
  const camera = new T.PerspectiveCamera(42, 16 / 9, 0.12, 4250)
  const sky = createSky(scene, renderer, 'day')
  const water = createWater(sky.direction)
  const terrain = await createHavelTerrain(course, data.sections)
  const ground = terrain?.ground ?? (() => -1)
  const forest = await createGrunewald(course, data.sections, ground, [])
  const stage = createHavelwind(course, ground)
  scene.userData.riverBanks = data
  water.setLights([stage])
  scene.add(water.root, stage.root)
  if (terrain) scene.add(terrain.root)
  if (forest) scene.add(forest.root)
  return (name) => {
    const [key, mode = 'day', second = '0', left = '0'] = name.split('-')
    const t = Number(second)
    const dusk = mode === 'dusk'
    sky.change(dusk ? 'dusk' : 'day')
    water.setDusk(dusk)
    stage.setDusk(dusk)
    let focus
    camera.fov = 39
    if (key === 'club') {
      camera.position.set(-2479, 5.6, -1948)
      focus = new T.Vector3(-2525, 2.1, -1917)
    } else if (Number(key)) {
      const { eye, target, fov } = rideCamera(course, Number(key), 'cockpit')
      camera.position.copy(eye)
      camera.fov = fov
      focus = new T.Vector3()
        .copy(target)
        .sub(camera.position)
        .applyAxisAngle(new T.Vector3(0, 1, 0), (Number(left) * Math.PI) / 180)
        .add(camera.position)
    } else {
      const boat = stage.root.children.find(
        (m) =>
          m.name ===
          {
            salon: 'Havelrundfahrt',
            sail: 'Jollenkreuzer',
            ferry: 'Inselfähre Lindwerder',
            skiff: 'Einer',
          }[key],
      )
      if (key === 'ferry') stage.update(-3780, 2480, t)
      else if (key === 'skiff') stage.update(-3700, 2250, t)
      else stage.update(-4250, 3600, t)
      if (!boat?.visible) throw Error('No boat in view ' + key)
      focus = boat.position.clone()
      camera.position.copy(focus)
      if (key === 'salon') {
        camera.position.add(new T.Vector3(49, 7, -24))
        focus.y = 2.7
      }
      if (key === 'sail') {
        camera.position.add(new T.Vector3(26, 3, -10))
        focus.y = 6
      }
      if (key === 'ferry') {
        camera.position.add(new T.Vector3(12, 4, 19))
        focus.y = 1.6
      }
      if (key === 'skiff') {
        camera.position.add(new T.Vector3(6, 1.9, 10))
        focus.y = 0.45
      }
    }
    camera.lookAt(focus)
    camera.updateProjectionMatrix()
    const { x, y, z } = camera.position
    terrain?.update(x, z)
    forest?.update(x, z, t)
    sky.update(x, y, z)
    stage.update(x, z, t)
    water.update(t, 1)
    renderer.info.reset()
    renderer.render(scene, camera)
    const stats = {
      draws: renderer.info.render.calls,
      tris: renderer.info.render.triangles,
      active: stage.root.children.filter((m) => m.visible).map((m) => m.name),
    }
    return { image: renderer.domElement.toDataURL(), stats }
  }
}
start()
  .then((renderShot) => Object.assign(window, { renderShot }))
  .catch((e) => Object.assign(window, { failed: e.stack }))
