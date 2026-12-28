import { InstancedMesh, MeshStandardMaterial, SkinnedMesh } from 'three'
import { expect, it } from 'vitest'
import { circuits } from '../world/course'
import { createCyclingLife } from './index'

it('prepares the fade, near rider, shadow caster and contact patch without showing a cyclist', () => {
  const life = createCyclingLife(circuits.havel, () => 0)
  const parts = [...life.root.children]
  const initial = parts.map((p) => [p.visible, p.frustumCulled, p.castShadow, p.position.toArray()])
  const trial = life.warmup()
  const bikes = trial.filter((m) => m instanceof SkinnedMesh)
  expect(bikes).toHaveLength(2)
  expect(trial.some((m) => m instanceof InstancedMesh && m.visible && m.count > 0)).toBe(true)
  let fading = 0,
    shadow = 0
  for (const bike of bikes) {
    expect(bike.visible).toBe(true)
    expect(bike.frustumCulled).toBe(false)
    expect(bike.material).toBeInstanceOf(MeshStandardMaterial)
    const source = parts.find((m) => m instanceof SkinnedMesh && m.geometry === bike.geometry)
    expect(source).toBeInstanceOf(SkinnedMesh)
    expect(bike.skeleton).toBe((source as SkinnedMesh).skeleton)
    if ((bike.material as MeshStandardMaterial).alphaHash) fading++
    else if (bike.castShadow) shadow++
  }
  expect([fading, shadow]).toEqual([1, 1])
  expect(life.root.visible).toBe(false)
  expect(
    life.root.children.map((p) => [p.visible, p.frustumCulled, p.castShadow, p.position.toArray()]),
  ).toEqual(initial)
  expect(life.root.children.every((p) => p.parent === life.root)).toBe(true)
  const pos = circuits.havel.at(0)
  life.update(pos.x, pos.z, 0, 0)
  expect(life.root.visible).toBe(true)
  expect(life.root.children.filter((o) => o instanceof SkinnedMesh && o.visible)).toHaveLength(1)
  life.dispose()
})
