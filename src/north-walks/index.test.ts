import { Group, InstancedMesh, Mesh } from 'three'
import { expect, it, vi } from 'vitest'
import * as geography from '../long-course'
import { Path } from '../world/path'
import { createNorthWalks } from './index'

it('culls empty reaches, resumes at absolute time, and frees every mesh exactly once', () => {
  const road = new Path(geography.route)
  const ground = vi.fn(() => 4)
  const stage = createNorthWalks(geography, ground)
  const parent = new Group().add(stage.root)
  const freed = vi.fn()
  let expected = 0
  stage.root.traverse((node) => {
    if (!(node instanceof Mesh)) return
    node.geometry.addEventListener('dispose', freed)
    expected++
  })
  ground.mockClear()
  function frame(s: number, t: number) {
    const p = road.at(s)
    stage.update(p.x, p.z, t)
    const poses: number[] = []
    stage.root.traverseVisible((node) => {
      if (node instanceof InstancedMesh)
        poses.push(...node.instanceMatrix.array.subarray(0, node.count * 16))
    })
    return poses
  }
  const first = frame(33, 2)
  expect(first.length).toBeGreaterThan(16)
  expect(frame(33, 3)).not.toEqual(first)
  for (const s of [1885, 5500, 15000, 20200, 34298]) {
    expect(frame(s, 100)).toEqual([])
    expect(stage.root.visible).toBe(false)
  }
  expect(frame(28085, 165)).not.toEqual([])
  expect(frame(33, 2)).toEqual(first)
  expect(ground).not.toHaveBeenCalled()
  stage.dispose()
  stage.dispose()
  expect(parent.children).toHaveLength(0)
  expect(stage.root.children).toHaveLength(0)
  expect(freed).toHaveBeenCalledTimes(expected)
  expect(frame(28085, 201)).toEqual([])
})
