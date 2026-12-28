import * as THREE from 'three'
import { blocks } from './blocks'
import { materials } from './material'
import { beds, type Ground, type Course, type Patch } from './profiles'

// Static vertex buffers, one contiguous index upload on a change of reach.
// Leave a margin for the camera offset, the patch seam and the LOD interval.
function layer(
  positions: number[],
  uv: THREE.BufferAttribute,
  source: number[],
  material: THREE.Material,
  patches: Patch[],
  distant?: number[],
) {
  const Index = positions.length / 3 < 65535 ? Uint16Array : Uint32Array
  const far = distant ? new Index(distant) : undefined
  const foam = !far
  const tiers = new Uint8Array(patches.length)
  const geo = new THREE.BufferGeometry()
  const vertices = new THREE.Float32BufferAttribute(positions, 3)
  const indices = new Index(source)
  geo.setAttribute('position', vertices)
  geo.setAttribute('uv', uv)
  const active = new THREE.BufferAttribute(new Index(indices.length), 1).setUsage(THREE.DynamicDrawUsage)
  geo.setIndex(active)
  if (!foam) {
    active.array.set(indices)
    geo.computeVertexNormals()
  }
  const mesh = new THREE.Mesh(geo, material)
  mesh.name = foam ? 'Rhein · Wellensaum' : 'Rhein · Buhnen und Ufer'
  mesh.receiveShadow = !foam
  mesh.frustumCulled = false
  if (foam) mesh.renderOrder = 2

  mesh.visible = false
  geo.setDrawRange(0, 0)
  function select(x: number, z: number) {
    let dirty = false
    for (let i = 0; i < patches.length; i++) {
      const p = patches[i]
      const d = (x - p.x) ** 2 + (z - p.z) ** 2
      const tier =
        d > (p.radius + (foam ? 185 : 990)) ** 2 ? 0 : far && d > (p.radius + 188) ** 2 ? 2 : 1
      if (tier !== tiers[i]) {
        tiers[i] = tier
        dirty = true
      }
    }
    if (!dirty) return
    let count = 0
    for (let i = 0; i < patches.length; i++) {
      if (!tiers[i]) continue
      const p = patches[i]
      if (tiers[i] === 2 && far) {
        active.array.set(far.subarray(p.farFirst, p.farEnd), count)
        count += p.farEnd - p.farFirst
        continue
      }
      const from = foam ? p.foamFirst : p.first
      const end = foam ? p.foamEnd : p.end
      active.array.set(indices.subarray(from, end), count)
      count += end - from
    }
    mesh.visible = count > 0
    geo.setDrawRange(0, count)
    active.clearUpdateRanges()
    active.addUpdateRange(0, count)
    active.needsUpdate = true
  }
  return { mesh, select, indices, vertices }
}

/** Long-course banks in world metres. Sample fernrelief once during construction.
 * Update with camera XZ and the same absolute simulation time as flusslicht. */
export function createRevetments(options: Course, ground: Ground) {
  const root = new THREE.Group()
  root.name = 'Rhein · Uferbefestigungen'
  const paint = materials()
  const { positions, indices, far, grain, foam, wash, foamIndices, patches } = beds(options, ground)
  const bed = layer(
    positions,
    new THREE.Uint8BufferAttribute(grain, 2, true),
    indices,
    paint.bed,
    patches,
    far,
  )
  const edge = layer(foam, new THREE.Float32BufferAttribute(wash, 2), foamIndices, paint.foam, patches)
  const rocks = blocks(paint.block)
  root.add(bed.mesh, rocks.mesh, edge.mesh)

  let lastX = Infinity,
    lastZ = Infinity,
    disposed = false
  function update(x: number, z: number, timeSeconds: number) {
    if (disposed) return
    paint.seconds.value = timeSeconds
    if ((x - lastX) ** 2 + (z - lastZ) ** 2 < 6 ** 2) return
    lastX = x
    lastZ = z
    bed.select(x, z)
    edge.select(x, z)
    rocks.scatter(x, z, patches, bed.indices, bed.vertices)
  }
  update(options.route[0].x, options.route[0].z, 0)

  function dispose() {
    if (disposed) return
    disposed = true
    root.removeFromParent()
    root.clear()
    rocks.mesh.dispose()
    for (const { mesh } of [bed, rocks, edge]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    paint.map.dispose()
  }
  return { root, update, dispose }
}
