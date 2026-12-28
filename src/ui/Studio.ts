import { drinkPhase } from '../rider/timing'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createJerseyPreview, createRider, type RiderStyle } from '../rider'
import { cyclorama } from './cyclorama'
import { clubDesign, type Kit } from './fitting'

/** Parts of the figure that can be opened with a click. */
export type Spot =
  'jersey' | 'bib' | 'socks' | 'shoes' | 'gloves' | 'helmet' | 'figure' | 'bike' | 'tape' | 'bottle'
const spotNames: [RegExp, Spot][] = [
  [/bottle/i, 'bottle'],
  [/shoe/i, 'shoes'],
  [/Vented road helmet/, 'helmet'],
  [/Glove/, 'gloves'],
  [/skin|Face|Neck|Fingertips|shield|hair|Head/, 'figure'],
  [/Jersey| arm$/, 'jersey'],
  [/ leg$/, 'bib'],
]

/** Two meshes hold several parts. Shorts and socks follow different bones of the leg,
 * bar tape and the rear bottle have fixed places on the bike. */
function shared({ object, face, point }: THREE.Intersection): Spot | undefined {
  if (object instanceof THREE.SkinnedMesh && / leg$/.test(object.name) && face) {
    const { skinIndex, skinWeight } = object.geometry.attributes
    let bone = 0,
      most = 0
    for (let k = 0; k < 4; k++) {
      const weight = skinWeight.getComponent(face.a, k)
      if (weight > most) {
        most = weight
        bone = skinIndex.getComponent(face.a, k)
      }
    }
    // Root, thigh, shin, knee and calf
    return bone === 2 || bone === 4 ? 'socks' : 'bib'
  }
  if (object.name === 'Contact points and cages') {
    const { x, y, z } = object.worldToLocal(point.clone())
    if (z < -0.39 && y > 0.73 && Math.abs(x) > 0.15) return 'tape'
    if (y > 0.3 && y < 0.72 && z < 0.3) return 'bottle'
    return 'bike'
  }
}

type Photo = { canvas: HTMLCanvasElement; kit: Kit; style: RiderStyle }

