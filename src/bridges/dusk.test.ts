import { describe, expect, it } from 'vitest'
import {
  DataTexture,
  Group,
  InstancedMesh,
  Light,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  Points,
  Vector3,
} from 'three'
import { createNorthBridges } from '../nordbruecken'
import { circuits } from '../world/course'
import { createBridges } from './index'
import { bridgeDusk } from './dusk'
import { Batch } from './geometry'

function extras(root: Group) {
  const result: (Points | LineSegments)[] = []
  root.traverseVisible((m) => {
    if (m instanceof Points || m instanceof LineSegments) result.push(m)
  })
  return result
}

describe('bridge dusk', () => {
  for (const id of ['city', 'long'] as const) {
    it(`keeps ${id} lenses on the model, restores materials and releases the shared atlas once`, () => {
      const course = circuits[id]
      const stage =
        id === 'city' ? createBridges(course.geography) : createNorthBridges(course.geography, () => 4)
      const day = new Map<Mesh, MeshStandardMaterial>()
      stage.root.traverse((m) => {
        if (m instanceof Mesh) {
          expect(m.geometry.hasAttribute('uv2')).toBe(false)
          day.set(m, m.material)
        }
      })
      stage.setDusk(false)
      expect(extras(stage.root)).toHaveLength(0)
      stage.setDusk(true)
      stage.setDusk(true)
      const points: Points[] = []
      const resources = new Set<{ addEventListener(type: 'dispose', listener: () => void): void }>()
      const night = new Set<MeshStandardMaterial>()
      const glass: Vector3[] = []
      stage.root.traverse((m) => {
        expect(m).not.toBeInstanceOf(Light)
        if (m instanceof Points || m instanceof LineSegments) {
          expect(m.castShadow).toBe(false)
          expect(m.material.depthWrite).toBe(false)
          expect(m.material.depthTest).toBe(true)
          resources.add(m.material)
          resources.add(m.geometry)
          if (m instanceof Points) points.push(m)
        }
        if (!(m instanceof Mesh) || !m.material.emissiveMap) return
        night.add(m.material)
        const { position, uv2 } = m.geometry.attributes
        expect(uv2.count).toBe(position.count)
        if (m instanceof InstancedMesh) return
        const map = m.material.emissiveMap as DataTexture
        const { data, width, height } = map.image
        if (!data) throw Error('Missing light atlas')
        for (let i = 0; i < position.count; i++) {
          const u = Math.floor(uv2.getX(i) * width)
          const v = Math.floor(uv2.getY(i) * map.repeat.y * height)
          const off = (v * width + u) * 4
          if (data[off] > 230 && data[off + 1] > 130)
            glass.push(new Vector3().fromBufferAttribute(position, i))
        }
      })
      const heads = stage.lampPositions
      expect(heads).toHaveLength(id === 'city' ? 224 : 22)
      // The centre of every glint must have a real glowing lens nearby, even
      // for curved spans, the sagging cables and the harbour's outer lanterns.
      const centres = points.flatMap(({ geometry }) => {
        const { kind, position } = geometry.attributes
        const lamps: Vector3[] = []
        for (let i = 0; i < kind.count; i++)
          if (kind.getX(i) === 0) lamps.push(new Vector3().fromBufferAttribute(position, i))
        return lamps
      })
      expect(centres).toHaveLength(heads.length)
      for (const p of heads) {
        expect(centres.some((v) => v.distanceToSquared(p) < 1e-5)).toBe(true)
        expect(glass.some((v) => v.distanceToSquared(p) < 0.4)).toBe(true)
      }
      expect(night.size).toBe(1)
      const [material] = night
      // Compilation runs before traffic enters range. Lazy vehicle setup on
      // the first frame would invalidate the program compiled for dusk.
      const car = stage.root.getObjectByName(id === 'city' ? 'Kompaktwagen' : 'Pkw') as InstancedMesh
      expect(car.material).toBe(material)
      const key = day.get(car)!.customProgramCacheKey()
      expect(material.customProgramCacheKey()).toBe(key)
      const version = material.version
      stage.update(0, 0, 10, 0)
      expect(material.version).toBe(version)
      resources.add(material)
      resources.add(material.emissiveMap!)
      for (const bridge of course.geography.bridges) {
        const { x, z } = bridge.points[0]
        stage.update(x, z, 0)
        // Uerdingen and the adjacent harbour are inside each other's culling range.
        expect(extras(stage.root)).toHaveLength(bridge.name === 'Flughafenbrücke' ? 1 : 2)
      }
      stage.setDusk(false)
      expect(extras(stage.root)).toHaveLength(0)
      for (const [mesh, original] of day) expect(mesh.material).toBe(original)
      stage.setDusk(true)
      for (const [mesh] of day)
        if (mesh.geometry.hasAttribute('uv2')) expect(mesh.material).toBe(material)
      let count = 0
      for (const resource of resources) resource.addEventListener('dispose', () => count++)
      stage.dispose()
      stage.dispose()
      stage.setDusk(true)
      expect(count).toBe(resources.size)
      expect(stage.root.children).toHaveLength(0)
    }, 15000)
  }

  it('projects a soft falloff onto the upper road face without lighting the underside', () => {
    const root = new Group()
    const day = new MeshStandardMaterial()
    const dusk = bridgeDusk(root, day)
    const fixtures = dusk.add(root, [new Vector3(0, 0, 0), new Vector3(120, 0, 0)])
    fixtures.lamp(new Vector3(40, 9, 0))
    const batch = new Batch()
    for (const x of [40, 50, 65]) {
      const a = new Vector3(x, 0, 0),
        b = new Vector3(x, 0, 1),
        c = new Vector3(x + 1, 0, 1),
        d = new Vector3(x + 1, 0, 0)
      batch.light.use(
        fixtures.road,
        () => {
          batch.quad(a, b, c, d, 0x555555)
          batch.quad(a, d, c, b, 0x555555)
        },
        true,
      )
    }
    const mesh = new Mesh(batch.geometry(), day)
    root.add(mesh)
    dusk.setDusk(true)
    const map = mesh.material.emissiveMap as DataTexture
    const { width, height, data } = map.image
    if (!data) throw Error('Missing light atlas')
    const uv = mesh.geometry.attributes.uv2
    const red = (i: number) =>
      data[4 * (Math.floor(uv.getX(i) * width) + Math.floor(uv.getY(i) * map.repeat.y * height) * width)]
    expect(red(0)).toBeGreaterThan(red(8))
    expect(red(8)).toBeGreaterThan(0)
    expect(red(16)).toBe(0)
    expect(red(4)).toBe(0)
    dusk.dispose()
    mesh.geometry.dispose()
    day.dispose()
  })
})
