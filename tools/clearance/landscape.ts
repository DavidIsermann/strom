import {
  BufferAttribute,
  BufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Triangle,
  Vector3,
} from 'three'
import type { Plant } from '../../src/trees'
import { fork } from '../../src/trees/forms'
import type { Terrain } from '../../src/world/ground'
import type { Path } from '../../src/world/path'
import type { Stage } from '../../src/world/renderer'

const key = (x: number, z: number) => x * 65536 + z
// Even during the arena pan, the camera reach plus probe radius is below 8 m.
function visit(path: Path, size: number, add: (x: number, z: number, height: number) => void) {
  for (const [i, p] of path.points.entries()) {
    const q = path.points[(i + 1) % path.points.length]
    for (let x = Math.floor((Math.min(p.x, q.x) - 8) / size); x <= (Math.max(p.x, q.x) + 8) / size; x++)
      for (
        let z = Math.floor((Math.min(p.z, q.z) - 8) / size);
        z <= (Math.max(p.z, q.z) + 8) / size;
        z++
      )
        add(x, z, Math.max(p.y, q.y))
  }
}

// Both DGM1 samplers interpolate alternating diagonals at one metre along
// the course. Read the actual sampler used to place the buildings. Walking
// the shared GPU index buffer at spawn would miss most of the lap.
export function terrainStrip(path: Path, ground: Terrain['ground']) {
  const cells = new Set<number>()
  visit(path, 1, (x, z) => cells.add(key(x, z)))
  const pos = new Float32Array(12 * cells.size)
  const indices = new Uint32Array(6 * cells.size)
  const xyz = new BufferAttribute(pos, 3)
  const triangle = new Triangle()
  const centre = new Vector3()
  let i = 0
  for (const k of cells) {
    const x = Math.round(k / 65536),
      z = k - x * 65536
    const a = 4 * i
    xyz.setXYZ(a, x, ground(x, z), z)
    xyz.setXYZ(a + 1, x + 1, ground(x + 1, z), z)
    xyz.setXYZ(a + 2, x, ground(x, z + 1), z + 1)
    xyz.setXYZ(a + 3, x + 1, ground(x + 1, z + 1), z + 1)
    indices.set(
      (x ^ z) & 1 ? [a, a + 2, a + 1, a + 1, a + 2, a + 3] : [a, a + 2, a + 3, a, a + 3, a + 1],
      6 * i,
    )
    // Validate both faces against the live interpolator, including the
    // diagonal chosen at negative coordinates and around tile boundaries.
    for (const j of [6 * i, 6 * i + 3]) {
      triangle.setFromAttributeAndIndices(xyz, indices[j], indices[j + 1], indices[j + 2])
      triangle.getMidpoint(centre)
      if (
        Math.abs(centre.y - ground(centre.x, centre.z)) > 1e-5 ||
        centre.x <= x ||
        centre.x >= x + 1 ||
        centre.z <= z ||
        centre.z >= z + 1
      )
        throw new Error('DGM1 triangle mismatch at ' + x + ', ' + z)
    }
    i++
  }
  if (!pos.every(Number.isFinite)) throw new Error('Invalid DGM1 heights along course')
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', xyz)
  geometry.setIndex(new BufferAttribute(indices, 1))
  const mesh = new Mesh(geometry, new MeshBasicMaterial())
  mesh.name = 'DGM1'
  return mesh
}

// Preserve the HIGHER level at underpasses. Two plant heights enclose even
// the widest bush, including the horizontal scale, fixed lean and foliage.
function neighbourhood(path: Path) {
  const cells = new Map<number, number>()
  const size = 12
  visit(path, size, (x, z, y) => {
    const k = key(x, z)
    cells.set(k, Math.max(cells.get(k) ?? -Infinity, y + 4.25))
  })
  return ({ x, z, height }: Plant) => {
    let high = -Infinity
    for (let i = Math.floor((x - 2 * height) / size); i <= (x + 2 * height) / size; i++)
      for (let j = Math.floor((z - 2 * height) / size); j <= (z + 2 * height) / size; j++)
        high = Math.max(high, cells.get(key(i, j)) ?? -Infinity)
    return high
  }
}

// The initial traversal contains no trees. Query real near matrices, twelve
// at a time, independently of whether a site wins the LOD budget at spawn.
export function* vegetation(path: Path, stage: Stage, plants: Plant[]) {
  const ceiling = neighbourhood(path)
  const models = stage.root.children.filter((m): m is InstancedMesh => m instanceof InstancedMesh)
  const near = models.filter((m) => m.name.endsWith('-near'))
  const resolved = new Map<string, { tree: InstancedMesh; matrix: Matrix4 }>()
  const v = new Vector3()
  for (const plant of plants) {
    const high = ceiling(plant)
    if (high === -Infinity) continue
    const { x, z } = plant
    const id = [x, plant.y, z, plant.height].map(Math.fround).join(',')
    if (!resolved.has(id)) {
      stage.update(x, z, 0)
      for (const tree of near) {
        for (let j = 0; j < tree.count; j++) {
          const matrix = new Matrix4()
          tree.getMatrixAt(j, matrix)
          const e = matrix.elements
          resolved.set([e[12], e[13], e[14], e[5]].join(','), { tree, matrix })
        }
      }
    }
    const match = resolved.get(id)
    if (!match) throw new Error('No near tree at ' + id)
    const { tree, matrix } = match
    // Static part of trees/material.ts. Test both 3D meshes, including full
    // foliage triangles before alpha cutout. The far level is a billboard.
    const lift = Math.min(0.7, Math.max(0, 2.9 / matrix.elements[5] - fork))
    const lean = matrix.elements[12] * 0.528 + matrix.elements[14] * 0.217
    const middle = models.find((m) => m.name === tree.name.replace('-near', '-middle'))!
    for (const level of [tree, middle]) {
      const { geometry } = level,
        index = geometry.index!
      const pos = geometry.getAttribute('position'),
        detail = geometry.getAttribute('detail')
      const xyz = new BufferAttribute(new Float32Array(pos.count * 3), 3)
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i)
        v.x += (lean - Math.floor(lean) - 0.5) * 0.14 * Math.max(0, v.y - 0.32)
        v.y += lift * detail.getX(i)
        v.applyMatrix4(matrix)
        xyz.setXYZ(i, v.x, v.y, v.z)
      }
      const wood: number[] = [],
        leaves: number[] = []
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i),
          b = index.getX(i + 1),
          c = index.getX(i + 2)
        if (Math.min(xyz.getY(a), xyz.getY(b), xyz.getY(c)) > high) continue
        const part = detail.getY(a) < 0 ? wood : leaves
        part.push(a, b, c)
      }
      for (const ids of [wood, leaves]) {
        if (!ids.length) continue
        const mesh = new Mesh(
          new BufferGeometry().setAttribute('position', xyz).setIndex(ids),
          level.material,
        )
        const label = level.name + (ids === wood ? ' wood' : ' foliage')
        mesh.name = '(' + x.toFixed(2) + ', ' + z.toFixed(2) + ')'
        try {
          yield { mesh, label, foliage: ids === leaves }
        } finally {
          mesh.geometry.dispose()
        }
      }
    }
  }
}
