import { Group, type InstancedBufferGeometry, type Mesh, type MeshLambertMaterial } from 'three'
import { expect, it, vi } from 'vitest'
import { sites } from '../grunewald/plan'
import { harbours, lanes } from '../havelwind/layout'
import { circuits } from '../world/course'
import { clamp } from '../world/path'
import { createSchilf } from './index'
import banks from './banks.json'
import { grow, stride } from './growth'

const course = circuits.havel
type Plants = Mesh<InstancedBufferGeometry, MeshLambertMaterial>
const flat = () => 0.68

it('follows subtle bank slopes without lifting the roots or planting in deep water', () => {
  const ground = (x: number, z: number) => 0.31 + 0.054 * x - 0.08 * z
  const stand = grow([0, 0, 30, 2], ground)
  expect(stand.length).toBeGreaterThan(stride * 5)
  for (let i = 0; i < stand.length; i += stride) {
    expect(stand[i + 1]).toBeCloseTo(ground(stand[i], stand[i + 2]), 5)
    expect(stand[i + 6]).toBeCloseTo(0.054, 5)
    expect(stand[i + 7]).toBeCloseTo(-0.08, 5)
  }
  expect(grow([0, 0, 30, 1], () => -0.23).length).toBeGreaterThan(0)
  expect(grow([0, 0, 30, 1], () => -1.6)).toHaveLength(0)
  expect(grow([0, 0, 30, 2], () => 0)).toHaveLength(0)
  expect(grow([0, 0, 30, 3], () => NaN)).toHaveLength(0)
  expect(grow([0, 0, 30, 4], flat)).toHaveLength(0)
})

it('preserves all moorings, moving hulls and the sight line to the ferry', () => {
  let margin = Infinity
  function capsule(x: number, z: number, u: number, v: number, width: number, view = false) {
    const dx = u - x,
      dz = v - z
    for (const [a, b, size, kind] of banks) {
      if (view && (kind === 2 || kind === 4)) continue
      const px = a / 10 - x,
        pz = b / 10 - z
      const t = clamp((px * dx + pz * dz) / (dx * dx + dz * dz), 0, 1)
      margin = Math.min(margin, Math.hypot(px - dx * t, pz - dz * t) - size / 10 - width)
    }
  }
  for (const [, rows] of harbours)
    for (const [x, z, u, v, left, right] of rows) {
      capsule(x, z, u, v, 2.4)
      const length = Math.hypot(u - x, v - z)
      for (const side of [-1, 1]) {
        const slots = side > 0 ? right : left
        for (let j = 0; j < slots.length; j++) {
          if (slots[j] === '-') continue
          const t = (j + 0.5) / slots.length
          const a = x + t * (u - x),
            b = z + t * (v - z)
          capsule(a, b, a - (side * 12.5 * (v - z)) / length, b + (side * 12.5 * (u - x)) / length, 2.2)
        }
      }
    }
  for (const [kind, x, z, u, v, radius] of lanes)
    capsule(x, z, u, v, radius + { ferry: 6, sail: 7, skiff: 5, salon: 85 }[kind])
  const p = course.position(9795)
  capsule(p.x, p.z, -3799, 2486, 2, true)
  expect(margin).toBeGreaterThan(0)
})

it('keeps the banks sorted and clears mapped trunks and existing shrubs', () => {
  let min = Infinity
  const rows = new Map<number, number[][]>()
  for (const [i, d] of banks.entries()) {
    if (i > 0 && banks[i - 1][1] < d[1]) throw Error('South-to-north ordering required')
    const row = Math.floor(d[1] / 160)
    if (!rows.has(row)) rows.set(row, [])
    rows.get(row)!.push(d)
  }
  for (const { x, z, species, height, diameter } of sites()) {
    if (x >= -2200) continue
    const radius = species === 'S' ? 0.6 + 1.25 * height : 0.22 + 0.86 * diameter
    for (let j = Math.floor((z - 10) / 16); j <= Math.floor((z + 10) / 16); j++) {
      for (const [a, b, r] of rows.get(j) ?? []) {
        if (Math.abs(x - a / 10) > 10) continue
        min = Math.min(min, Math.hypot(x - a / 10, z - b / 10) - radius - r / 10)
      }
    }
  }
  expect(min).toBeGreaterThan(0)
})

it('streams opaque geometry deterministically, toggles dusk on pause and releases it once', () => {
  const stage = createSchilf(course, flat)
  const parent = new Group().add(stage.root)
  const [leaves, pads] = stage.root.children as Plants[]
  expect(stage.root.visible).toBe(false)
  const p = course.position(9795)
  stage.update(p.x, p.z, 14)
  const buffer = leaves.geometry.getAttribute('origin')
  const n = leaves.geometry.instanceCount
  expect(n).toBeGreaterThan(200)
  const snapshot = Array.from(buffer.array.slice(0, n * stride))
  expect(leaves.material.transparent).toBe(false)
  expect(leaves.material.depthWrite).toBe(true)
  expect(leaves.material.alphaToCoverage).toBe(true)
  const shader = {
    uniforms: {} as { air: { value: { w: number; z: number } } },
    vertexShader: '',
    fragmentShader: '',
  }
  leaves.material.onBeforeCompile(
    shader as never,
    { getContext: () => ({ getContextAttributes: () => ({ antialias: true }) }) } as never,
  )
  stage.setDusk(true)
  expect(shader.uniforms.air.value.w).toBe(1)
  stage.update(0, 0, 20)
  expect(stage.root.visible).toBe(false)
  stage.setDusk(false)
  stage.update(p.x, p.z, 1)
  expect(shader.uniforms.air.value.w).toBe(0)
  expect(shader.uniforms.air.value.z).toBe(1)
  expect(leaves.geometry.instanceCount).toBe(n)
  expect(Array.from(buffer.array.slice(0, n * stride))).toEqual(snapshot)
  const dispose = vi.fn()
  const owned = [leaves.geometry, leaves.material, pads.geometry, pads.material, leaves.material.map!]
  for (const resource of owned) resource.addEventListener('dispose', dispose)
  stage.dispose()
  stage.dispose()
  expect(parent.children).toHaveLength(0)
  expect(dispose).toHaveBeenCalledTimes(owned.length)
})
