import * as THREE from 'three'
import { Builder } from '../riverlife/geometry'
import type { XYZ } from '../world/path'

type Model = (builder: Builder) => void

/** Keep complete assemblies together, including the different colours of their parts. */
export function solid(builder: Builder) {
  const geo = builder.finish()
  geo.deleteAttribute('glazing')
  return geo
}

function contact() {
  // Three concentric alpha stops are sufficient at road level (30 triangles).
  const geometry = new THREE.BufferGeometry()
  const positions = [0, 0, 0],
    rgba = [0.064, 0.023, 0.009, 0.53],
    indices = []
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5
    for (const radius of [0.244, 0.5]) {
      positions.push(radius * Math.cos(angle), 0, -radius * Math.sin(angle))
      rgba.push(0.064, 0.023, 0.009, radius === 0.5 ? 0 : 0.275)
    }
    const a = 1 + i * 2,
      b = 1 + ((i + 1) % 10) * 2
    indices.push(0, a, b, a, a + 1, b + 1, b + 1, b, a)
  }
  geometry.setIndex(indices)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4))
  return geometry
}

type Batch = {
  mesh: THREE.InstancedMesh
  transforms: THREE.Matrix4[]
  near: number
  far: number
  active: Uint8Array
}

/** One draw per model and LOD, independent of the number of tables, chairs or leaves. */
export class QuayBatches {
  private models = new Map<Model, { transforms: THREE.Matrix4[]; range: number; simplify: number }>()
  private shadows: THREE.Matrix4[] = []
  private batches: Batch[] = []
  private lastX = Infinity
  private lastZ = Infinity
  readonly finish = new THREE.MeshStandardMaterial({
    roughness: 0.79,
    vertexColors: true,
    side: THREE.DoubleSide,
  })

  add(model: Model, p: XYZ, yaw: number, range: number, simplify = 0) {
    let entry = this.models.get(model)
    if (!entry) {
      entry = { transforms: [], range, simplify }
      this.models.set(model, entry)
    }
    entry.transforms.push(new THREE.Matrix4().makeRotationY(yaw).setPosition(p.x, p.y, p.z))
  }

  shade(p: XYZ, yaw: number, width: number, length: number) {
    const matrix = new THREE.Matrix4().makeRotationY(yaw)
    matrix.scale(new THREE.Vector3(width, 1, length))
    this.shadows.push(matrix.setPosition(p.x, p.y + 0.006, p.z))
  }

  build(root: THREE.Group) {
    const collect = (
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      transforms: THREE.Matrix4[],
      name: string,
      near: number,
      far: number,
      shadows: boolean,
    ) => {
      const mesh = new THREE.InstancedMesh(geometry, material, transforms.length)
      mesh.name = name
      mesh.receiveShadow = mesh.castShadow = shadows
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.visible = false
      mesh.count = 0
      this.batches.push({
        mesh,
        transforms,
        near: near * near,
        far: far * far,
        active: new Uint8Array(transforms.length),
      })
      root.add(mesh)
    }
    for (const [model, { transforms, range, simplify }] of this.models) {
      for (const level of simplify ? ([2, 1] as const) : ([2] as const)) {
        const builder = new Builder(level)
        model(builder)
        collect(
          solid(builder),
          this.finish,
          transforms,
          'Rheinwerft · ' + model.name,
          level === 2 ? 0 : simplify,
          level === 1 ? range : simplify || range,
          level === 2,
        )
      }
    }
    this.models.clear()
    if (this.shadows.length)
      collect(
        contact(),
        new THREE.MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        }),
        this.shadows,
        'Kontaktschatten',
        0,
        78,
        false,
      )
  }

  /** The owner disposes every mesh and the shared material via disposeGroup. */
  clear() {
    this.shadows.length = 0
    this.batches.length = 0
  }

  update(x: number, z: number) {
    if ((x - this.lastX) ** 2 + (z - this.lastZ) ** 2 < 2 ** 2) return
    this.lastX = x
    this.lastZ = z
    for (const { mesh, transforms, active, near, far } of this.batches) {
      let changed = false
      for (let i = 0; i < transforms.length; i++) {
        const m = transforms[i].elements
        const d = (m[12] - x) ** 2 + (m[14] - z) ** 2
        const visible = Number(d >= near && d < far)
        if (visible !== active[i]) {
          changed = true
          active[i] = visible
        }
      }
      if (!changed) continue
      mesh.count = 0
      for (let i = 0; i < transforms.length; i++)
        if (active[i]) mesh.setMatrixAt(mesh.count++, transforms[i])
      mesh.visible = mesh.count > 0
      if (mesh.visible) {
        mesh.computeBoundingSphere()
        mesh.instanceMatrix.clearUpdateRanges()
        mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16)
        mesh.instanceMatrix.needsUpdate = true
      }
    }
  }
}
