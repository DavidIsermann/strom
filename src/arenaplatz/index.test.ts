import { Group, Light, Mesh, ShaderLib, type Material, type WebGLRenderer } from 'three'
import { expect, it, vi } from 'vitest'
import { circuits } from '../world/course'
import { createArenaplatz } from './index'

it('stays dormant off the two dike passes and has bounded indexed geometry', () => {
  const route = circuits.long
  const stage = createArenaplatz(route, () => 7.5)
  const meshes = stage.root.children as Mesh[]
  let bytes = 0,
    peak = 0,
    calls = 0,
    sum = 0,
    totalCalls = 0,
    shadows = 0
  for (const { geometry: g, name } of meshes) {
    const count = g.attributes.position.count
    for (const a of Object.values(g.attributes)) {
      expect(a.count).toBe(count)
      expect(a.array.every(Number.isFinite), name).toBe(true)
      bytes += a.array.byteLength
    }
    expect(g.index!.array.every((i) => i < count)).toBe(true)
    bytes += g.index!.array.byteLength
    expect(g.groups).toHaveLength(0)
  }
  for (const { x, z } of route.points) {
    stage.update(x, z, 0)
    const active = meshes.filter((m) => m.visible)
    const cost = active.reduce(
      (n, m) => n + Math.min(m.geometry.index!.count, m.geometry.drawRange.count) / 3,
      0,
    )
    calls = Math.max(calls, active.length)
    shadows = Math.max(shadows, active.filter((m) => m.castShadow).length)
    totalCalls += active.length
    sum += cost
    peak = Math.max(peak, cost)
  }
  console.info({
    bytes,
    peak,
    calls,
    shadows,
    meanCalls: totalCalls / route.points.length,
    meanTriangles: sum / route.points.length,
  })
  expect(bytes).toBeLessThan(4 * 1024 * 1024)
  expect(calls).toBeLessThanOrEqual(6)
  expect(shadows).toBeLessThanOrEqual(1)
  expect(peak).toBeLessThan(26000)
  for (const s of [0, 815, 1740, 1885, 33410, 34200, 5700, 23520, 29600, 32000, 36000]) {
    const p = route.at(s)
    stage.update(p.x, p.z, s / 8)
    expect(stage.root.visible, String(s)).toBe([1740, 1885, 33410, 34200].includes(s))
  }
  stage.dispose()
})

it('shares five surveyed lenses with lamplight, switches dusk in place and releases all resources once', () => {
  const stage = createArenaplatz(circuits.long, () => 8)
  const parent = new Group().add(stage.root)
  expect(stage.lamps).toHaveLength(5)
  for (const p of stage.lamps!) {
    expect(p.y).toBeCloseTo(13.99)
    expect(circuits.long.project(p).separation).toBeGreaterThan(30)
  }
  const resources = new Set<{ dispose(): void }>()
  const materials = new Set<Material>()
  for (const mesh of stage.root.children as Mesh[]) {
    expect(mesh).not.toBeInstanceOf(Light)
    resources.add(mesh.geometry)
    materials.add(mesh.material as Material)
  }
  for (const material of materials) {
    resources.add(material)
    const shader = { ...ShaderLib.standard, uniforms: {} } as Parameters<Material['onBeforeCompile']>[0]
    material.onBeforeCompile(shader, {} as WebGLRenderer)
    const { nightGame, enamel, courseMix } = shader.uniforms
    if (nightGame) {
      expect(nightGame.value).toBe(false)
      stage.setDusk!(true)
      expect(nightGame.value).toBe(true)
      stage.setDusk!(false)
      resources.add(enamel.value)
    } else if (courseMix) resources.add(courseMix.value)
    else if ('map' in material && material.map) resources.add(material.map as { dispose(): void })
  }
  expect(resources.size).toBe(stage.root.children.length + 7)
  const disposed = [...resources].map((resource) => vi.spyOn(resource, 'dispose'))
  stage.dispose()
  stage.dispose()
  expect(parent.children).toHaveLength(0)
  expect(stage.root.children).toHaveLength(0)
  for (const spy of disposed) expect(spy).toHaveBeenCalledTimes(1)
})

it('does not sample terrain or build outside the Große Rheinschleife', () => {
  for (const course of [circuits.north, circuits.city, circuits.havel]) {
    const ground = vi.fn(() => 5)
    const stage = createArenaplatz(course, ground)
    stage.update(-2658, -3131, 0)
    expect(stage.root.visible).toBe(false)
    expect(stage.root.children).toHaveLength(0)
    expect(ground).not.toHaveBeenCalled()
    stage.dispose()
  }
})
