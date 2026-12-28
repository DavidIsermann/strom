import * as THREE from 'three'
import { createLongTerrain } from '../../src/fernrelief'
import * as course from '../../src/long-course'
import { createRevetments } from '../../src/revetments'
import { Path, offset } from '../../src/world/path'
import { createSky } from '../../src/world/sky'
import { createWater } from '../../src/world/water'

const path = new Path(course.route)
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
const scene = new THREE.Scene()
scene.userData.riverBanks = course
renderer.toneMapping = THREE.ACESFilmicToneMapping
const camera = new THREE.PerspectiveCamera(51, 16 / 9, 0.12, 4250)
const sky = createSky(scene, renderer, 'day')
const water = createWater(sky.direction)
const terrain = await createLongTerrain(course)
const started = performance.now()
const rocks = createRevetments(course, terrain.ground)
console.log('Build ms', Math.round(performance.now() - started))
scene.add(terrain.root, water.root, rocks.root)

const views: Record<string, [number[], number[]]> = {
  bockum: [
    [-3261, 9, -11267],
    [-3279, 0, -11237],
  ],
  bank: [
    [-3204, 5.5, -11222],
    [-3238, 0.12, -11212],
  ],
  head: [
    [-3246, 2.1, -11211],
    [-3239, 0.45, -11209],
  ],
  wittlaer: [
    [-2472, 13, -10391],
    [-2512, 0.4, -10391],
  ],
  strand: [
    [-2602, 14, -9798],
    [-2690, 0, -9785],
  ],
  serm: [
    [-5281, 15, -12517],
    [-5360, 0, -12475],
  ],
  muendelheim: [
    [-7169, 29, -13251],
    [-7291, 0, -13167],
  ],
  langst: [
    [-3370, 25, -7330],
    [-3350, 0, -7400],
  ],
  messe: [
    [-2900, 19, -3234],
    [-2978, 0, -3116],
  ],
  ferry: [
    [-2794, 31, -7330],
    [-3136, 0, -7586],
  ],
}
export async function render(name: string, width: number, seconds: number) {
  const view = views[name]
  const distance = Number(name)
  if (view) {
    camera.position.fromArray(view[0])
    camera.lookAt(new THREE.Vector3().fromArray(view[1]))
    camera.fov = 51
  } else {
    if (!Number.isFinite(distance)) throw new Error('Unknown view ' + name)
    // Cockpit camera at a real distance in metres. Negative selects chase.
    const cockpit = distance >= 0,
      s = Math.abs(distance)
    const eye = offset(
      path.at(s + (cockpit ? 0.28 : -5.24), 5),
      cockpit ? 0 : -0.58,
      cockpit ? 1.57 : 1.88,
    )
    const aim = offset(path.at(s + (cockpit ? 15 : 3.35), 5), cockpit ? 0 : 0.45, cockpit ? 1.08 : 1.33)
    camera.position.copy(eye)
    camera.lookAt(aim.x, aim.y, aim.z)
    camera.fov = cockpit ? 65 : 49.5
  }
  camera.updateProjectionMatrix()
  renderer.setSize(width, Math.round((width * 9) / 16))
  const { x, y, z } = camera.position
  terrain.update(x, z, seconds)
  sky.update(x, y, z)
  rocks.update(x, z, seconds)
  water.update(seconds, 3)
  await new Promise((resolve) => setTimeout(resolve, 240))
  terrain.update(x, z, seconds + 0.01)
  terrain.update(x, z, seconds + 0.38)
  renderer.render(scene, camera)
  const gl = renderer.getContext()
  const png = renderer.domElement.toDataURL()
  if (name === 'head') {
    // Keep the water, lighting, terrain and camera fixed. Only the rocks'
    // simulation clock advances, then seeks back to the original instant.
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight
    function pixels() {
      const rgba = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
      return rgba
    }
    const still = pixels()
    function changes(t: number) {
      rocks.update(x, z, t)
      renderer.render(scene, camera)
      const now = pixels()
      let changed = 0
      for (let i = 1; i < now.length; i += 4) {
        if (Math.abs(still[i] - now[i]) > 5) changed++
      }
      return changed
    }
    const moving = changes(seconds + 0.65)
    const replay = changes(seconds)
    console.log('Wash pixels', moving, 'replay differences', replay)
    if (moving < w * h * 0.001 || replay > w * h * 0.0001)
      throw new Error('Wash animation did not advance or replay correctly')
  }
  if (gl.getError() !== gl.NO_ERROR) throw new Error('WebGL error')
  return png
}

export function dispose() {
  rocks.dispose()
  terrain.dispose()
  sky.dispose()
  water.dispose()
  renderer.dispose()
}
