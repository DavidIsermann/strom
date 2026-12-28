import {
  WebGLRenderer,
  CanvasTexture,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  PerspectiveCamera,
  Scene,
  DirectionalLight,
  HemisphereLight,
  Vector3,
  Color,
  ACESFilmicToneMapping,
} from 'three'
import { rearLens } from '../src/rider/bicycle'
import { createRider } from '../src/rider'
import { frameRider, kit, pose, rpm, speed, effort } from './frame'

export type Light = {
  direction: number[]
  sun: number[]
  sky: number[]
  ground: number[]
  exposure: number
  tail: number
  lamp: number[]
  lampDirection: number[]
}

const maxPixels = 820_000
const maxDpr = 2

// Same lens centre as the ride. Put the glow on the frame so it follows
// the slight sway of the saddle, including when the pedals are paused.
function rearLight() {
  const stamp = document.createElement('canvas')
  stamp.width = stamp.height = 96
  const ctx = stamp.getContext('2d')!
  const halo = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
  halo.addColorStop(0, '#ffec99')
  halo.addColorStop(0.12, '#ff943b')
  halo.addColorStop(0.18, '#ff2413ee')
  halo.addColorStop(0.43, '#ff001386')
  halo.addColorStop(1, '#ed001200')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, 96, 96)
  const map = new CanvasTexture(stamp)
  map.colorSpace = SRGBColorSpace
  const material = new SpriteMaterial({ map, depthTest: false, depthWrite: false, toneMapped: false })
  material.addEventListener('dispose', () => map.dispose())
  const lamp = new Sprite(material)
  lamp.position.copy(rearLens)
  lamp.scale.set(0.25, 0.25, 1)
  lamp.renderOrder = 10
  return lamp
}

export function mount(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.toneMapping = ACESFilmicToneMapping
  const scene = new Scene()
  const camera = new PerspectiveCamera(42.8, 1, 0.12, 12)
  frameRider(camera)
  const rider = createRider(kit)
  const tail = rearLight()
  rider.root.getObjectByName('Rear wheel')!.parent!.add(tail)
  const sun = new DirectionalLight()
  const fill = new HemisphereLight()
  const lamp = new DirectionalLight()
  const bounce = new Color()
  const nightSky = new Color(0.072, 0.088, 0.128)
  const color = new Color()
  const direction = new Vector3()
  scene.add(sun, fill, lamp, rider.root)
  return {
    resize(width: number, height: number, dpr: number) {
      const ratio = Math.min(maxDpr, dpr, Math.sqrt(maxPixels / (width * height)))
      renderer.setSize(Math.round(width * ratio), Math.round(height * ratio), false)
    },
    light(a: Light, b: Light, t: number) {
      sun.position.fromArray(a.direction).lerp(direction.fromArray(b.direction), t).normalize()
      sun.color.fromArray(a.sun).lerp(color.fromArray(b.sun), t)
      fill.color.fromArray(a.sky).lerp(color.fromArray(b.sky), t)
      fill.groundColor.fromArray(a.ground).lerp(color.fromArray(b.ground), t)
      // Account for diffuse sky bounce without a multi-megabyte HDR on the web page.
      const night = a.tail + (b.tail - a.tail) * t
      tail.material.opacity = night
      fill.intensity = 1.22
      // Diffuse and directional parts of lightOnKit in world/lamplight.ts.
      // Interpolate the irradiance (zero by day), then convert to Three lights.
      lamp.position.fromArray(a.lampDirection).lerp(direction.fromArray(b.lampDirection), t)
      if (!lamp.position.lengthSq()) lamp.position.set(0, 1, 0)
      lamp.color
        .fromArray(a.lamp)
        .lerp(color.fromArray(b.lamp), t)
        .sub(bounce.copy(nightSky).multiplyScalar(night))
      lamp.intensity = Math.PI * 0.91
      bounce.add(color.copy(lamp.color).multiplyScalar(0.23)).multiplyScalar(Math.PI / fill.intensity)
      fill.color.add(bounce)
      fill.groundColor.add(bounce)
      renderer.toneMappingExposure = a.exposure + (b.exposure - a.exposure) * t
    },
    draw(seconds: number) {
      rider.seek(pose(seconds), speed, rpm, effort, 0, 0)
      renderer.render(scene, camera)
    },
    dispose() {
      tail.material.dispose()
      rider.dispose()
      renderer.dispose()
    },
  }
}
