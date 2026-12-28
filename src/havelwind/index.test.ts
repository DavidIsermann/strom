import { Mesh, Points, Scene, ShaderMaterial } from 'three'
import { expect, it, vi } from 'vitest'
import type { Circuit } from '../world/course'
import { Path } from '../world/path'
import { createHavelwind } from './index'
import { harbours, lanes } from './layout'
import { passage } from './navigation'

const course = new Path([
  { x: 664, z: 120, y: 17 },
  { x: -2482, z: -1917, y: 2.9 },
]) as Circuit

it('follows tangent turns with no teleport, including at the period boundary', () => {
  for (const lane of lanes) {
    const route = passage(lane)
    const speed = lane[6]
    let delta = 0,
      turn = 0,
      error = 0
    for (let t = -0.125; t < route.period; t += 0.25) {
      const p = route.at(t),
        q = route.at(t + 0.25),
        r = route.at(t + route.period)
      delta = Math.max(delta, Math.hypot(p.x - q.x, p.z - q.z))
      turn = Math.max(turn, Math.hypot(p.dx - q.dx, p.dz - q.dz))
      error = Math.max(error, Math.abs(1 - Math.hypot(p.dx, p.dz)), Math.hypot(r.x - p.x, r.z - p.z))
    }
    expect(delta).toBeLessThanOrEqual(0.25 * speed + 1e-8)
    expect(turn).toBeLessThan(0.04)
    expect(error).toBeLessThan(1e-8)
  }
})

it('stops at both Lindwerder jetties before reversing and rejects an obstructed crossing', () => {
  const route = passage(lanes.find((l) => l[0] === 'ferry')!)
  const island = route.period / 2
  expect(route.at(0)).toEqual(route.at(31))
  expect(route.at(island).x).toBeCloseTo(-3889)
  expect(route.at(island + 31).z).toBeCloseTo(2476)
  expect(route.at(70).x).toBeCloseTo(route.at(route.period - 70 + 32).x)
  expect(route.navigable((x) => (Math.abs(x + 3810) < 2 ? 1 : -0.42))).toBe(false)
})

it('produces no boats or lights for a dry or incomplete survey', () => {
  for (const y of [2, NaN]) {
    const stage = createHavelwind(course, () => y)
    expect(stage.root.children).toHaveLength(0)
    stage.setDusk(true)
    stage.update(-2482, -1917, 37)
    expect(stage.root.visible).toBe(false)
    expect(stage.reflectionLights.length).toBe(0)
    stage.dispose()
  }
})

it('batches docks, shortens index ranges at distance and releases all GPU resources', () => {
  const stage = createHavelwind(course, () => -0.42)
  const scene = new Scene()
  scene.add(stage.root)
  expect(stage.root.visible).toBe(false)
  expect(stage.root.children).toHaveLength(harbours.length + lanes.length + 2)
  const harbour = stage.root.getObjectByName('Am Bootshaus') as Mesh
  stage.update(-2482, -1917, 10)
  expect(harbour.visible).toBe(true)
  expect(harbour.geometry.drawRange.count).toBe(harbour.geometry.index!.count)
  stage.update(-2330, -1845, 10)
  expect(harbour.visible).toBe(true)
  expect(harbour.geometry.drawRange.count).toBeLessThan(harbour.geometry.index!.count)
  stage.setDusk(true)
  const resources = new Set()
  const dispose = vi.fn()
  for (const m of stage.root.children) {
    if (!(m instanceof Mesh || m instanceof Points)) throw Error(m.name)
    for (const resource of [m.geometry, m.material, m.material.uniforms?.grainMap?.value]) {
      if (!resource || resources.has(resource)) continue
      resources.add(resource)
      resource.addEventListener('dispose', dispose)
    }
  }
  stage.dispose()
  expect(stage.root.children).toHaveLength(0)
  expect(scene.children).toHaveLength(0)
  expect(dispose).toHaveBeenCalledTimes(resources.size)
  expect(stage.reflectionLights.every((v) => v === 0)).toBe(true)
})

it('keeps lights, wake and rowing stroke synchronised across time jumps and dusk changes', () => {
  const stage = createHavelwind(course, () => -0.42)
  const lights = stage.reflectionLights
  stage.update(-4330, 3720, 0)
  expect(lights.every((v) => v === 0)).toBe(true)
  stage.setDusk(true)
  const ship = stage.root.getObjectByName('Havelrundfahrt') as Mesh
  const wake = stage.root.getObjectByName('Fahrwasser') as Mesh
  expect(wake.visible).toBe(true)
  expect((wake.material as ShaderMaterial).uniforms.hullLength.value).toBe(34)
  expect(wake.position.x).toEqual(ship.position.x)
  expect(wake.rotation.y).toEqual(ship.rotation.y)
  const initial = lights.slice()
  expect(initial.some((v) => v > 0)).toBe(true)
  stage.update(-4330, 3720, 13)
  expect(lights).not.toEqual(initial)
  stage.update(-4330, 3720, 0)
  expect(lights).toEqual(initial)
  expect(stage.reflectionLights).toBe(lights)
  stage.update(-3700, 2250, 14)
  const skiff = stage.root.getObjectByName('Einer') as Mesh
  const oars = skiff.geometry.attributes.position
  const stroke = oars.array.slice()
  stage.update(-3700, 2250, 14.4)
  expect(oars.array).not.toEqual(stroke)
  stage.update(-3700, 2250, 14)
  expect(oars.array).toEqual(stroke)
  stage.setDusk(false)
  expect(lights.every((v) => v === 0)).toBe(true)
  stage.setDusk(true)
  stage.update(664, 120, 3600)
  expect(lights.every((v) => v === 0)).toBe(true)
  stage.dispose()
})

it('fits every moving mesh and the complete wake into the radii used by the water survey', () => {
  const stage = createHavelwind(course, () => -1)
  const radii: Record<string, number> = {
    Havelrundfahrt: 19,
    Jollenkreuzer: 7,
    Einer: 5,
    'Inselfähre Lindwerder': 5,
    Fahrwasser: 85,
  }
  for (const hull of stage.root.children) {
    if (!(hull instanceof Mesh) || !(hull.name in radii)) continue
    const p = hull.geometry.attributes.position
    let extent = 0
    for (let i = 0; i < p.count; i++) {
      // Include maximum roll and pitch, also at the masthead.
      const lean = hull.name === 'Jollenkreuzer' ? 0.096 : 0.005
      const x = Math.abs(p.getX(i)),
        y = Math.abs(p.getY(i)),
        z = Math.abs(p.getZ(i))
      extent = Math.max(extent, Math.hypot(x + y * lean, z + 0.002 * (y + lean * x)))
    }
    expect(extent, hull.name).toBeLessThan(radii[hull.name])
  }
  stage.dispose()
})
