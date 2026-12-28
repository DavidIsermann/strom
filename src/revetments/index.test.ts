import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import * as course from '../long-course'
import { createRevetments } from './index'
import { exposedAxis } from './profiles'
import { axes, eastBars, westBars } from './sites'

describe('Rhine revetments', () => {
  it('retains the five Bockum heads, dog-legs and bounded shingle widths', () => {
    expect(new Set(axes.map(([id]) => id)).size).toBe(129)
    const bockum = axes.filter(([id]) => id >= 115164931 && id <= 115164935)
    expect(bockum.map((row) => row.slice(-2))).toEqual([
      [-3303.9, -11257.2],
      [-3243.7, -11204.4],
      [-3181.8, -11150.7],
      [-3121, -11098.6],
      [-3061.8, -11041.6],
    ])
    expect(axes.find(([id]) => id === 106310619)?.length).toBe(7)
    for (const bar of [...eastBars, ...westBars]) {
      expect(bar.length % 2).toBe(0)
      expect(bar.every((v, i) => (i % 2 ? v >= 0 && v <= 19 : i === 0 || v > bar[i - 2]))).toBe(true)
    }
  })

  it('keeps the original submerged head and only adapts the ends to the ground', () => {
    const ground = (x: number) => 0.3 * (27 - x)
    const axis = exposedAxis([0, 2, 31, 2, 56, 16], ground)
    expect(axis.points[0].x).toBe(14)
    expect(axis.points.slice(1)).toEqual([
      { x: 31, y: 0, z: 2 },
      { x: 56, y: 0, z: 16 },
    ])
    const short = exposedAxis([9, 2, 25, 2], ground)
    expect(short.position(short.length).x).toBeGreaterThan(27)
    expect(short.position(short.length).x).toBeLessThanOrEqual(32)
  })

  it('batches the scene, freezes time on pause, replays a seek and releases shared resources', () => {
    const ground = (x: number, z: number) =>
      Math.max(-2, Math.min(3, 0.16 * (x + 3295) - 0.19 * (z + 11270)))
    const { root, update, dispose } = createRevetments(course, ground)
    const parent = new THREE.Group().add(root)
    expect(root.children).toHaveLength(3)
    const [bed, stones, foam] = root.children as [
      THREE.Mesh,
      THREE.InstancedMesh,
      THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>,
    ]
    update(-3291, -11274, 10)
    expect(root.children.every((m) => m.visible)).toBe(true)
    expect(stones.count).toBeGreaterThan(100)
    const snapshot = stones.instanceMatrix.array.slice(0, stones.count * 16)
    const version = stones.instanceMatrix.version
    const clock = foam.material.uniforms.seconds
    expect(clock.value).toBe(10)
    update(-3290, -11274, 10)
    expect(stones.instanceMatrix.version).toBe(version)
    expect(foam.material.depthWrite).toBe(false)
    expect(foam.geometry.attributes.position.array.every((v, i) => i % 3 !== 1 || v === 0)).toBe(true)
    update(5000, 5000, 20)
    expect(root.children.every((m) => !m.visible)).toBe(true)
    update(-3291, -11274, 0)
    expect(clock.value).toBe(0)
    expect(stones.instanceMatrix.array.slice(0, stones.count * 16)).toEqual(snapshot)
    const freed = vi.fn()
    for (const item of [bed, stones, foam]) {
      item.geometry.addEventListener('dispose', freed)
      ;(item.material as THREE.Material).addEventListener('dispose', freed)
    }
    stones.addEventListener('dispose', freed)
    foam.material.uniforms.rockMap.value.addEventListener('dispose', freed)
    dispose()
    dispose()
    update(-3291, -11274, 1)
    expect(freed).toHaveBeenCalledTimes(8)
    expect(parent.children).toHaveLength(0)
    expect(root.children).toHaveLength(0)
    expect(clock.value).toBe(0)
  })
})
