import { Mesh, type BufferAttribute, type MeshStandardMaterial } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { circuits } from './course'
import { terrain } from './finishLine/terrain.fixture'
import { cast } from './finishCrowd/portraits.fixture'
import { createFinishScene } from './finishScene'

const city = circuits.city
const target = { startM: city.length - 500, targetKm: 1, targetMinutes: 0 }
const goal = { line: city.length + 500, since: 0 }
const finish = city.at(500, 9)

describe('finish in the scene', () => {
  it('prepares spectators at the selected goal but hides the entire group on the wrong lap', async () => {
    const ground = vi.fn(await terrain(city, 'Rückfall'))
    const stage = createFinishScene(city, ground, undefined, target, true)
    const line = stage.root.getObjectByName('Zielband') as Mesh
    const position = line.geometry.getAttribute('position') as BufferAttribute
    expect(position.version).toBe(1)
    const crowd = stage.root.getObjectByName('Zielpublikum')!
    function draw(distance: number, enabled = true) {
      stage.select(enabled ? { ...goal } : null, 30)
      stage.update(finish.x, finish.z, 77, distance)
    }
    draw(500)
    expect(line.visible).toBe(false)
    expect(crowd.visible).toBe(false)
    draw(goal.line - 12)
    expect(stage.root.visible).toBe(true)
    expect(line.visible).toBe(true)
    expect(crowd.visible).toBe(true)
    draw(goal.line, false)
    expect(stage.root.visible).toBe(false)
    draw(goal.line, true)
    expect(stage.root.visible).toBe(true)
    draw(goal.line + 75)
    expect(line.visible).toBe(false)
    expect(crowd.visible).toBe(false)
    ground.mockClear()
    for (let i = 0; i < 60; i++) draw(goal.line + 90 + i)
    expect(ground).not.toHaveBeenCalled()
    expect(position.version).toBe(1)
    stage.dispose()
    expect(stage.root.children).toHaveLength(0)
  })

  it('uses active seconds for a gentle time finish, including replay seeking and pause', async () => {
    const stage = createFinishScene(
      city,
      await terrain(city, 'Rückfall'),
      cast(),
      { ...target, targetKm: 0, targetMinutes: 2 },
      true,
    )
    const banner = stage.root.getObjectByName('Zielband') as Mesh
    const fabric = stage.root.getObjectByName('Zielpublikum · LOD2.0') as Mesh
    function draw(seconds: number, world: number) {
      stage.select(seconds >= 110 ? { ...goal, since: 110 } : null, seconds)
      stage.update(finish.x, finish.z, world, goal.line - 70)
      return (banner.material as MeshStandardMaterial).opacity
    }
    draw(105, 220)
    expect(stage.root.visible).toBe(false)
    expect(draw(110, 225)).toBe(0)
    const portrait = stage.root.getObjectByName('Zielpublikum · Porträt 1') as Mesh
    const hair = portrait.material as MeshStandardMaterial
    expect(hair.alphaTest).toBeGreaterThan(0)
    const half = draw(110.5, 225.5)
    expect(hair.transparent).toBe(false)
    expect(hair.opacity).toBe(1)
    expect(half).toBeCloseTo(0.5)
    expect((fabric.material as MeshStandardMaterial).opacity).toBeCloseTo(half)
    expect(draw(110.5, 300)).toBe(half)
    expect(draw(111, 302)).toBe(1)
    draw(20, 303)
    expect(stage.root.visible).toBe(false)
    expect(draw(110.5, 304)).toBe(half)
    stage.dispose()
  })

  it('defers even a known destination when the switch starts off', async () => {
    const ground = vi.fn(await terrain(city, 'Rückfall'))
    const stage = createFinishScene(city, ground, undefined, target, false)
    const mesh = stage.root.getObjectByName('Zielband') as Mesh
    const position = mesh.geometry.getAttribute('position') as BufferAttribute
    expect(position.version).toBe(0)
    stage.select(null, 2)
    stage.update(finish.x, finish.z, 10, goal.line - 40)
    expect(ground).not.toHaveBeenCalled()
    expect(stage.root.visible).toBe(false)
    stage.select(goal, 3)
    stage.update(finish.x, finish.z, 11, goal.line - 30)
    expect(stage.root.visible).toBe(true)
    expect(position.version).toBe(1)
    stage.dispose()
  })

  it('prepares clothes for a timed finish before its location is known, only when enabled', async () => {
    const ground = vi.fn(await terrain(city, 'Rückfall'))
    const plan = { ...target, targetKm: 0, targetMinutes: 1 }
    for (const enabled of [true, false]) {
      ground.mockClear()
      const stage = createFinishScene(city, ground, undefined, plan, enabled)
      const fabric = stage.root.getObjectByName('Zielpublikum · LOD2.0') as Mesh
      const position = fabric.geometry.getAttribute('position')
      expect(position.count > 3).toBe(enabled)
      expect(stage.root.visible).toBe(false)
      expect(ground).not.toHaveBeenCalled()
      stage.select({ ...goal, since: 45 }, 45)
      expect(fabric.geometry.getAttribute('position').count).toBeGreaterThan(3)
      if (enabled) expect(fabric.geometry.getAttribute('position')).toBe(position)
      stage.dispose()
    }
  })

  it('can warm the clothes when a timed goal is switched on during the ride', async () => {
    const ground = vi.fn(await terrain(city, 'Rückfall'))
    const stage = createFinishScene(
      city,
      ground,
      undefined,
      { ...target, targetKm: 0, targetMinutes: 1 },
      false,
    )
    const fabric = stage.root.getObjectByName('Zielpublikum · LOD2.0') as Mesh
    expect(fabric.geometry.getAttribute('position').count).toBeLessThanOrEqual(3)
    stage.prepare()
    const position = fabric.geometry.getAttribute('position')
    expect(position.count).toBeGreaterThan(3)
    expect(stage.root.visible).toBe(false)
    expect(ground).not.toHaveBeenCalled()
    stage.prepare()
    stage.select({ ...goal, since: 45 }, 46)
    expect(fabric.geometry.getAttribute('position')).toBe(position)
    expect(stage.root.visible).toBe(true)
    stage.dispose()
  })
})
