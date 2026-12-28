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
import { atlas } from '../../waldgrund/atlas'
import { contact, fern, herbs, litter } from '../../waldgrund/forms'
import { foliage, shade } from '../../waldgrund/material'
import { batch } from '../../waldgrund/scatter'
import type { Circuit } from '../../world/course'
import type { Stage } from '../../world/renderer'
import { distance, type Exclusion, type Ground } from './plan'
import { clearance, contactRange, HORIZON, length, scatter, stride, strips } from './scatter'

/** Instances on the graphics chip: at most 4, 42, 24 and 2 triangles each. The fullest
 * place on the loop stays below all four limits, so nothing pops in or out. */
export const CAPACITY = { herbs: 14200, ferns: 400, litter: 650, contact: 3900 }
/** Metres the rider moves before the selection is renewed. */
const STEP = 1.5
/** A strip reaches this far sideways from its middle. */
const WIDTH = 44
const cell = (v: number) => Math.floor(v / 32)

function stream(name: string, geometry: InstancedBufferGeometry, material: Material, capacity: number) {
  const mesh = new Mesh(geometry, material)
  mesh.name = 'Paderborn · ' + name
  mesh.receiveShadow = !material.transparent
  mesh.frustumCulled = false
  const buffer = new InstancedInterleavedBuffer(new Float32Array(stride * capacity), stride)
  buffer.setUsage(DynamicDrawUsage)
  for (const [i, key] of ['origin', 'span', 'pigment'].entries())
    geometry.setAttribute(key, new InterleavedBufferAttribute(buffer, 4, i * 4))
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

/** Verges, meadows, crops and forest floor around the rider. */
export function createUndergrowth(
  course: Circuit,
  ground: Ground,
  exclusions: readonly Exclusion[],
): Stage {
  const root = new Group()
  root.name = 'Paderborn · Wegrain und Waldboden'
  const cells = new Map<number, { x: number; z: number; index: number }[]>()
  for (let index = 0; index < strips; index++) {
    const { x, z } = course.position((index + 0.5) * length)
    const key = cell(x) * 65536 + cell(z)
    const list = cells.get(key)
    if (list) list.push({ x, z, index })
    else cells.set(key, [{ x, z, index }])
  }
  const clear = clearance(exclusions)
  const gap = distance(course, 12)
  const viewer = new Vector3()
  const map = atlas()
  const surface = foliage(viewer, map)
  const shadow = shade(viewer)
  const streams = [
    stream('Gräser, Kräuter und Stoppeln', herbs(), surface, CAPACITY.herbs),
    stream('Farne', fern(), surface, CAPACITY.ferns),
    stream('Laub und Reisig', litter(), surface, CAPACITY.litter),
    stream('Bodenkontakt', contact(), shadow, CAPACITY.contact),
  ]
  for (const { mesh } of streams) root.add(mesh)
  const cache = new Map<number, Float32Array>()
  const reach = HORIZON + STEP + WIDTH
  let lastX = Infinity,
    lastZ = Infinity

  function update(x: number, z: number, seconds: number) {
    viewer.set(x, z, seconds)
    if ((x - lastX) ** 2 + (z - lastZ) ** 2 < STEP ** 2) return
    lastX = x
    lastZ = z
    const used = new Set<number>()
    for (let i = cell(x - reach); i <= cell(x + reach); i++)
      for (let j = cell(z - reach); j <= cell(z + reach); j++)
        for (const strip of cells.get(i * 65536 + j) ?? []) {
          if ((strip.x - x) ** 2 + (strip.z - z) ** 2 > reach ** 2) continue
          used.add(strip.index)
          let data = cache.get(strip.index)
          if (!data) {
            data = scatter(course, strip.index, ground, clear, gap)
            cache.set(strip.index, data)
          }
          for (let n = 0; n < data.length; n += stride) {
            const d2 = (data[n] - x) ** 2 + (data[n + 2] - z) ** 2
            if (d2 > (data[n + 11] + STEP) ** 2) continue
            streams[batch(data[n + 8])].append(data, n)
            if (d2 < (contactRange + STEP) ** 2) streams[3].append(data, n)
          }
        }
    for (const index of cache.keys()) if (!used.has(index)) cache.delete(index)
    for (const { submit } of streams) submit()
  }

  return {
    root,
    update,
    dispose() {
      root.removeFromParent()
      root.clear()
      cells.clear()
      cache.clear()
      for (const { mesh } of streams) mesh.geometry.dispose()
      surface.dispose()
      shadow.dispose()
      map.dispose()
    },
  }
}
