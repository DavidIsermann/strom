import { Group, Mesh } from 'three'
import { expect, it, vi } from 'vitest'
import { circuits } from '../world/course'
import { createLohausen } from './index'

it('only occupies the two Lohausen passes and releases its shared meshes once', () => {
  const course = circuits.long
  const stage = createLohausen(course, () => 3)
  const { root } = stage
  const parent = new Group().add(root)
  const meshes = root.children as Mesh[]
  const dispose = vi.fn()
  const count = meshes.length
  expect(count).toBeGreaterThan(0)
  expect(stage.vergeExclusions.length).toBeGreaterThan(10)
  let plates = 0
  for (const { geometry } of meshes) {
    geometry.addEventListener('dispose', dispose)
    expect(geometry.getAttribute('position').array.every(Number.isFinite)).toBe(true)
    const paint = geometry.getAttribute('finish'),
      uv = geometry.getAttribute('uv')
    if (!paint) continue
    for (let i = 0; i < paint.count; i++) {
      if (paint.getX(i) < 16) continue
      expect(Math.min(uv.getX(i), uv.getY(i))).toBeGreaterThan(0)
      expect(Math.max(uv.getX(i), uv.getY(i))).toBeLessThan(1)
      plates++
    }
  }
  expect(plates).toBeGreaterThan(80)
  for (const s of [0, 2700, 4020, 4620, 11000, 26500, 29040, 30291, 31300, 32047, 33080, 35500]) {
    const p = course.at(s)
    stage.update(p.x, p.z, s / 8)
    const nearby = (s >= 2700 && s <= 4620) || (s >= 29040 && s <= 33080)
    expect(root.visible, String(s)).toBe(nearby)
    expect(meshes.some((m) => m.visible && m.geometry.drawRange.count > 0)).toBe(nearby)
  }
  stage.dispose()
  stage.dispose()
  expect(parent.children).toHaveLength(0)
  expect(root.children).toHaveLength(0)
  expect(dispose).toHaveBeenCalledTimes(count)
})

it('leaves other circuits empty and never samples their terrain', () => {
  for (const course of [circuits.city, circuits.north]) {
    const sample = vi.fn(() => 0)
    const stage = createLohausen(course, sample)
    stage.update(0, 0, 10)
    expect(stage.root.visible).toBe(false)
    expect(stage.root.children).toHaveLength(0)
    expect(stage.vergeExclusions).toHaveLength(0)
    expect(sample).not.toHaveBeenCalled()
    stage.dispose()
  }
})
