import * as THREE from 'three'
import { createDikeRoad } from '../../src/deichweg'
import { makeSurface } from '../../src/fernrelief/material'
import { buildMesh } from '../../src/fernrelief/mesh'
import { prepare } from '../../src/fernrelief/refine'
import * as geo from '../../src/long-course'
import { createNorthBridges } from '../../src/nordbruecken'
import { Path, offset } from '../../src/world/path'
import { createSky } from '../../src/world/sky'

const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.12, 4250)
const path = new Path(geo.route)
const scene = new THREE.Scene()
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
const sky = createSky(scene, renderer, 'day')

type Road = ReturnType<typeof createDikeRoad>

function measure(road: Road) {
  const view = new THREE.PerspectiveCamera(68, 16 / 9, 0.12, 4250)
  const frustum = new THREE.Frustum()
  const vp = new THREE.Matrix4()
  const sections = road.root.children as THREE.Mesh[]
  let peak = 0,
    calls = 0,
    sum = 0
  for (const s of path.distances.slice(0, -1)) {
    const p = path.at(s)
    view.position.copy(offset(p, 0, 1.88))
    view.lookAt(new THREE.Vector3().copy(offset(path.at(s + 11), 0, 0.72)))
    view.updateMatrixWorld()
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse))
    road.update(p.x, p.z, 0)
    let count = 0,
      triangles = 0
    for (const mesh of sections) {
      if (!mesh.visible || !frustum.intersectsSphere(mesh.geometry.boundingSphere!)) continue
      count++
      triangles += mesh.geometry.drawRange.count / 3
    }
    peak = Math.max(peak, triangles)
    calls = Math.max(calls, count)
    sum += triangles
  }
  console.log(
    'Road peak triangles, peak calls, mean triangles',
    peak,
    calls,
    Math.round(sum / geo.route.length),
  )
}

// Straddle the first 32 m change of texture origin. A phase error would
// make the entire foreground swim when the eye moves by half a millimetre.
function checkPhase(road: Road) {
  const i = geo.route.findIndex((p) => p.x < -960)
  const a = geo.route[i - 1],
    b = geo.route[i]
  const s = THREE.MathUtils.lerp(path.distances[i - 1], path.distances[i], (-960 - a.x) / (b.x - a.x))
  const p = path.at(s)
  sky.update(p.x, p.y, p.z)
  const gl = renderer.getContext()
  const w = Math.floor(gl.drawingBufferWidth / 2),
    h = Math.floor(gl.drawingBufferHeight / 4)
  function sample(delta: number, t: number) {
    camera.position.copy(offset(p, 0, 1.88))
    camera.position.x += delta
    camera.lookAt(new THREE.Vector3().copy(offset(path.at(s + 11), 0, 0.72)))
    road.update(camera.position.x, camera.position.z, t)
    renderer.render(scene, camera)
    const pixels = new Uint8Array(4 * w * h)
    gl.readPixels(Math.floor(w / 2), 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    return pixels
  }
  const first = sample(-0.00025, 0),
    next = sample(0.00025, 1),
    pause = sample(0.00025, 20)
  let delta = 0
  for (let i = 0; i < first.length; i++) {
    if (next[i] !== pause[i]) throw new Error('Stationary material changed')
    delta += Math.abs(first[i] - next[i])
  }
  const mean = delta / (3 * w * h)
  console.log('Mean absolute RGB change at texture origin (8 bit)', mean.toFixed(3))
  if (mean > 2) throw new Error('Texture phase jump')
}

export async function init(width: number) {
  renderer.setSize(width, Math.round((width * 9) / 16))
  const signal = new AbortController().signal
  const [field, maps] = await Promise.all([prepare(geo.route, signal), makeSurface(signal)])
  const land = buildMesh(field, maps.material)
  const start = performance.now()
  const road = createDikeRoad(geo, land.ground)
  console.log('Road build in ms', (performance.now() - start).toFixed(1))
  measure(road)
  scene.add(road.root)
  checkPhase(road)
  const bridges = createNorthBridges(geo, land.ground)
  scene.add(land.root, bridges.root)
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(20000, 20000),
    new THREE.MeshBasicMaterial({ color: 0x56838d }),
  )
  water.position.set(-4500, 0, -8000)
  water.rotation.x = -Math.PI / 2
  scene.add(water)

  return async (s: number, height: number, pitch: number) => {
    const p = path.at(s)
    camera.position.copy(offset(p, 0, height))
    camera.lookAt(
      new THREE.Vector3().copy(
        offset(path.at(s + 11), 0, height - 11 * Math.tan((pitch * Math.PI) / 180)),
      ),
    )
    sky.update(p.x, p.y, p.z)
    road.update(p.x, p.z, 1)
    bridges.update(p.x, p.z, 1)
    land.update(p.x, p.z)
    maps.update(land.pages, p.x, p.z, 0)
    await new Promise((resolve) => setTimeout(resolve, 200))
    maps.update(land.pages, p.x, p.z, 1)
    maps.update(land.pages, p.x, p.z, 2)
    renderer.render(scene, camera)
    return renderer.domElement.toDataURL('image/png').split(',')[1]
  }
}
