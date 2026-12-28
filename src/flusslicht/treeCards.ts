import * as THREE from 'three'
import { treeViews } from '../trees/coverage'
import type { Level } from '../trees/geometry'
import { treeCards } from '../trees/progression'

// gl_InstanceID selects a segment of the combined buffer in this order.
const levels = ['far', 'middle', 'near'] as const

/** Keep a single mirror draw per tree form, including its two handovers.
 * Each form has its own card geometry, shared by all levels of one stage. */
export function reflectedTrees(scene: THREE.Scene, material: THREE.ShaderMaterial) {
  const foliage = new Map<THREE.BufferGeometry, NonNullable<ReturnType<typeof cardBatch>>>()
  function cardBatch(card: THREE.BufferGeometry, source: THREE.MeshLambertMaterial) {
    const view = treeViews.get(source)
    if (!view) return
    const offsets = new THREE.Vector2()
    const pass = material.clone()
    pass.defines.TREE_CARD = 1
    if (!view.horizon) pass.defines.FOREST = 1
    pass.uniforms = {
      ...material.uniforms,
      leaves: { value: source.map },
      viewer: { value: view.viewer },
      ranges: { value: view.ranges },
      treeHorizon: { value: view.horizon },
      offsets: { value: offsets },
    }
    const mesh = new THREE.InstancedMesh(card, pass, 0)
    mesh.matrixAutoUpdate = false
    mesh.matrixWorldAutoUpdate = false
    mesh.frustumCulled = false
    scene.add(mesh)
    const sources: Partial<Record<Level, THREE.InstancedMesh>> = {}
    const versions = { far: -1, middle: -1, near: -1 }
    function update() {
      const far = sources.far?.count ?? 0
      const middle = sources.middle?.count ?? 0
      const count = far + middle + (sources.near?.count ?? 0)
      mesh.visible = count > 0
      if (!mesh.visible) return
      mesh.matrixWorld.copy((sources.far ?? sources.middle ?? sources.near)!.matrixWorld)
      let dirty = offsets.x !== far || offsets.y !== far + middle || mesh.count !== count
      offsets.set(far, far + middle)
      mesh.count = count
      if (count > mesh.instanceMatrix.count) {
        // Release the old WebGL buffer and its VAO before growing the array.
        if (mesh.instanceMatrix.count) mesh.dispose()
        const data = new Float32Array(16 * THREE.MathUtils.ceilPowerOfTwo(count))
        mesh.instanceMatrix = new THREE.InstancedBufferAttribute(data, 16).setUsage(
          THREE.DynamicDrawUsage,
        )
        dirty = true
      }
      // Copy whole matrix runs only after a membership change. Nothing to
      // sort or visit per tree, and only one draw for the three levels.
      const target = mesh.instanceMatrix
      if (dirty) target.clearUpdateRanges()
      let start = 0
      for (const level of levels) {
        const batch = sources[level]
        if (!batch) continue
        const src = batch.instanceMatrix
        if (dirty || versions[level] !== src.version) {
          target.array.set(src.array.subarray(0, batch.count * 16), start)
          target.addUpdateRange(start, batch.count * 16)
          target.needsUpdate = true
          versions[level] = src.version
        }
        start += batch.count * 16
        sources[level] = undefined
      }
    }
    return {
      sources,
      update,
      dispose() {
        mesh.dispose()
        pass.dispose()
      },
    }
  }

  return {
    collect(source: THREE.InstancedMesh) {
      if (!source.count) return
      const tree = treeCards.get(source.geometry)
      if (!tree) return
      let batch = foliage.get(tree.card)
      if (!batch) {
        batch = cardBatch(tree.card, source.material as THREE.MeshLambertMaterial)
        if (!batch) return
        foliage.set(tree.card, batch)
      }
      batch.sources[tree.level] = source
    },
    update() {
      for (const batch of foliage.values()) batch.update()
    },
    dispose() {
      for (const batch of foliage.values()) batch.dispose()
      foliage.clear()
    },
  }
}
