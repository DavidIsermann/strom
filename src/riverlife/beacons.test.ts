import { Group, Light, Mesh, Points, type Material, type WebGLRenderer } from 'three'
import { expect, it, vi } from 'vitest'
import { circuits } from '../world/course'
import { green, red, runningLights, white } from './beacons'
import type { Vec } from './geometry'
import { createRiverLife } from './index'

it('separates port, starboard and stern sectors relative to the moving bow', () => {
  const hull = new Group()
  hull.position.set(13, 0, 43)
  hull.rotation.y = Math.PI / 2
  function bearing(dx: number, dz: number) {
    const lights: { x: number; y: number; z: number; colour: Vec }[] = []
    runningLights(
      (x, y, z, colour, _range, gain) => {
        if (gain) lights.push({ x, y, z, colour })
      },
      hull,
      13 + dx,
      43 + dz,
      hull.rotation.y,
      'freight',
    )
    return lights
  }
  expect(bearing(0, -100).map((p) => p.colour)).toEqual([white, red])
  expect(bearing(0, 100).map((p) => p.colour)).toEqual([white, green])
  expect(bearing(100, 0).map((p) => p.colour)).toEqual(expect.arrayContaining([white, red, green]))
  expect(bearing(-100, 0)).toEqual([{ x: 13 - 54.24, y: 3.93, z: expect.closeTo(43), colour: white }])
  expect(bearing(-30, -100).map((p) => p.colour)).toEqual([white, red])
  expect(bearing(-60, -100).map((p) => p.colour)).toEqual([white])
})

it('shares a single buffer with the water and replays the same passage after a seek or a mode change', () => {
  const stage = createRiverLife(circuits.city.geography)
  const { root, update, reflectionLights: buffer, setDusk } = stage
  const mesh = root.getObjectByName('Anleger') as Mesh
  const material = mesh.material as Material
  const compile = () => {
    const shader = {
      vertexShader: '#include <project_vertex>',
      fragmentShader: '#include <opaque_fragment>',
      uniforms: {} as Record<string, { value: boolean }>,
    }
    material.onBeforeCompile(shader as Parameters<Material['onBeforeCompile']>[0], {} as WebGLRenderer)
    return shader.uniforms.marineDusk
  }
  const uniform = compile()
  expect(uniform.value).toBe(false)
  const { x, z } = circuits.city.at(7830)
  const t = 24 + 7830 / 7
  update(x, z, t)
  expect(buffer.every((v) => v === 0)).toBe(true)
  setDusk(true)
  const lamps = root.children.find((c) => c instanceof Points) as Points
  expect(lamps.castShadow).toBe(false)
  expect(lamps.geometry.attributes.position.array).toBe(buffer)
  expect(compile()).toBe(uniform)
  expect(uniform.value).toBe(true)
  const snapshot = buffer.slice()
  expect(snapshot.every(Number.isFinite)).toBe(true)
  expect(snapshot.some((v) => v > 0)).toBe(true)
  update(x, z, t + 3)
  expect(buffer).not.toEqual(snapshot)
  update(x, z, t)
  expect(buffer).toEqual(snapshot)
  setDusk(false)
  expect(uniform.value).toBe(false)
  expect(buffer.every((v) => v === 0)).toBe(true)
  setDusk(true)
  setDusk(true)
  expect(root.children.filter((c) => c instanceof Points)).toEqual([lamps])
  expect(buffer).toEqual(snapshot)
  root.traverse((obj) => expect(obj).not.toBeInstanceOf(Light))
  update(12000, 12000, t)
  expect(lamps.visible).toBe(false)
  expect(buffer.every((v) => v === 0)).toBe(true)
  const release = vi.fn()
  lamps.geometry.addEventListener('dispose', release)
  const pointsMaterial = lamps.material as Material
  pointsMaterial.addEventListener('dispose', release)
  stage.dispose()
  expect(release).toHaveBeenCalledTimes(2)
})
