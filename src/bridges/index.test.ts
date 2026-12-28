import { describe, expect, it } from 'vitest'
import { InstancedMesh, Matrix4, Mesh, Raycaster, Vector3 } from 'three'
import { bridgeRailMask, createBridges } from './index'
import { Alignment, type Bridge } from './alignment'

const point = (x: number, z: number, y = 18) => ({ x, y, z })
const north: Bridge = {
  name: 'Theodor-Heuss-Brücke',
  points: [point(0, 0), point(510, 0), point(1020, 0)],
  pylons: [450, 710].flatMap((x) => [point(x, 8.85), point(x, -8.85)]),
}
const crossing = Array.from({ length: 15 }, (_, i) => point(171, 28 - i * 4, 5))
const ride = Array.from({ length: 230 }, (_, i) => point(4 * i, 11.55))
const route = [...crossing, point(-4, 11.55), ...ride, point(920, 11.55, 14)]

describe('bridge alignment and scene', () => {
  it('distinguishes the lower route from a later deck crossing, even at the west abutment', () => {
    const mask = bridgeRailMask({ route, bridges: [north] })
    expect(mask.length).toBe(route.length)
    expect(mask.slice(0, crossing.length + 1).some(Boolean)).toBe(false)
    expect(mask.slice(crossing.length + 1, -2).every(Boolean)).toBe(true)
    expect(mask.at(-1)).toBe(0)
    const a = new Alignment(north, route)
    expect(Math.abs(a.clearStation(171, 3) - 171)).toBeGreaterThan(6)
  })

  it('follows the north edge when heading west on the Knie', () => {
    const knee = { ...north, name: 'Rheinkniebrücke', pylons: [point(475, 15.5), point(475, -15.5)] }
    const west = ride.map((p) => point(1000 - p.x, -12.5))
    const mask = bridgeRailMask({ route: west, bridges: [knee] })
    expect(mask.slice(1, -2).every(Boolean)).toBe(true)
    expect(bridgeRailMask({ route: west, bridges: [north] }).some(Boolean)).toBe(false)
  })

  it('keeps the slab under the riding surface and the lower crossing unobstructed', () => {
    const scene = createBridges({ route, bridges: [north] })
    const meshes: Mesh[] = []
    scene.root.traverse((m) => {
      if (m instanceof Mesh) meshes.push(m)
    })
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
    for (const x of [342, 450, 535, 710, 818]) {
      for (const z of [9.56, 11.55, 13.54]) {
        ray.ray.origin.set(x, 21, z)
        expect(ray.intersectObjects(meshes, false)[0].point.y).toBeCloseTo(17.82, 2)
      }
    }
    ray.ray.direction.set(0, 0, -1)
    ray.ray.origin.set(171, 7, 30)
    expect(ray.intersectObjects(meshes, false)).toHaveLength(0)
    scene.update(450, 11.55, 0)
    const visible = () => meshes.filter((m) => m.visible).length
    const near = visible()
    scene.update(-2000, -2000, 1)
    expect(visible()).toBeLessThan(near)
    expect(visible()).toBeGreaterThan(0)
    let disposed = 0
    for (const mesh of meshes) mesh.geometry.addEventListener('dispose', () => disposed++)
    scene.dispose()
    expect(disposed).toBe(meshes.length)
    expect(scene.root.children.length).toBe(0)
  })
})

it('keeps animated cars in their lanes and repeats the tram pose for the same simulation time', () => {
  const central = { ...north, name: 'Oberkasseler Brücke', pylons: [point(360, 0)] }
  const scene = createBridges({ route: crossing, bridges: [central] })
  const train = scene.root.getObjectByName('Stadtbahn')
  if (!(train instanceof InstancedMesh)) throw new Error('Missing tram')
  const transform = new Matrix4()
  const pose = (t: number) => {
    scene.update(182, 0, t)
    expect(train.count).toBe(1)
    train.getMatrixAt(0, transform)
    return new Vector3().setFromMatrixPosition(transform)
  }
  const first = pose(0)
  expect(first.z).toBeCloseTo(3.22)
  expect(pose(1).x - first.x).toBeCloseTo(12.6)
  expect(pose(0)).toEqual(first)
  let count = 0
  scene.root.traverseVisible((mesh) => {
    if (!(mesh instanceof InstancedMesh) || mesh === train) return
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, transform)
      const z = Math.abs(transform.elements[14])
      expect(z).toBeGreaterThan(5)
      expect(z).toBeLessThan(12.2)
      count++
    }
  })
  expect(count).toBeGreaterThan(0)
  scene.dispose()
})
