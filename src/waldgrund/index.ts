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
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import { atlas } from './atlas'
import { clearance, forest, type Exclusion, type Ground } from './clearance'
import { contact, fern, herbs, litter } from './forms'
import { foliage, shade } from './material'
import { batch, contactRange, horizon, scatter, stride, stripLength } from './scatter'

const cell = (x: number) => Math.floor(x / 32)
const step = 1.5
const reach = horizon + step + 22
type Strip = { x: number; z: number; s: number }

function stream(name: string, geometry: InstancedBufferGeometry, material: Material, capacity: number) {
  const mesh = new Mesh(geometry, material)
  mesh.name = 'Grunewald · ' + name
  mesh.receiveShadow = !material.transparent
  // The moving draw list is in world coordinates, not the bounds of
  // the instanced source geometry at the origin.
  mesh.frustumCulled = false
  const buffer = new InstancedInterleavedBuffer(new Float32Array(stride * capacity), stride)
  buffer.setUsage(DynamicDrawUsage)
  for (const [i, key] of ['origin', 'span', 'pigment'].entries()) {
    geometry.setAttribute(key, new InterleavedBufferAttribute(buffer, 4, i * 4))
  }
  let write = 0
  return {
    mesh,
    append(data: Float32Array, n: number) {
      if (write === buffer.array.length) return
      for (let j = 0; j < stride; j++) buffer.array[write++] = data[n + j]
    },
    submit() {
      mesh.visible = write > 0
      geometry.instanceCount = write / stride
      if (write) {
        buffer.clearUpdateRanges()
        buffer.addUpdateRange(0, write)
        buffer.needsUpdate = true
        write = 0
      }
    },
  }
}

export function createWaldgrund(
  course: Circuit,
  ground: Ground,
  exclusions: readonly Exclusion[],
): Stage {
  const root = new Group()
  root.name = 'Grunewald · Waldgrund'
  const clear = clearance(course, exclusions)
  const cells = new Map<number, Strip[]>()
  for (let s = stripLength / 2; s < course.length; s += stripLength) {
    if (!forest(s)) continue
    const { x, z } = course.position(s)
    const key = cell(x) * 65536 + cell(z)
    let group = cells.get(key)
    if (!group) cells.set(key, (group = []))
    group.push({ x, z, s })
  }
  const viewer = new Vector3()
  const map = atlas()
  const surface = foliage(viewer, map)
  const shadow = shade(viewer)
  // Hard ceiling: 4, 42, 24 and 2 triangles per instance, 49,000 in total.
  const streams = [
    stream('Gräser und Kräuter', herbs(), surface, 6350),
    stream('Farne', fern(), surface, 280),
    stream('Laub und Reisig', litter(), surface, 285),
    stream('Bodenkontakt', contact(), shadow, 2500),
  ]
  for (const { mesh } of streams) root.add(mesh)
  const cache = new Map<Strip, Float32Array>()
  let lastX = Infinity,
    lastZ = Infinity,
    disposed = false

  function update(x: number, z: number, seconds: number) {
    if (disposed || !Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(seconds)) return
    viewer.set(x, z, seconds)
    if ((x - lastX) ** 2 + (z - lastZ) ** 2 < step ** 2) return
    lastX = x
    lastZ = z
    for (const strip of cache.keys()) {
      if ((strip.x - x) ** 2 + (strip.z - z) ** 2 > (reach + stripLength) ** 2) cache.delete(strip)
    }
    for (let i = cell(x - reach); i <= cell(x + reach); i++)
      for (let j = cell(z - reach); j <= cell(z + reach); j++) {
        const local = cells.get(i * 65536 + j)
        if (!local) continue
        for (const strip of local) {
          if ((strip.x - x) ** 2 + (strip.z - z) ** 2 > reach ** 2) continue
          let data = cache.get(strip)
          if (!data) {
            data = scatter(course, strip.s, ground, clear)
            cache.set(strip, data)
          }
          for (let n = 0; n < data.length; n += stride) {
            const d2 = (data[n] - x) ** 2 + (data[n + 2] - z) ** 2
            if (d2 > (data[n + 11] + step) ** 2) continue
            streams[batch(data[n + 8])].append(data, n)
            if (d2 < (contactRange + step) ** 2) streams[3].append(data, n)
          }
        }
      }
    for (const stream of streams) stream.submit()
    root.visible = streams.some((s) => s.mesh.visible)
  }

  update(course.points[0].x, course.points[0].z, 0)
  return {
    root,
    update,
    dispose() {
      if (disposed) return
      disposed = true
      root.removeFromParent()
      root.clear()
      clear.dispose()
      cells.clear()
      cache.clear()
      for (const { mesh } of streams) mesh.geometry.dispose()
      surface.dispose()
      shadow.dispose()
      map.dispose()
    },
  }
}
