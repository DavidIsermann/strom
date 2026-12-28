import { InstancedMesh, Matrix4, Texture } from 'three'
import { expect, it, vi } from 'vitest'
import { circuits } from '../course'
import { plantBanks } from '../planting'

vi.mock('../../trees/atlas', async (original) => ({
  ...(await original<typeof import('../../trees/atlas')>()),
  paintAtlas: () => new Texture(),
}))

it('keeps low trees under the Rheinknie ramp but excludes crowns growing through the deck', () => {
  const trees = plantBanks(circuits.city, () => 2)
  function plantedAt(x: number, z: number) {
    trees.update(x, z, 0)
    const m = new Matrix4()
    for (const tree of trees.root.children) {
      if (!(tree instanceof InstancedMesh)) continue
      for (let i = 0; i < tree.count; i++) {
        tree.getMatrixAt(i, m)
        if (Math.hypot(m.elements[12] - x, m.elements[14] - z) < 0.01) return true
      }
    }
    return false
  }
  try {
    // An 18 m plane tree 9.38 m from the line under the 18.78 m deck.
    expect(plantedAt(-549.928, 812.458)).toBe(false)
    // Nearby, a 13.7 m tree on the same ground fits below the deck.
    expect(plantedAt(-535.839, 826.682)).toBe(true)
  } finally {
    trees.dispose()
  }
})
