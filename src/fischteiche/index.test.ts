import * as T from 'three'
import { expect, it } from 'vitest'
import { createField } from '../paderborn/lakeField'
import grid from '../paderborn/lake-relief.json'
import { water } from '../paderborn/lakes.json'
import { benches, reeds } from '../paderborn/shores.json'
import { circuits } from '../world/course'
import { fischteiche } from './index'

it('Seentour · leaves the path clear and draws the reed beds near the rider only', () => {
  const course = circuits.seentour
  const scene = fischteiche(createField(course, grid, water))
  try {
    expect(benches.length).toBeGreaterThan(30)
    for (const [x, z] of benches) {
      const p = course.project({ x: x / 10, z: z / 10 })
      expect(p.separation).toBeGreaterThan(5)
      expect(p.separation).toBeLessThan(19)
    }
    const groups = scene.root.children.filter((o) => o.name === 'Ufergräser') as T.Mesh[]
    expect(groups.length).toBeGreaterThan(10)
    scene.update(5000, 5000)
    expect(groups.some((mesh) => mesh.visible)).toBe(false)
    const p = course.at(3035)
    scene.update(p.x, p.z)
    const visible = groups.filter((mesh) => mesh.visible)
    expect(visible.length).toBeGreaterThan(0)
    expect(visible.length).toBeLessThan(groups.length / 3)
    const triangles = groups.reduce((n, mesh) => n + mesh.geometry.getAttribute('position').count / 3, 0)
    expect(triangles).toBeGreaterThan(reeds.length)
  } finally {
    scene.dispose()
  }
})
