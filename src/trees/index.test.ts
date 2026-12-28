import { Group, InstancedMesh, Matrix4, Texture } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { createTrees, type Plant } from './index'
import { shrubDistanceScale } from './geometry'
import { rhine } from './transitions'

// Node has no canvas. Keep the actual geometry, materials and Three.js buffers.
vi.mock('./atlas', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./atlas')>()),
  paintAtlas: () => new Texture(),
}))

function active(root: Group) {
  return root.children.filter(
    (mesh): mesh is InstancedMesh => mesh instanceof InstancedMesh && mesh.visible,
  )
}

const tree: Plant = { x: 14, y: 1.4, z: -35, height: 15, kind: 'plane' }

describe('Rhein vegetation', () => {
  it('moves a single instance between levels without moving the base or uploading on every frame', () => {
    const { root, update, dispose } = createTrees([tree])
    const matrix = new Matrix4()
    for (const [distance, level] of [
      [6, 'near'],
      [74, 'middle'],
      [480, 'far'],
      [20, 'near'],
    ] as const) {
      update(tree.x + distance, tree.z, 1)
      const meshes = active(root)
      expect(meshes).toHaveLength(1)
      const mesh = meshes[0]!
      expect(mesh.name.endsWith(level)).toBe(true)
      expect(mesh.count).toBe(1)
      mesh.getMatrixAt(0, matrix)
      expect(matrix.elements[12]).toBe(tree.x)
      expect(matrix.elements[13]).toBeCloseTo(tree.y)
      expect(matrix.elements[14]).toBe(tree.z)
      expect(matrix.elements[5]).toBe(tree.height)
      expect(mesh.castShadow).toBe(level === 'near')
      // A folded branch must stay in the same shade after the mesh handoff.
      expect(mesh.receiveShadow).toBe(level !== 'far')
      const revision = mesh.instanceMatrix.version
      update(tree.x + distance + 2, tree.z, 2)
      expect(mesh.instanceMatrix.version).toBe(revision)
    }
    const disposeGeometry = vi.spyOn(active(root)[0]!.geometry, 'dispose')
    update(3500, -900, 3)
    expect(active(root)).toHaveLength(0)
    dispose()
    expect(root.children).toHaveLength(0)
    expect(disposeGeometry).toHaveBeenCalledOnce()
  })

  it('keeps 5,000 plants in budget even with a directional shadow pass', () => {
    // A dense second ring pushes both fades together, exercising the largest
    // possible submitted counts (including overlap) rather than average load.
    const plants = Array.from({ length: 5000 }, (_, i) => {
      const x = i < 12 ? 42 + i / 10 : i < 80 ? 48 + i / 100 : i === 80 ? 50 : 250 + i / 10
      return { ...tree, z: 0, x }
    })
    const { root, update, dispose } = createTrees(plants)
    update(0, 0, 0)
    let instances = 0
    let triangles = 0
    let calls = 0
    let casters = 0
    for (const mesh of active(root)) {
      const passes = mesh.castShadow ? 2 : 1
      calls += passes
      triangles += (mesh.geometry.index!.count / 3) * mesh.count * passes
      instances += mesh.count
      if (mesh.castShadow) casters += mesh.count
    }
    expect(instances).toBe(5000 + 80 + 12)
    expect(casters).toBe(12)
    expect(triangles).toBeLessThan(110_000)
    expect(calls).toBeLessThan(30)
    dispose()
  })

  it('limits casters while crossing a mixed avenue and returning to the start', () => {
    const kinds: Plant['kind'][] = ['plane', 'plane', 'poplar', 'bush']
    const plants = Array.from({ length: 720 }, (_, i) => ({
      ...tree,
      kind: kinds[i % 4]!,
      x: ((i % 3) - 1) * 4,
      z: (i - 360) * 2.5,
    }))
    const { root, update, dispose } = createTrees(plants)
    const matrix = new Matrix4()
    for (const z of [0, 40, 350, -400, 0]) {
      update(0, z, 0)
      let calls = 0
      let casters = 0
      const visible = new Set<number>()
      for (const mesh of active(root)) {
        calls += mesh.castShadow ? 2 : 1
        expect(mesh.count).toBeLessThanOrEqual(mesh.instanceMatrix.count)
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix)
          const base = matrix.elements[14]
          visible.add(base)
          if (mesh.castShadow) {
            casters++
            expect(Math.hypot(matrix.elements[12], base - z)).toBeLessThan(50)
          }
        }
      }
      // Shrubs disappear at a shorter viewing distance, plus one step of preload.
      const expected = plants.filter((p) => {
        const scale = p.kind === 'bush' ? shrubDistanceScale : 1
        return Math.hypot(p.x, p.z - z) < rhine.fade.end / scale + rhine.step
      })
      expect(visible).toEqual(new Set(expected.map((p) => p.z)))
      expect(casters).toBeLessThanOrEqual(12)
      expect(calls).toBeLessThanOrEqual(16)
    }
    dispose()
  })

  it('keeps one tree through the morph and prepares the next mesh before the handoff', () => {
    const { root, update, dispose } = createTrees([tree])
    for (const [d, adjacent] of [
      [42, ['near']],
      [52, ['near']],
      [65, ['near', 'middle']],
      [170, ['middle', 'far']],
    ] as const) {
      update(tree.x + d, tree.z, 0)
      expect(active(root).map((mesh) => mesh.name.split('-').at(-1))).toEqual(adjacent)
    }
    dispose()
  })

  it('generates finite, indexed meshes for all three species and respects the distance cutoffs', () => {
    const kinds: Plant['kind'][] = ['plane', 'poplar', 'bush']
    const plants = kinds.flatMap((kind) => [10, 52, 550].map((x) => ({ ...tree, x, z: 0, kind })))
    const { root, update, dispose } = createTrees(plants)
    update(0, 0, 0)
    expect(active(root).reduce((sum, mesh) => sum + mesh.count, 0)).toBe(plants.length)
    for (const mesh of active(root)) {
      const geo = mesh.geometry
      const count = geo.getAttribute('position').count
      for (const attribute of Object.values(geo.attributes)) {
        expect(attribute.count).toBe(count)
        expect(attribute.array.every(Number.isFinite)).toBe(true)
      }
      expect(geo.index!.array.every((i) => i < count)).toBe(true)
      if (mesh.castShadow) expect(mesh.name.endsWith('near')).toBe(true)
    }
    dispose()
  })
})
