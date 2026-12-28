import { Box3, Mesh, MeshStandardMaterial, Raycaster, Texture, Vector3 } from 'three'
import { expect, it, vi } from 'vitest'
import { circuits } from '../world/course'
import { Path } from '../world/path'
import { createKarlsberg, exclusions, karlsberg } from './index'

const { x, y, z } = karlsberg
const sample = (u: number, v: number) => y + 0.012 * (u - x) - 0.004 * (v - z)

it('keeps the deck level and both gallery axes open at every detail level', () => {
  const stage = createKarlsberg(circuits.city, sample)
  const { root } = stage
  root.updateMatrixWorld()
  expect(root.position.toArray()).toEqual([x, y, z])
  expect(new Box3().setFromObject(root).max.y - y).toBeCloseTo(55, 4)
  const masonry = root.children.find((m) => m.name.endsWith('Backstein'))!
  const ray = new Raycaster()
  const at = (u: number, h: number, v: number) => root.localToWorld(new Vector3(u, h, v))
  for (const distance of [120, 265, 730]) {
    stage.update(x + distance, z, 0)
    for (const [u, v] of [
      [12, 0],
      [0, 12],
    ]) {
      const line = (h: number) => {
        const start = at(u, h, v)
        ray.set(start, at(0, h, 0).sub(start).normalize())
        return ray.intersectObject(masonry).length
      }
      expect(line(38.45)).toBe(0)
      expect(line(36.56)).toBeGreaterThan(0)
      expect(line(42.4)).toBeGreaterThan(0)
    }
    const start = at(0, 39, 0)
    ray.set(start, new Vector3(0, -1, 0))
    expect(ray.intersectObject(masonry)[0].distance).toBeCloseTo(3, 3)
  }
  stage.dispose()
})

it('places the main stairs and lanterns on the mapped side and keeps every face off the road', () => {
  const stage = createKarlsberg(circuits.city, sample)
  const { root } = stage
  root.updateMatrixWorld()
  const stair = root.localToWorld(new Vector3(0.63, 0, 19.32))
  expect(stair.x).toBeCloseTo(-3601.42, 1)
  expect(stair.z).toBeCloseTo(1302.44, 1)
  expect(stage.lamps).toHaveLength(6)
  expect(stage.lamps![0].x).toBeCloseTo(-3603.11, 1)
  expect(stage.lamps![0].z).toBeCloseTo(1295.38, 1)
  for (const p of stage.lamps!) {
    expect(p.y - sample(p.x, p.z)).toBeCloseTo(3.94, 4)
    expect(exclusions.some((e) => Math.hypot(e.x - p.x, e.z - p.z) < e.radius)).toBe(true)
  }
  // A convex disc around the building bounds triangle interiors too. The
  // paving and the three signs at its mouth have their own checks.
  // Samples of the public route around the foot of the stairs.
  const approach = new Path(
    [
      [-3497.7, 1444.9],
      [-3509.8, 1374],
      [-3523.9, 1318.2],
      [-3531.3, 1290.4],
      [-3542.8, 1248.7],
    ].map(([x, z]) => ({ x, z, y })),
    false,
  )
  let radius = 0
  for (const mesh of root.children) {
    if (!(mesh instanceof Mesh)) throw Error('Unexpected non-mesh batch')
    const p = mesh.geometry.getAttribute('position')
    if (mesh.name.endsWith('Zufahrt')) continue
    for (let i = 0; i < p.count; i++)
      if (p.getZ(i) < 60) radius = Math.max(radius, Math.hypot(p.getX(i), p.getZ(i)))
  }
  expect(approach.project(karlsberg).separation - radius - 5.8).toBeGreaterThan(28)
  stage.dispose()
})

it('bounds GPU work, uses finite indexed buffers and stops outside the visibility radius', () => {
  const ground = vi.fn(sample)
  const stage = createKarlsberg(circuits.city, ground)
  const meshes = stage.root.children as Mesh[]
  const before = ground.mock.calls.length
  let bytes = 0
  for (const { geometry } of meshes) {
    expect(geometry.index).toBeTruthy()
    const n = geometry.getAttribute('position').count
    expect(geometry.index!.array.every((k) => k >= 0 && k < n)).toBe(true)
    bytes += geometry.index!.array.byteLength
    for (const attr of Object.values(geometry.attributes)) {
      expect(attr.array.every(Number.isFinite)).toBe(true)
      bytes += attr.array.byteLength
    }
    const normals = geometry.getAttribute('normal')
    let bad = 0
    const v = new Vector3()
    for (let i = 0; i < n; i++) if (v.fromBufferAttribute(normals, i).lengthSq() < 0.99) bad++
    expect(bad).toBe(0)
  }
  expect(bytes).toBeLessThan(4_000_000)
  let previous = Infinity
  for (const [d, limit] of [
    [90, 10],
    [275, 10],
    [750, 3],
    [3200, 0],
  ]) {
    stage.update(x, z + d, 0)
    const active = stage.root.visible ? meshes.filter((m) => m.visible) : []
    expect(active.length).toBeLessThanOrEqual(limit)
    const triangles = active.reduce((a, m) => a + m.geometry.drawRange.count / 3, 0)
    expect(triangles).toBeLessThan(previous)
    expect(triangles).toBeLessThan(d >= 750 ? 4000 : 38500)
    previous = triangles
  }
  stage.update(x, z, 1)
  expect(stage.root.visible).toBe(true)
  expect(ground).toHaveBeenCalledTimes(before)
  stage.dispose()
})

it('adds one batch for the paving next to the tower and none beyond', () => {
  const stage = createKarlsberg(circuits.city, sample)
  const paving = stage.root.getObjectByName('Karlsberg · Pflaster der Zufahrt') as Mesh
  expect(stage.root.children).toHaveLength(7)
  stage.update(x + 90, z, 0)
  expect(paving.visible).toBe(true)
  expect(paving.receiveShadow).toBe(true)
  for (const d of [200, 480, 900]) {
    stage.update(x + d, z, 0)
    expect(paving.visible).toBe(false)
  }
  stage.dispose()
})

it('switches warm lights without changing materials and releases the generated maps', () => {
  const stage = createKarlsberg(circuits.city, () => y)
  const meshes = stage.root.children as Mesh[]
  const resources = new Set<Texture>()
  for (const { material } of meshes)
    for (const prop of Object.values(material)) if (prop instanceof Texture) resources.add(prop)
  expect(resources.size).toBeGreaterThanOrEqual(7)
  const released = vi.fn()
  for (const texture of resources) texture.addEventListener('dispose', released)
  const active = () =>
    meshes.filter(
      (m) =>
        m.material instanceof MeshStandardMaterial &&
        m.material.emissiveIntensity > 0 &&
        m.material.emissive.r > 0,
    )
  expect(active()).toHaveLength(0)
  stage.setDusk!(true)
  expect(active()).toHaveLength(2)
  stage.setDusk!(false)
  expect(active()).toHaveLength(0)
  stage.dispose()
  expect(released).toHaveBeenCalledTimes(resources.size)
  expect(stage.root.children).toHaveLength(0)
})
