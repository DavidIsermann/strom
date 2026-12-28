import * as THREE from 'three'
import { createSky } from '../../src/world/sky'
import { createWater } from '../../src/world/water'
import { createFallback } from '../../src/world/ground'
import { createQuay } from '../../src/world/quay'
import { circuits, riverEast } from '../../src/world/course'
import { createBridges } from '../../src/bridges'
import { createLandmarks } from '../../src/landmarks'
import { createCity } from '../../src/city'
import { createRiverLife } from '../../src/riverlife'
import { plantBanks } from '../../src/world/planting'
import { offset } from '../../src/world/path'

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(51, 16 / 9, 0.12, 4250)
renderer.info.autoReset = false
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
const sky = createSky(scene, renderer, 'day')
const water = createWater(sky.direction)
const { city } = circuits
const terrain = createFallback(city)
const parts = [
  terrain,
  createBridges(city.geography),
  createRiverLife(city.geography),
  createLandmarks(),
  createQuay(city),
  plantBanks(city, terrain.ground),
  createCity(city.geography),
]
const gl = renderer.getContext()
export function init(width: number) {
  renderer.setSize(width, Math.round((width * 9) / 16))
  document.body.appendChild(renderer.domElement)
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  console.log(gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER))
  scene.add(water.root, ...parts.map((p) => p.root))
}
const views: Record<string, [number[], number[]]> = {
  pier: [
    [5, 6.3, 370],
    [-45, -6, 350],
  ],
  ripple: [
    [-445, 20.6, 938],
    [-400, -15, 918],
  ],
  glow: [
    [-476, 20.6, 973],
    [-561, 1, 1062],
  ],
  close: [
    [9, 6.6, 372],
    [-24, 0, 391],
  ],
  west: [
    [-226, 5.6, 323],
    [-104, -15, 309],
  ],
  river: [
    [7, 6.6, 405],
    [-113, -14, 432],
  ],
  light: [
    [6, 5.9, 410],
    [-48, -13, 446],
  ],
  high: [
    [-445, 20.6, 938],
    [-290, -15, 846],
  ],
  sunny: [
    [-445, 20.6, 938],
    [-487, -8, 967],
  ],
  tower: [
    [-445, 20.6, 938],
    [-591, -16, 1090],
  ],
  quay: [
    [20, 6.6, 406],
    [-150, 0, 490],
  ],
  ship: [
    [18, 6.25, 382],
    [-28, 1, 396],
  ],
  bridge: [
    [-463, 20.6, 952],
    [-290, 1, 846],
  ],
  sunset: [
    [19, 6.6, 377],
    [-62, 0, 464],
  ],
  down: [
    [-464, 20.6, 952],
    [-444, 0, 941],
  ],
  north: [
    [-2020, 7.2, -2389],
    [-1880, -6, -2540],
  ],
  extension: [
    [-12000, 21, -21000],
    [-12060, 0, -21020],
  ],
}
function frame(name: string, time: number, rate: number) {
  sky.change(['sunset', 'tower', 'glow', 'moving', 'pass'].includes(name) ? 'sunset' : 'day')
  const s = name === 'moving' ? 86 + (time - 10) * 9 : 36
  const p = city.at(s - 0.28, 5)
  const eye = offset(p, 0, 1.57)
  const aim = offset(city.at(s + 15, 5), 0, 1.08)
  camera.fov = name === 'ride' ? 65 : 51
  camera.updateProjectionMatrix()
  if (name === 'pass') {
    const start = riverEast.project({ x: 20, z: 376 })
    camera.position.copy(offset(riverEast.at(start.distance + (time - 10) * 9), 2.6, 6.6))
    camera.lookAt(camera.position.x - 70, -10, camera.position.z + 77)
  } else if (name === 'moving') {
    camera.position.copy(eye)
    camera.lookAt(eye.x - 100, 0, eye.z + 104)
  } else if (name === 'ride') {
    camera.position.copy(eye)
    camera.lookAt(aim.x, aim.y, aim.z)
  } else {
    camera.position.fromArray(views[name][0])
    camera.lookAt(new THREE.Vector3().fromArray(views[name][1]))
  }
  const { x, y, z } = camera.position
  sky.update(x, y, z)
  water.update(time, rate)
  for (const part of parts) part.update(x, z, time)
  const { render } = renderer.info
  const before = water.root.onBeforeRender
  let calls = 0,
    triangles = 0
  water.root.onBeforeRender = function (...args) {
    const c = render.calls,
      t = render.triangles
    before.apply(this, args)
    calls = render.calls - c
    triangles = render.triangles - t
  }
  renderer.info.reset()
  renderer.render(scene, camera)
  water.root.onBeforeRender = before
  if (gl.getError() !== gl.NO_ERROR) throw new Error('WebGL error')
  return {
    calls,
    triangles,
    mainCalls: render.calls - calls,
    mainTriangles: render.triangles - triangles,
  }
}
export function draw(name: string, index = 0, rate = 3) {
  const stats = frame(name, 10 + index / 60, rate)
  return { ...stats, png: renderer.domElement.toDataURL() }
}

function sample() {
  const width = gl.drawingBufferWidth,
    height = gl.drawingBufferHeight
  const pixels = new Uint8Array(4 * 128 * 64)
  gl.readPixels(
    Math.floor(width * 0.5) - 64,
    Math.floor(height * 0.23),
    128,
    64,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    pixels,
  )
  return pixels
}

export async function motion() {
  renderer.setSize(640, 360)
  const next = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))
  frame('river', 20, 5)
  const a = sample()
  if (frame('river', 20, 5).calls) throw new Error('Stationary capture was repeated')
  const b = sample()
  if (frame('river', 20.2, 5).calls) throw new Error('Eco expected a cached reflection')
  const c = sample()
  let delta = 0,
    still = 0
  for (let i = 0; i < a.length; i += 4) {
    still += Math.abs(a[i + 1] - b[i + 1])
    delta += Math.abs(a[i + 1] - c[i + 1])
  }
  if (still > 0 || delta < 1000)
    throw new Error('Unexpected paused or moving pixels: ' + still + ' / ' + delta)
  console.log(
    'Mean green channel change in water patch ' + (delta / 8192).toFixed(2) + ' / 255, paused ' + still,
  )

  for (const rate of [1, 3, 5]) {
    const captures: number[] = []
    for (let i = 0; i < 16; i++) {
      const stats = frame('moving', 10 + i / 60, rate)
      if (stats.calls) captures.push(i)
      await next()
    }
    if (captures.length < 2 || captures.some((i, n) => n && i - captures[n - 1] < rate)) {
      throw new Error('Capture cadence at ' + rate + ': ' + captures)
    }
    console.log('Moving at 9 m/s, rate ' + rate + ', captures ' + captures)
  }
  // An opaque shell fills the viewport. Let the query complete asynchronously.
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ side: THREE.BackSide }),
  )
  box.position.fromArray(views.river[0])
  box.renderOrder = -1000
  scene.add(box)
  let hiddenCaptures = 0
  for (let i = 0; i < 20; i++) {
    const stats = frame('river', 21 + i * 0.1, 1)
    gl.flush()
    if (i > 14 && stats.calls) hiddenCaptures++
    await next()
  }
  box.removeFromParent()
  box.geometry.dispose()
  box.material.dispose()
  if (hiddenCaptures) throw new Error('Mirror was refreshed behind opaque land')
  console.log('Hidden water, last five captures ' + hiddenCaptures)
}
export function dispose() {
  for (const part of parts) part.dispose()
  sky.dispose()
  water.dispose()
  renderer.dispose()
}
