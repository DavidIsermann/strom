import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DynamicDrawUsage,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  Vector3,
  type Matrix4,
} from 'three'
import { bone, hipX, sideOffset } from '../promenade-people/rig'
import type { Motion } from '../promenade-people/motion'
import type { Outfit } from '../promenade-people/wardrobe'
import type { Ground } from './pose'

// Sub-texel contact is lost in the scene's directional shadow map. Project
// a soft footprint per shoe, fading it out during the swing and at distance.
export function contacts(ground: Ground, capacity: number) {
  const size = 32
  const pixels = new Uint8Array(size * size * 4).fill(255)
  for (let i = 0; i < size * size; i++) {
    const x = ((i % size) + 0.5) / 16 - 1
    const z = (Math.floor(i / size) + 0.5) / 16 - 1
    pixels[i * 4 + 3] = 255 * Math.max(0, 1 - x * x - z * z) ** 2
  }
  const map = new DataTexture(pixels, size, size)
  map.magFilter = map.minFilter = LinearFilter
  map.needsUpdate = true
  const material = new MeshBasicMaterial({
    map,
    color: 0x170e09,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  const geometry = new BufferGeometry()
  const position = new BufferAttribute(new Float32Array(24 * capacity), 3).setUsage(DynamicDrawUsage)
  const color = new BufferAttribute(new Uint8Array(32 * capacity).fill(255), 4, true).setUsage(
    DynamicDrawUsage,
  )
  const uv = new BufferAttribute(new Float32Array(16 * capacity), 2)
  const indices = []
  for (let i = 0; i < 8 * capacity; i += 4) {
    uv.set([0, 0, 0, 1, 1, 1, 1, 0], i * 2)
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  geometry.setAttribute('position', position).setAttribute('uv', uv).setAttribute('color', color)
  geometry.setIndex(indices)
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.name = 'Fans · Bodenkontakt'
  const center = new Vector3()
  let count = 0

  function add(state: Motion, look: Outfit, joints: Matrix4[], d: number) {
    const c = Math.cos(state.heading),
      s = Math.sin(state.heading)
    for (let side = 0; side < 2; side++) {
      const shoe = joints[bone.foot + side * sideOffset]
      center.set((side * 2 - 1) * hipX, -0.95, -0.054).applyMatrix4(shoe)
      const x = state.x + c * center.x * look.width + s * center.z * look.height
      const z = state.z - s * center.x * look.width + c * center.z * look.height
      const lift = state.y + center.y * look.height - ground(x, z)
      const fade = Math.min(1, (28 ** 2 - d) / (28 ** 2 - 18 ** 2))
      const opacity = 0.58 * fade * Math.max(0, 1 - Math.max(lift, 0) * 9)
      if (opacity <= 0) continue
      for (let j = 0; j < 4; j++) {
        const a = (j < 2 ? -0.138 : 0.138) * look.width
        const b = (j === 0 || j === 3 ? -0.225 : 0.225) * look.height
        const u = x + a * c + b * s,
          v = z - a * s + b * c
        position.setXYZ(count, u, ground(u, v) + 0.009, v)
        color.setW(count++, opacity)
      }
    }
  }

  return {
    mesh,
    add,
    finish() {
      mesh.visible = count > 0
      if (count) {
        position.needsUpdate = color.needsUpdate = true
        geometry.setDrawRange(0, count * 1.5)
      }
      count = 0
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      map.dispose()
    },
  }
}
