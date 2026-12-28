import * as THREE from 'three'
import { createWorld, stock } from '../../src/world/renderer'
import { createCyclingLife } from '../../src/cycling-life'
import { circuits } from '../../src/world/course'

const canvas = document.querySelector('canvas')
function studio() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.setSize(innerWidth, innerHeight)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0xdce6ec)
  const camera = new THREE.PerspectiveCamera(33, innerWidth / innerHeight, 0.1, 30)
  const sun = new THREE.DirectionalLight(0xffeddb, 3.25)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.1, far: 20 })
  sun.shadow.normalBias = 0.007
  sun.shadow.bias = -0.0002
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshStandardMaterial({ color: 0xb8c3c6 }),
  )
  floor.rotation.x = -Math.PI * 0.5
  floor.receiveShadow = true
  const course = circuits.city
  const life = createCyclingLife(course, () => 0)
  scene.add(life.root, floor, sun, sun.target, new THREE.HemisphereLight(0xe1eeff, 0xcdbea9, 1.81))
  window.draw = ([, gate, time, angle]) => {
    const p = course.at(gate)
    life.update(p.x, p.z, gate)
    life.update(p.x, p.z, gate + time)
    life.root.updateMatrixWorld(true)
    const m = life.root.children.find(
      (o) => o.isSkinnedMesh && o.visible && (gate !== 4120 || o.name.endsWith('road')),
    )
    const world = (x, y, z) =>
      new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), m.rotation.y).add(m.position)
    sun.position.copy(world(-3, 4, -4))
    sun.target.position.copy(m.position)
    floor.position.copy(m.position)
    floor.position.y -= 0.006
    camera.position.copy(world(Math.sin(angle) * 3.84, 1.32, -Math.cos(angle) * 3.84))
    camera.lookAt(world(0, 0.92, 0))
    renderer.render(scene, camera)
    return renderer.info.render.triangles
  }
  return [
    ['markt', 0, 20.2, -0.68],
    ['pendler', 815, 23, 0.95],
    ['gravel', 395, 17, -1.13],
    ['rennrad', 1670, 16.3, 0.51],
    ['gruss', 4120, 15.2, -0.41],
  ]
}
window.start = async (route) => {
  if (route === 'studio') return studio()
  const options = { route, light: 'day', quality: 'high', camera: 'chase', rider: stock }
  // Wait for the final asynchronous road and quay maps before frame one.
  let loaded = Promise.resolve()
  THREE.DefaultLoadingManager.onStart = () => {
    loaded = new Promise((resolve) => {
      THREE.DefaultLoadingManager.onLoad = resolve
    })
  }
  const world = await createWorld(canvas, options)
  await loaded
  let clock = 0
  window.draw = ([, gate, v, remaining, camera, light = 'day']) => {
    const speed = 7
    const t = ((gate ? 126 : 98) - remaining) / (v + speed)
    clock += 60
    window.prime(gate + 200, clock)
    window.prime(gate, clock)
    window.seconds = clock + t
    world.setOptions({ ...options, camera, light })
    world.draw(1000 * window.seconds, {
      distanceM: gate + speed * t,
      speedMps: speed,
      effort: 0.52,
      cadenceRpm: 82,
      moving: true,
    })
    const bikes = []
    window.traffic.root.traverseVisible((o) => {
      if (o.isSkinnedMesh) bikes.push(o.name)
    })
    if (!bikes.length) throw Error('Missing cyclists at ' + gate)
    return [bikes, world.stats.triangles, world.stats.calls]
  }
  return {
    city: [
      ['werft', 0, 4.6, 3, 'chase'],
      ['markt', 0, 4.6, 3.4, 'cockpit'],
      ['gravel', 395, 6.6, 0, 'side'],
    ],
    north: [
      ['mittelgrund', 6140, 7.9, 27, 'chase'],
      ['duo', 6140, 7.9, 5, 'chase'],
      ['deich', 9040, 6.6, 2.7, 'cockpit', 'sunset'],
    ],
    long: [
      ['golzheim', 0, 5.7, 3.1, 'chase'],
      ['seitestart', 0, 5.7, 0, 'side'],
      ['seite', 0, 5.7, -2.9, 'side'],
      ['seite2', 0, 5.7, -4.05, 'side'],
      ['serm', 22260, 8.1, 4.7, 'cockpit'],
      ['rueckweg', 35170, 4.3, 1, 'chase'],
    ],
  }[route]
}
