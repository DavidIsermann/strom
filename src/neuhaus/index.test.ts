import * as T from 'three'
import { expect, it } from 'vitest'
import { circuits } from '../world/course'
import { neuhaus, site, turrets } from './index'

it('Seentour · surrounds the open Neuhaus courtyard with four wings and four distinct towers', () => {
  const palace = neuhaus()
  const ray = new T.Raycaster()
  function roof(x: number, z: number) {
    const p = site(x, z, 50)
    ray.set(new T.Vector3(p.x, p.y, p.z), new T.Vector3(0, -1, 0))
    return ray.intersectObject(palace.root, true)[0]?.point.y
  }
  try {
    palace.root.updateMatrixWorld()
    expect(roof(0, 0)).toBeUndefined()
    for (const [x, z] of [
      [-16.6, 0],
      [18.1, 0],
      [0, -28],
      [0, 27.5],
    ]) {
      expect(roof(x, z)).toBeCloseTo(20.3, 0)
    }
    expect(new Set(turrets.map(([x, z]) => Math.sign(x) + ',' + Math.sign(z))).size).toBe(4)
    for (const [x, z] of turrets) {
      expect(roof(x + 0.65, z)).toBeGreaterThan(28)
      expect(circuits.seentour.project(site(x, z, 0)).separation).toBeGreaterThan(32)
    }
    const panes = palace.root.children.find(
      (o) => o instanceof T.InstancedMesh && !o.castShadow,
    ) as T.InstancedMesh<T.BufferGeometry, T.MeshStandardMaterial>
    expect(panes.material.emissiveIntensity).toBe(0)
    palace.setDusk(true)
    expect(panes.material.emissiveIntensity).toBeGreaterThan(0)
    palace.setDusk(false)
    expect(panes.material.emissiveIntensity).toBe(0)
  } finally {
    palace.dispose()
  }
})
