import * as THREE from 'three'
import { seeded } from '../world/path'
import type { Patch } from './profiles'

// A broken corner, uneven split face and a buried underside. Local Y is the
// normal of the particular bed triangle that supports the block.
function block() {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        -0.85, -0.71, -0.86, 0.65, -0.59, -0.98, 1, -0.73, 0.35, 0.29, -0.69, 1, -1, -0.8, 0.46, -0.65,
        0.76, -0.68, 0.38, 1, -0.72, 0.8, 0.65, 0.49, 0.27, 0.41, 0.83, -0.76, 0.58, 0.35,
      ],
      3,
    ),
  )
  const faces = [5, 9, 6, 6, 9, 7, 9, 8, 7, 0, 1, 4, 1, 2, 4, 2, 3, 4]
  for (let i = 0; i < 5; i++) {
    const j = (i + 1) % 5
    faces.push(i, i + 5, j, j, i + 5, j + 5)
  }
  geo.setIndex(faces)
  geo.computeVertexNormals()
  return geo
}

export function blocks(material: THREE.Material) {
  const capacity = 2560
  const mesh = new THREE.InstancedMesh(block(), material, capacity)
  mesh.name = 'Rhein · Wasserbausteine'
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const a = new THREE.Vector3(),
    b = a.clone(),
    c = a.clone(),
    n = a.clone()
  const u = a.clone(),
    v = a.clone(),
    stone = a.clone()
  const matrix = new THREE.Matrix4()

  // Scatter directly on the indexed surface. Per-triangle seeds keep stones
  // stationary when the active set changes or the rider jumps to a new km.
  function scatter(
    x: number,
    z: number,
    patches: Patch[],
    indices: Uint16Array | Uint32Array,
    positions: THREE.BufferAttribute,
  ) {
    let count = 0
    for (const patch of patches) {
      if ((x - patch.x) ** 2 + (z - patch.z) ** 2 > (patch.radius + 66) ** 2) continue
      if (patch.kind === 'slab') continue
      const gravel = patch.kind === 'gravel',
        slope = patch.kind === 'slope'
      const density = gravel ? 0.06 : slope ? 0.51 : 2
      for (let i = patch.first; i < patch.end; i += 3) {
        a.fromBufferAttribute(positions, indices[i])
        b.fromBufferAttribute(positions, indices[i + 1]).sub(a)
        c.fromBufferAttribute(positions, indices[i + 2]).sub(a)
        n.crossVectors(b, c)
        if (n.y <= 0) continue
        const rand = seeded(Math.imul(i + 1, 17431))
        const size = Math.floor(n.length() * 0.5 * density + rand())
        n.normalize()
        for (let j = 0; j < size; j++) {
          const t = Math.sqrt(rand()),
            r = rand()
          stone
            .copy(a)
            .addScaledVector(b, t * r)
            .addScaledVector(c, t * (1 - r))
          const angle = rand() * Math.PI * 2
          const length = gravel ? 0.09 + 0.18 * rand() : 0.17 + 0.39 * rand() ** 1.5
          const width = length * (0.45 + 0.53 * rand())
          const height = length * (slope ? 0.18 + 0.41 * rand() : 0.36 + 0.5 * rand())
          const tint = 0.22 + 0.76 * rand(),
            salt = rand()
          // Allow six metres of travel plus the full chase-camera offset.
          if (
            stone.y < -0.15 ||
            (stone.x - x) ** 2 + (stone.z - z) ** 2 > (38 + 20 * salt) ** 2 ||
            count === capacity
          )
            continue
          u.set(Math.cos(angle), 0, Math.sin(angle))
          v.crossVectors(u, n).normalize()
          u.crossVectors(n, v)
          matrix
            .makeBasis(u, n, v)
            .scale(u.set(length, height, width))
            .setPosition(stone)
          mesh.setMatrixAt(count, matrix)
          mesh.instanceColor!.setXYZ(count, gravel ? 0.28 : 0.97, tint, salt)
          count++
        }
      }
    }
    mesh.count = count
    mesh.visible = count > 0
    for (const attribute of [mesh.instanceMatrix, mesh.instanceColor!]) {
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0, count * attribute.itemSize)
      attribute.needsUpdate = true
    }
  }
  return { mesh, scatter }
}
