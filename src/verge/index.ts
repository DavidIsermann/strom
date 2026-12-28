import {
  DynamicDrawUsage,
  Group,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  Vector3,
  type InstancedBufferGeometry,
  type Material,
} from 'three'
import { grassAtlas } from './atlas'
import { blades, clump, flowers, footprint, range } from './forms'
import { contact, foliage } from './material'
import {
  scatter,
  stride,
  strips,
  type Exclusion,
  type Geography,
  type Ground,
  type Strip,
} from './meadow'

const step = 1.5
const cell = (value: number) => Math.floor(value / 24)

function batch(geometry: InstancedBufferGeometry, material: Material, capacity: number) {
  const buffer = new InstancedInterleavedBuffer(new Float32Array(stride * capacity), stride)
  buffer.setUsage(DynamicDrawUsage)
  for (const [i, key] of ['origin', 'habit', 'pigment'].entries()) {
    geometry.setAttribute(key, new InterleavedBufferAttribute(buffer, 4, i * 4))
  }
  const mesh = new Mesh(geometry, material)
  // CPU selection is relative to the rider. The static source geometry at
  // (0,0,0) does not describe the extent of the currently streamed clumps.
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  mesh.visible = false
  let size = 0
  return {
    mesh,
    write(data: Float32Array, i: number) {
      if (size === buffer.array.length) return
      for (let j = 0; j < stride; j++) buffer.array[size++] = data[i + j]
    },
    publish() {
      mesh.visible = size > 0
      geometry.instanceCount = size / stride
      if (size) {
        buffer.clearUpdateRanges()
        buffer.addUpdateRange(0, size)
        buffer.needsUpdate = true
        size = 0
      }
    },
  }
}

/** World space in metres. Call with the rider or camera position every frame. */
export function createVerge(geography: Geography, ground: Ground, exclusions: readonly Exclusion[]) {
  const { route } = geography
  const root = new Group()
  root.name = 'Rheinwiesen · Wegsäume'
  const cells = new Map<number, Strip[]>()
  for (const strip of strips(geography)) {
    const { x, z } = route[strip.index]
    const key = cell(x) * 65536 + cell(z)
    const group = cells.get(key)
    if (group) group.push(strip)
    else cells.set(key, [strip])
  }

  const viewer = new Vector3()
  const atlas = grassAtlas()
  const grass = foliage(viewer, atlas)
  const detail = foliage(viewer, null)
  // Four fixed draws, including the near-only contact discs. Even with
  // every slot in use these meshes total 64,864 triangles.
  const low = batch(clump(), grass, 8192)
  const shade = batch(footprint(), contact(viewer), 3840)
  const high = batch(blades(), detail, 576)
  const wild = batch(flowers(), detail, 160)
  const batches = [shade, low, high, wild]
  for (const group of batches) root.add(group.mesh)

  const cache = new Map<Strip, Float32Array>()
  const reach = range.clump + step + 17
  let lastX = Infinity,
    lastZ = Infinity
  let disposed = false
  function update(x: number, z: number, timeSeconds: number) {
    if (disposed || !Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(timeSeconds)) return
    viewer.set(x, z, timeSeconds)
    if ((lastX - x) ** 2 + (lastZ - z) ** 2 < step ** 2) return
    lastX = x
    lastZ = z
    for (const strip of cache.keys()) {
      const p = route[strip.index]
      if ((p.x - x) ** 2 + (p.z - z) ** 2 > (reach + 8) ** 2) cache.delete(strip)
    }
    for (let i = cell(x - reach); i <= cell(x + reach); i++) {
      for (let j = cell(z - reach); j <= cell(z + reach); j++) {
        const bucket = cells.get(i * 65536 + j)
        if (!bucket) continue
        for (const strip of bucket) {
          const p = route[strip.index]
          if ((p.x - x) ** 2 + (p.z - z) ** 2 > reach ** 2) continue
          let data = cache.get(strip)
          if (!data) {
            data = scatter(route, strip, ground, exclusions)
            cache.set(strip, data)
          }
          for (let n = 0; n < data.length; n += stride) {
            const d2 = (data[n] - x) ** 2 + (data[n + 2] - z) ** 2
            const scale = data[n + 11]
            if (d2 > (range.clump * scale + step) ** 2) continue
            low.write(data, n)
            if (d2 < (range.shade + step) ** 2) shade.write(data, n)
            if (data[n + 10]) {
              if (d2 < (range.flower * scale + step) ** 2) wild.write(data, n)
            } else if (scale > 0.76 && d2 < (range.blade * scale + step) ** 2) high.write(data, n)
          }
        }
      }
    }
    for (const group of batches) group.publish()
  }

  function dispose() {
    if (disposed) return
    disposed = true
    root.removeFromParent()
    root.clear()
    cells.clear()
    cache.clear()
    for (const group of batches) group.mesh.geometry.dispose()
    shade.mesh.material.dispose()
    grass.dispose()
    detail.dispose()
    atlas.dispose()
  }
  const start = route[0]
  if (start) update(start.x, start.z, 0)
  return { root, update, dispose }
}
