import { Box3, BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Vector3 } from 'three'
import type { Path, XYZ } from '../../src/world/path'
import { rider } from '../clearance/inspection'
import { passages } from '../clearance/passages'

// Dynamic scenes use the same spatial index and grade-following triangle
// test as the buildings. Upload oriented boxes in small, bounded batches.
export interface Sweep {
  place(name: string, pose: Matrix4, bounds: Box3): void
  walk(name: string, a: XYZ, b: XYZ, radius: number, height: number): void
}

export function sweep(path: Path, visit: (test: Sweep) => void) {
  const inspect = passages(path, { ...rider, floor: -0.15 })
  const boxes = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 1024)
  boxes.count = 0
  const transform = new Matrix4(),
    centre = new Vector3(),
    size = new Vector3()
  const counts = new Map<string, number>()
  function flush() {
    if (!boxes.count) return
    const hits = inspect(boxes)
    if (hits.length) throw new Error('Rider corridor intersects ' + JSON.stringify(hits))
    boxes.count = 0
  }
  function place(name: string, pose: Matrix4, bounds: Box3) {
    if (boxes.name !== name || boxes.count === boxes.instanceMatrix.count) flush()
    boxes.name = name
    counts.set(name, (counts.get(name) ?? 0) + 1)
    bounds.getCenter(centre).applyMatrix4(pose)
    transform.copy(pose).scale(bounds.getSize(size)).setPosition(centre)
    boxes.setMatrixAt(boxes.count++, transform)
  }
  function walk(name: string, a: XYZ, b: XYZ, radius: number, height: number) {
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    const matrix = new Matrix4().makeRotationY(Math.atan2(b.x - a.x, b.z - a.z))
    matrix.setPosition((a.x + b.x) / 2, Math.min(a.y, b.y), (a.z + b.z) / 2)
    const reach = length / 2 + radius
    place(
      name,
      matrix,
      new Box3(
        new Vector3(-radius, -0.12, -reach),
        new Vector3(radius, height + Math.abs(a.y - b.y), reach),
      ),
    )
  }
  try {
    visit({ place, walk })
    flush()
    return Object.fromEntries(counts)
  } finally {
    boxes.dispose()
    boxes.geometry.dispose()
    boxes.material.dispose()
  }
}
