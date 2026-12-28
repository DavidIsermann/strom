import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { Builder } from '../riverlife/geometry'
import { expect, it } from 'vitest'
import { transit } from './cargo'
import { car } from './coachwork'

it('keeps waiting, loading and unloading vehicles apart and at manoeuvring speeds', () => {
  let speed = 0,
    gap = Infinity
  for (let i = 1; i < 3360; i++) {
    const t = i / 10
    for (let j = 0; j < 4; j++) {
      const now = transit(t, j, 88, 128),
        before = transit(t - 0.1, j, 88, 128)
      if (!now) continue
      if (before?.where === now.where) speed = Math.max(speed, 10 * Math.abs(before.s - now.s))
      if (j > 0) {
        const ahead = transit(t, j - 1, 88, 128)
        if (ahead?.where === now.where) gap = Math.min(gap, Math.abs(ahead.s - now.s))
      }
    }
  }
  expect(speed).toBeLessThan(5.5)
  expect(gap).toBeGreaterThan(5.15)
})

it('keeps the van’s rear panels solid and the front windows glazed on both sides', () => {
  const b = new Builder(2)
  car(b, 0xf6f5eb, true)
  const mesh = new Mesh(b.finish(), new MeshBasicMaterial())
  for (const side of [-1, 1]) {
    const glazing = (z: number) => {
      const ray = new Raycaster(new Vector3(side * 3, 1.56, z), new Vector3(-side, 0, 0))
      const [hit] = ray.intersectObject(mesh)
      return mesh.geometry.attributes.glazing.getX(hit.face!.a)
    }
    expect(glazing(-1)).toBe(0)
    expect(glazing(0.81)).toBe(1)
  }
  mesh.geometry.dispose()
  mesh.material.dispose()
})
