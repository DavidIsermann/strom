import * as T from 'three'
import { createKarlsberg, karlsberg } from '../../src/karlsberg'
import { createSky } from '../../src/world/sky'
import { Path } from '../../src/world/path'

export async function render({ route }, grid) {
  const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  const width = innerWidth,
    height = innerHeight
  renderer.setSize(width, height)
  renderer.toneMapping = T.ACESFilmicToneMapping
  document.body.style.margin = 0
  document.body.appendChild(renderer.domElement)
  const scene = new T.Scene()
  const manager = new T.LoadingManager()
  let loading = Promise.resolve()
  manager.onStart = () => {
    loading = new Promise((done) => {
      manager.onLoad = done
    })
  }
  const sky = createSky(scene, renderer, 'day', manager)
  await loading
  const camera = new T.PerspectiveCamera(49.5, width / height, 0.12, 4250)
  const path = new Path(route)
  const { left, top, width: w, depth: d, heights } = grid
  const ground = (x, z) => {
    const u = x - left,
      v = z - top,
      i = Math.floor(u),
      j = Math.floor(v)
    const mix = (a, b, t) => a + (b - a) * t
    if (i < 0 || j < 0 || i >= w || j >= d) throw Error('Missing ground sample')
    return mix(
      mix(heights[j][i], heights[j][i + 1], u - i),
      mix(heights[j + 1][i], heights[j + 1][i + 1], u - i),
      v - j,
    )
  }
  const start = performance.now()
  const stage = createKarlsberg(path, ground)
  console.log('Aufbau', Math.round(performance.now() - start), 'ms')
  scene.add(stage.root)
  const gridPlane = new T.PlaneGeometry(w, d, w, d)
  gridPlane.rotateX(-Math.PI / 2)
  gridPlane.translate(left + w / 2, 0, top + d / 2)
  const attr = gridPlane.getAttribute('position')
  for (let i = 0; i < attr.count; i++) attr.setY(i, heights[Math.floor(i / (w + 1))][i % (w + 1)])
  gridPlane.computeVertexNormals()
  const pad = new T.Mesh(gridPlane, new T.MeshStandardMaterial({ color: 0xb6ab91 }))
  scene.add(pad)
  const routeHit = path.project(karlsberg)
  console.log('Lot', routeHit.distance, routeHit.separation)
  let min = Infinity,
    radius = 0
  let calls = 0,
    triangles = 0
  stage.root.updateMatrixWorld()
  const nearby = path.points.filter((p) => Math.hypot(p.x - karlsberg.x, p.z - karlsberg.z) < 260)
  for (const node of stage.root.children) {
    // Count just the ensemble. The common HDR sky can trigger a cubemap
    // conversion pass during the first frame after a change of light.
    node.onAfterRender = () => {
      calls++
      triangles += node.geometry.drawRange.count / 3
    }
    const p = node.geometry.getAttribute('position'),
      v = new T.Vector3()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      radius = Math.max(radius, Math.hypot(v.x, v.z))
      v.applyMatrix4(node.matrixWorld)
      for (let j = 1; j < nearby.length; j++) {
        const a = nearby[j - 1],
          b = nearby[j]
        const dx = b.x - a.x,
          dz = b.z - a.z
        const u = T.MathUtils.clamp(((v.x - a.x) * dx + (v.z - a.z) * dz) / (dx * dx + dz * dz), 0, 1)
        min = Math.min(min, (a.x + u * dx - v.x) ** 2 + (a.z + u * dz - v.z) ** 2)
      }
    }
  }
  console.log('Kleinster Eckpunktabstand zur Fahrlinie', Math.sqrt(min))
  const bound = routeHit.separation - radius - 5.8
  console.log('Mindestens frei bis Fahrbahnrand (inkl. Dreiecksflächen)', bound)
  if (nearby.length < 2 || min < 6 ** 2 || bound < 0) throw Error('Lage der Havelchaussee überprüfen')
  return async function shot([name, eye, target, fov, mode]) {
    const p = Array.isArray(eye) ? new T.Vector3(...eye) : new T.Vector3().copy(path.at(eye))
    if (!Array.isArray(eye)) p.y += 1.88
    stage.setDusk(mode === 'dusk')
    sky.change(mode || 'day')
    await loading
    sky.update(p.x, p.y, p.z)
    camera.position.copy(p)
    camera.lookAt(...target)
    camera.fov = fov
    camera.updateProjectionMatrix()
    stage.update(p.x, p.z, 0)
    calls = triangles = 0
    renderer.render(scene, camera)
    console.log(name, calls, triangles)
    if (!calls || calls > (name === 'far' ? 3 : 10))
      throw Error('Aufrufbudget oder Sichtbarkeit überprüfen')
    return renderer.domElement.toDataURL('image/png')
  }
}
