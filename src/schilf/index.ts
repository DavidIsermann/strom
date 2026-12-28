import {
  DynamicDrawUsage,
  Group,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  Vector4,
  type InstancedBufferGeometry,
  type Material,
} from 'three'
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import { atlas } from './atlas'
import { createFischereiamt } from './fischereiamt'
import { fans, foliage, pads } from './foliage'
import { grow, horizon, stride, type Ground } from './growth'
import { quay } from './quay'
import banks from './banks.json'

function batch(name: string, geo: InstancedBufferGeometry, material: Material, capacity: number) {
  const mesh = new Mesh(geo, material)
  mesh.name = name
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  const buffer = new InstancedInterleavedBuffer(new Float32Array(stride * capacity), stride)
  buffer.setUsage(DynamicDrawUsage)
  for (const [i, key] of ['origin', 'span', 'pigment'].entries())
    geo.setAttribute(key, new InterleavedBufferAttribute(buffer, 4, i * 4))
  let end = 0
  return {
    mesh,
    add(data: Float32Array, start: number) {
      if (end === buffer.array.length) return
      for (let j = 0; j < stride; j++) buffer.array[end++] = data[start + j]
    },
    submit() {
      geo.instanceCount = end / stride
      mesh.visible = end > 0
      if (end) {
        buffer.clearUpdateRanges()
        buffer.addUpdateRange(0, end)
        buffer.needsUpdate = true
        end = 0
      }
    },
    dispose() {
      geo.dispose()
      material.dispose()
    },
  }
}

/** Berlin metres, y=0 on the water. Geometry survey © OpenStreetMap
 * contributors (ODbL 1.0), Geoportal Berlin, see tools/schilf/README.md. */
export function createSchilf(course: Circuit, ground: Ground) {
  const root = new Group()
  root.name = 'Havel · Ufersaum'
  const air = new Vector4()
  const map = atlas()
  const plants = batch('Uferstauden und Röhricht', fans(), foliage(air, map), 2700)
  const { geo, material } = pads(air)
  const padsBatch = batch('Teichrosen', geo, material, 120)
  const wall = quay(ground)
  const dusk = { value: false }
  const office = createFischereiamt(ground, dusk)
  const estate = new Group()
  estate.name = 'Am Stößensee · Fischereiamt'
  estate.add(office.mesh)
  if (wall) estate.add(wall)
  root.add(plants.mesh, padsBatch.mesh, estate)
  const nearby = new Map<number[], Float32Array>()
  const step = 2
  let lastX = Infinity,
    lastZ = Infinity,
    disposed = false

  function update(x: number, z: number, seconds: number) {
    if (disposed || !Number.isFinite(x + z + seconds)) return
    air.set(x, z, seconds, air.w)
    if ((x - lastX) ** 2 + (z - lastZ) ** 2 < step * step) return
    lastX = x
    lastZ = z
    if (wall) wall.visible = (x + 2362) ** 2 + (z + 2192) ** 2 < 190 ** 2
    for (const disc of nearby.keys()) {
      if ((x - disc[0] / 10) ** 2 + (z - disc[1] / 10) ** 2 > (horizon + 18) ** 2) nearby.delete(disc)
    }
    office.update(x, z)
    // Sorted northwards. Only materialize the stands in the current view.
    const reach = horizon + step + 4
    for (const disc of banks) {
      const dz = z - disc[1] / 10
      if (dz > reach) break
      if (dz < -reach || (x - disc[0] / 10) ** 2 + dz * dz > reach * reach) continue
      let data = nearby.get(disc)
      if (!data) {
        data = grow(disc, ground)
        nearby.set(disc, data)
      }
      const target = disc[3] === 4 ? padsBatch : plants
      for (let j = 0; j < data.length; j += stride) {
        if ((x - data[j]) ** 2 + (z - data[j + 2]) ** 2 < (data[j + 11] + step) ** 2) target.add(data, j)
      }
    }
    plants.submit()
    padsBatch.submit()
    estate.visible = office.mesh.visible || !!wall?.visible
    root.visible = plants.mesh.visible || padsBatch.mesh.visible || estate.visible
  }

  update(course.points[0].x, course.points[0].z, 0)
  return {
    root,
    update,
    setDusk(enabled: boolean) {
      air.w = enabled ? 1 : 0
      dusk.value = enabled
    },
    dispose() {
      if (disposed) return
      disposed = true
      root.removeFromParent()
      estate.clear()
      root.clear()
      nearby.clear()
      plants.dispose()
      padsBatch.dispose()
      office.dispose()
      wall?.geometry.dispose()
      wall?.material.dispose()
      map.dispose()
    },
  } satisfies Stage
}
