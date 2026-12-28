import * as T from 'three'
import { createSky, type LightMode } from '../world/sky'
import { renderTrees } from '../nordgruen/render'
import { createTrees, type Plant } from './index'
import { random } from './forms'

const scene = new T.Scene()
const camera = new T.PerspectiveCamera(51, 16 / 9, 0.12, 4250)
const renderer = new T.WebGLRenderer({ antialias: true })
const sky = createSky(scene, renderer, 'day')
const rows: Plant[] = [{ x: 0, z: 0, y: 0, height: 15, kind: 'plane' }]
const rand = random(875)
for (let i = 0; i < 85; i++) {
  for (const side of [-1, 1]) {
    const z = i * 12 + rand() * 1.8
    if (i || side > 0)
      rows.push({ x: 6 + side * (6 + rand() * 1.7), z, y: 0, height: 12 + rand() * 5, kind: 'plane' })
    if (i > 2) {
      rows.push({
        x: 5 + side * (21 + rand() * 30),
        z,
        y: 0,
        height: 12 + rand() * 8,
        kind: rand() < 0.45 ? 'plane' : 'poplar',
      })
      if (rand() < 0.5)
        rows.push({ x: 5 + side * (10 + rand() * 3), z, y: 0, height: 1.5 + rand(), kind: 'bush' })
    }
  }
}
let trees: ReturnType<typeof createTrees>
let north = false
export function init(width: number) {
  renderer.setSize(width, Math.round((width * 9) / 16))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.info.autoReset = false
  for (const [w, x, y, color] of [
    [3500, 0, -0.01, 0x899558],
    [4, 6, 0, 0x99978f],
    [0.12, 3.98, 0.005, 0xdedbc8],
    [0.12, 8.02, 0.005, 0xdedbc8],
  ]) {
    const ground = new T.Mesh(new T.PlaneGeometry(w, 3500), new T.MeshLambertMaterial({ color }))
    ground.rotation.x = -Math.PI / 2
    ground.position.set(x, y, 0)
    ground.receiveShadow = true
    scene.add(ground)
  }
  const gl = renderer.getContext()
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown'
  const start = performance.now()
  trees = createTrees(rows)
  scene.add(trees.root)
  const setupMs = performance.now() - start
  const area: Record<string, number> = {}
  // Two-sided sheet area before any visibility or alpha test. This is
  // independent of the test GPU and bounds potential overdraw per model.
  for (const child of trees.root.children) {
    if (!(child instanceof T.InstancedMesh) || !child.name.startsWith('plane')) continue
    const geo = child.geometry
    const pos = geo.attributes.position
    const detail = geo.attributes.detail
    const triangle = new T.Triangle()
    let sum = 0
    for (let i = 0; i < geo.index.count; i += 3) {
      const ids = geo.index.array
      if (detail.getY(ids[i]) < 0) continue
      triangle.a.fromBufferAttribute(pos, ids[i])
      triangle.b.fromBufferAttribute(pos, ids[i + 1])
      triangle.c.fromBufferAttribute(pos, ids[i + 2])
      sum += triangle.getArea()
    }
    area[child.name] = Math.round(sum * 15 * 15)
  }
  return { gpu, count: rows.length, setupMs, area }
}

export function shot(mode: LightMode, name: string) {
  if ((name === 'north') !== north) {
    north = !north
    trees.dispose()
    trees = north ? renderTrees(rows) : createTrees(rows)
    scene.add(trees.root)
  }
  sky.change(mode)
  const avenue = name === 'avenue' || name === 'north'
  const d = name === 'crown' ? 4 : name === 'horizon' ? 214 : name === 'reverse' ? 25 : parseInt(name)
  const eye = camera.position
  if (avenue) eye.set(6, 1.57, 34)
  else if (name === 'reverse') eye.set(-d * 0.8, 1.57, -d * 0.6)
  else eye.set(d * 0.52, 1.57, -d * Math.sqrt(1 - 0.52 ** 2))
  camera.fov = avenue ? 65 : name === 'horizon' || name === '80m-detail' ? 14 : d === 4 ? 62 : 49.5
  camera.updateProjectionMatrix()
  if (avenue) camera.lookAt(6, 1.08, 49)
  else camera.lookAt(0, name === 'crown' ? 10 : d === 4 ? 4.05 : 6.5, 0)
  trees.update(eye.x, eye.z, 17)
  sky.update(eye.x, 0, eye.z + 4)
  renderer.info.reset()
  renderer.render(scene, camera)
  const { calls, triangles } = renderer.info.render
  const gl = renderer.getContext()
  if (gl.getError() !== gl.NO_ERROR) throw new Error('WebGL error')
  const png = renderer.domElement.toDataURL()
  return { png, calls, triangles }
}

// Optional, synchronous GPU measurements. Include the sun's PCF shadow map
// and sky. A one-pixel readback waits for the frame before taking a timestamp.
export function bench() {
  shot('day', 'avenue')
  const gl = renderer.getContext()
  const pixel = new Uint8Array(4)
  const results = []
  for (let i = 0; i < 18; i++) {
    const start = performance.now()
    trees.update(camera.position.x, camera.position.z, i / 30)
    renderer.render(scene, camera)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    if (i >= 3) results.push(performance.now() - start)
  }
  const sorted = results.slice().sort((a, b) => a - b)
  return { medianMs: sorted[7], results }
}

// Keep the eye fixed. Redrawing a paused ride must produce exactly the same
// pixels. Resuming should move foliage while leaving most pixels untouched.
export function wind() {
  shot('day', 'crown')
  const gl = renderer.getContext()
  function sample(time: number) {
    trees.update(camera.position.x, camera.position.z, time)
    renderer.render(scene, camera)
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight
    const pixels = new Uint8Array(4 * w * h)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    return pixels
  }
  const first = sample(3.2),
    paused = sample(3.2),
    moving = sample(3.7)
  let delta = 0
  for (let i = 1; i < first.length; i += 4) {
    if (first[i] !== paused[i]) throw new Error('Wind continued while paused')
    delta += Math.abs(first[i] - moving[i])
  }
  const meanGreenDelta = (delta * 4) / first.length
  if (meanGreenDelta <= 0 || meanGreenDelta > 30) throw new Error('Unexpected wind amplitude')
  return { meanGreenDelta }
}
