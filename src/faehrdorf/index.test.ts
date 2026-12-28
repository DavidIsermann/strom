import { Group, Mesh } from 'three'
import { expect, it, vi } from 'vitest'
import { circuits } from '../world/course'
import { dining, room } from '../kaiserswerth/fabric'
import { createFaehrdorf } from './index'

const course = circuits.long
const ground = (x: number, z: number) => 6 + 0.3 * Math.sin(x * 0.04) + 0.21 * Math.cos(z * 0.03)

it('keeps only the field edge and existing Landwege lights without a city package', () => {
  const stage = createFaehrdorf(course, ground, false)
  try {
    expect(stage.lamps).toHaveLength(7)
    for (const mesh of stage.root.children as Mesh[]) {
      mesh.geometry.computeBoundingBox()
      expect(mesh.geometry.boundingBox!.max.z).toBeLessThan(-7580)
      const paint = mesh.geometry.getAttribute('finish')
      if (paint)
        for (const tint of [room, dining])
          expect(paint.array).not.toContain(Math.floor(tint / 0x1000000))
    }
    const p = course.at(8517)
    stage.update(p.x, p.z, 10)
    expect(stage.root.visible).toBe(false)
  } finally {
    stage.dispose()
  }
})

it('bounds all active LODs, swaps lights without rebuilding and releases shared resources once', () => {
  const scene = new Group()
  const stage = createFaehrdorf(course, ground, true)
  scene.add(stage.root)
  const meshes = stage.root.children as Mesh[]
  const resources = new Set(
    meshes
      .flatMap((m) => [m.geometry, ...[m.material].flat(), m.customDepthMaterial])
      .filter((m) => m !== undefined),
  )
  const releases = [...resources].map((r) => vi.spyOn(r, 'dispose'))
  const hilgers = meshes.find((m) => m.name.endsWith('Hilgershof'))!
  const counts = new Set<number>()
  let calls = 0,
    triangles = 0,
    shadow = 0
  for (const p of course.points) {
    stage.update(p.x, p.z, 0)
    const active = meshes.filter((m) => m.visible)
    if (stage.root.visible !== !!active.length) throw Error('Incorrect village visibility')
    if (!active.length) continue
    if (hilgers.visible) counts.add(hilgers.geometry.drawRange.count)
    const total = active.reduce(
      (n, m) => n + Math.min(m.geometry.drawRange.count, m.geometry.index!.count) / 3,
      0,
    )
    triangles = Math.max(triangles, total)
    calls = Math.max(calls, active.length)
    shadow = Math.max(shadow, active.filter((m) => m.castShadow).length)
  }
  console.info('Langst · peak before frustum culling', { calls, shadow, triangles })
  expect(counts.size).toBe(3)
  expect(calls).toBeLessThanOrEqual(7)
  expect(shadow).toBeLessThanOrEqual(4)
  expect(triangles).toBeLessThan(27500)
  expect(stage.lamps).toHaveLength(11)
  const version = meshes.map((m) => m.geometry)
  stage.setDusk!(true)
  stage.setDusk!(false)
  expect(meshes.every((m, i) => m.geometry === version[i])).toBe(true)
  stage.dispose()
  stage.dispose()
  expect(scene.children).toHaveLength(0)
  expect(stage.root.children).toHaveLength(0)
  for (const release of releases) expect(release).toHaveBeenCalledTimes(1)
})
