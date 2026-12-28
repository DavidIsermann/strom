import { Group, Mesh, SkinnedMesh, Vector3, type Material } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { createMotion, groupSpeeds } from '../promenade-people/motion'
import { dress } from '../promenade-people/wardrobe'
import { circuits } from '../world/course'
import { horizontal } from '../world/path'
import { createParkLife } from './index'

const floor = (x: number, z: number) => 5 + 0.007 * x - 0.003 * z
for (const course of [circuits.city, circuits.north])
  describe(course.id, () => {
    it('keeps the couples together from departure through both turns and on a seek', () => {
      const park = createParkLife(course, floor)
      const paths = park.people.filter((p) => p.path)
      expect(park.people.length).toBe(course.id === 'north' ? 18 : 10)
      const speeds = groupSpeeds(
        paths,
        paths.map((p, i) => dress(p, i).speed),
      )
      for (let i = 0; i < paths.length; i += 2) {
        const a = createMotion(paths[i], speeds[i]),
          b = createMotion(paths[i + 1], speeds[i + 1])
        const end = a(0).trip!.duration
        expect(end).toBeGreaterThan(5)
        for (const t of [0, end * 0.5, end + 0.5, 1.5 * end, 2 * end + 1.71, 8600, 1.1]) {
          const u = a(t),
            v = b(t)
          expect(horizontal(u, v)).toBeCloseTo(Math.hypot(1.1, 0.34), 6)
          expect(u.heading).toBeCloseTo(v.heading, 6)
          expect(v.y).toBeCloseTo(floor(v.x, v.z), 6)
        }
      }
      park.dispose()
    })

    it('batches a vignette into one draw, drops details and releases shared resources once', () => {
      const park = createParkLife(course, floor)
      const meshes = park.root.children as Mesh[]
      expect(meshes).toHaveLength(course.id === 'north' ? 4 : 3)
      const group = new Group()
      group.add(park.root)
      const material = vi.spyOn(meshes[0].material as Material, 'dispose')
      const buffers = meshes.map((m) => vi.spyOn(m.geometry, 'dispose'))
      for (const mesh of meshes) {
        const { x, z } = mesh.position
        park.update(x, z, 0)
        expect(meshes.filter((m) => m.visible)).toEqual([mesh])
        expect(mesh.castShadow).toBe(true)
        expect(mesh.geometry.index!.count / 3).toBeLessThan(3500)
        park.update(x + 60, z, 2)
        expect(mesh.castShadow).toBe(false)
        if (!(mesh instanceof SkinnedMesh))
          expect(mesh.geometry.drawRange.count).toBeLessThan(mesh.geometry.index!.count)
      }
      park.update(0, 0, 500)
      expect(meshes.some((m) => m.visible)).toBe(false)
      park.dispose()
      park.dispose()
      park.update(0, 0, 0)
      expect(group.children).toHaveLength(0)
      expect(park.root.children).toHaveLength(0)
      for (const buffer of buffers) expect(buffer).toHaveBeenCalledOnce()
      expect(material).toHaveBeenCalledOnce()
    })
  })

it('poses the dog from absolute scene time and keeps it grounded inside the reserved radius', () => {
  const park = createParkLife(circuits.city, () => 5)
  const dog = park.root.children.find((m): m is SkinnedMesh => m instanceof SkinnedMesh)!
  const { x, z } = dog.position
  const pose = (t: number) => {
    park.update(x, z, t)
    dog.updateMatrixWorld(true)
    return dog.skeleton.bones.flatMap((b) => b.matrixWorld.toArray())
  }
  const first = pose(8)
  expect(pose(2)).not.toEqual(first)
  park.update(0, 0, 22)
  expect(pose(8)).toEqual(first)
  const v = new Vector3()
  let reach = 0,
    depth = 0
  for (let i = 0; i <= 60; i++) {
    pose(i * 0.19)
    for (let k = 0; k < dog.geometry.attributes.position.count; k++) {
      dog.getVertexPosition(k, v)
      reach = Math.max(reach, Math.hypot(v.x, v.z))
      depth = Math.min(depth, v.y)
    }
  }
  expect(reach).toBeLessThan(1.45)
  expect(depth).toBeGreaterThan(-0.003)
  const dispose = vi.spyOn(dog.skeleton, 'dispose')
  park.dispose()
  expect(dispose).toHaveBeenCalledOnce()
})

it('leaves the long circuit alone', () => {
  const park = createParkLife(circuits.long, () => {
    throw Error('unused')
  })
  expect(park.people).toEqual([])
  expect(park.root.children).toEqual([])
  park.dispose()
})