export function studio(canvas: HTMLCanvasElement, look: RiderStyle) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setClearColor(0, 0)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.98
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene()
  const env = new RoomEnvironment()
  const generator = new THREE.PMREMGenerator(renderer)
  const target = generator.fromScene(env, 0.04)
  generator.dispose()
  env.dispose()
  scene.environment = target.texture
  scene.environmentIntensity = 0.58
  const camera = new THREE.PerspectiveCamera(33, 1, 0.04, 24)
  const key = new THREE.DirectionalLight(0xffead5, 2.4)
  key.position.set(-1.85, 3.8, 2.2)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, {
    left: -1.6,
    right: 1.6,
    top: 2.2,
    bottom: -1.25,
    near: 0.1,
    far: 10,
  })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.0002
  key.shadow.normalBias = 0.0022
  key.shadow.radius = 4
  const rim = new THREE.DirectionalLight(0xddedff, 3.7)
  rim.position.set(1, 1.3, -1.7)
  const fill = new THREE.HemisphereLight(0xf4f5ff, 0xd1c3ba, 1.12)
  const rig = new THREE.Group()
  const back = cyclorama()
  let rider = createRider(look)
  scene.add(key, rim, fill, rig, back.root)
  rig.add(rider.root)

  const box = new THREE.Scene()
  box.environment = target.texture
  box.environmentIntensity = 0.71
  const portrait = new THREE.OrthographicCamera(-0.389, 0.389, 0.325, -0.325, 0.01, 4)
  portrait.position.z = 1
  const softbox = key.clone()
  softbox.castShadow = false
  softbox.position.set(-1.5, 2.1, 2.8)
  box.add(softbox, rim.clone(), fill.clone())
  // Keep one thumbnail per kit in this fitting session only. A new print
  // replaces its predecessor, so discarded names do not accumulate.
  const catalog = new Map<Kit, { id: string; image: HTMLCanvasElement }>()
  const queue = new Map<Kit, Photo>()
  function expose({ canvas: out, kit, style }: Photo) {
    if (!out.isConnected) return
    const print = kit === 'club' ? clubDesign(style) : undefined
    const id = JSON.stringify([style.athlete ?? 'man', kit === 'solid' ? style.jersey : print])
    const cached = catalog.get(kit)
    let image = cached?.image
    if (!image || cached?.id !== id) {
      image = document.createElement('canvas')
      image.width = 336
      image.height = 280
      const item = createJerseyPreview({ ...style, ...print, build: 'regular', kit })
      item.root.rotation.set(0.055, -0.15, -0.034)
      box.add(item.root)
      const w = Math.min(image.width, canvas.width, canvas.height * 1.2)
      const h = w / 1.2
      const ratio = renderer.getPixelRatio()
      renderer.setViewport(0, 0, w / ratio, h / ratio)
      renderer.render(box, portrait)
      image
        .getContext('2d')!
        .drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, image.width, image.height)
      item.dispose()
      renderer.setViewport(0, 0, canvas.width / ratio, canvas.height / ratio)
      catalog.set(kit, { id, image })
    }
    const ctx = out.getContext('2d')!
    ctx.clearRect(0, 0, out.width, out.height)
    ctx.drawImage(image, 0, 0, out.width, out.height)
    out.dataset.ready = 'true'
  }
  /** Part of the window that belongs to the rider. */
  let place: { x: number; y: number; width: number; height: number } | undefined
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  let targetFocus = 0.775,
    focus = targetFocus
  let targetAngle = -0.84,
    targetZoom = 1
  let frame = 0,
    last = 0,
    playing = true,
    visible = true
  let angle = targetAngle,
    zoom = targetZoom,
    distance = 3.73
  let dirty = true
  const ray = new THREE.Raycaster()
  let elapsed = 0,
    drinkStart = -Infinity
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(1.7, devicePixelRatio, Math.sqrt(2350000 / (w * h))))
    renderer.setSize(w, h, false)
    const { x, y, width, height } = place ?? { x: w / 2, y: h / 2, width: w, height: h }
    camera.setViewOffset(w, h, w / 2 - x, h / 2 - y, w, h)
    distance = Math.max((3.15 * h) / height, (3.3 * h) / width)
    dirty = true
  }
  const obs = new ResizeObserver(resize)
  obs.observe(canvas)
  resize()

  function move(t: number) {
    frame = requestAnimationFrame(move)
    if (document.hidden || t - last < 29) return
    const dt = Math.max(0, Math.min(0.075, (t - last) / 1000))
    last = t
    const job = queue.values().next().value
    if (job) {
      queue.delete(job.kit)
      expose(job)
      dirty = true
    }
    if (!visible) return
    const moving =
      Math.abs(focus - targetFocus) > 0.0005 ||
      Math.abs(angle - targetAngle) > 0.0005 ||
      Math.abs(zoom - targetZoom) > 0.0005
    if (!playing && !moving && !dirty) return
    dirty = false
    const k = reduceMotion ? 1 : 1 - Math.exp(-dt * 10)
    focus += (targetFocus - focus) * k
    angle += (targetAngle - angle) * k
    zoom += (targetZoom - zoom) * k
    rig.rotation.y = angle
    back.angle.value = angle
    camera.position.set(0, focus + 0.274, distance / zoom)
    camera.lookAt(0, focus, 0)
    if (playing) elapsed += dt
    rider.update(playing ? dt : 0, 6.6, 73, 0.32, drinkPhase(elapsed, drinkStart))
    renderer.render(scene, camera)
    canvas.dataset.ready = 'true'
  }
  frame = requestAnimationFrame(move)
  return {
    drink() {
      drinkStart = elapsed
      dirty = true
    },
    photos(items: Photo[]) {
      queue.clear()
      for (const item of items) queue.set(item.kit, item)
    },
    style(next: RiderStyle) {
      if (JSON.stringify(look) === JSON.stringify(next)) return
      look = next
      const previous = rider
      rider = createRider(next)
      previous.dispose()
      rig.add(rider.root)
      rider.update(elapsed, 6.6, 73, 0.32)
      dirty = true
    },
    /** The part under a point of the window. */
    pick(x: number, y: number): Spot | undefined {
      const { left, top, width, height } = canvas.getBoundingClientRect()
      ray.setFromCamera(
        new THREE.Vector2(((x - left) / width) * 2 - 1, 1 - ((y - top) / height) * 2),
        camera,
      )
      const hit = ray.intersectObject(rider.root, true)[0]
      if (!hit) return
      const part = shared(hit)
      if (part) return part
      let node: THREE.Object3D | null = hit.object
      for (; node && node !== rider.root; node = node.parent) {
        const { name } = node
        const found = spotNames.find(([pattern]) => pattern.test(name))
        if (found) return found[1]
      }
      return 'bike'
    },
    frame(next: NonNullable<typeof place>) {
      place = next
      resize()
    },
    angle(next: number) {
      const t = next - targetAngle
      targetAngle += Math.atan2(Math.sin(t), Math.cos(t))
    },
    zoom(next: number, height: number) {
      targetFocus = height
      targetZoom = next
    },
    animate(state: boolean) {
      playing = state
      dirty = true
    },
    visible(state: boolean) {
      visible = state
      dirty = true
    },
    dispose() {
      queue.clear()
      catalog.clear()
      cancelAnimationFrame(frame)
      rider.dispose()
      obs.disconnect()
      back.dispose()
      key.shadow.dispose()
      scene.environment = box.environment = null
      target.dispose()
      scene.clear()
      box.clear()
      renderer.dispose()
      if (!canvas.isConnected) renderer.forceContextLoss()
    },
  }
}
