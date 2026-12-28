import { Group, Mesh, type BufferAttribute, type BufferGeometry, type Material } from 'three'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { passages } from '../../tools/clearance/passages'
import { circuits } from '../world/course'
import { createFields } from './index'
import { Kind } from './material'

const course = circuits.long
const stage = createFields(course, () => 6)
const batches = stage.root.children.filter(
  (node): node is Mesh<BufferGeometry, Material> => node instanceof Mesh,
)
afterAll(() => stage.dispose())

function move(at: number) {
  const p = course.at(at)
  stage.update(p.x, p.z, at / 7)
  return batches.map((m) => (m.visible ? m.geometry.drawRange.count : 0))
}

describe('Ackerbogen', () => {
  it('does not sample terrain or create geometry on another route', () => {
    for (const c of [circuits.city, circuits.north]) {
      const other = createFields(c, () => {
        throw new Error('unexpected ground sample')
      })
      other.update(-6256, -13741, 0)
      expect(other.root.visible).toBe(false)
      expect(other.root.children).toHaveLength(0)
      other.dispose()
    }
  })
  it('leaves 3.35 m either side of the entire loop free including unselected detail', () => {
    expect(passages(course, { left: 3.35, right: 3.35, floor: -15, height: 15 })(stage.root)).toEqual([])
  })
  it('contains finite buffers with local draw ranges, also after jumping backwards', () => {
    expect(batches).toHaveLength(5)
    let bytes = 0
    for (const { geometry } of batches) {
      for (const attr of Object.values(geometry.attributes)) {
        bytes += attr.array.byteLength
        expect(attr.array.every(Number.isFinite)).toBe(true)
      }
      bytes += geometry.index!.array.byteLength
      expect(geometry.index!.array.every((i) => i < geometry.attributes.position.count)).toBe(true)
    }
    expect(bytes).toBeLessThan(12 * 1024 * 1024)
    let peak = 0
    for (let s = 18900; s < 24500; s += 2) {
      const triangles = move(s).reduce((a, b) => a + b) / 3
      peak = Math.max(peak, triangles)
    }
    expect(peak).toBeLessThan(64000)
    const here = move(20202)
    expect(here.every((n) => n > 0)).toBe(true)
    expect(move(0).every((n) => n === 0)).toBe(true)
    expect(stage.root.visible).toBe(false)
    expect(move(20202)).toEqual(here)
    expect(move(22180)).not.toEqual(here)
  })
  it('never connects a flower to the meadow surface between it and the next stem', () => {
    const { geometry } = batches[2]
    const indices = geometry.index!.array
    const type = (i: number) => Math.min(Kind.Meadow, geometry.getAttribute('grain').getZ(indices[i]))
    let mixed = 0
    for (let i = 0; i < indices.length; i += 3)
      if (type(i) !== type(i + 1) || type(i) !== type(i + 2)) mixed++
    expect(mixed).toBe(0)
  })
  it('replays each paddock exactly after pauses, invisible frames and backward cuts', () => {
    const solids = batches[0]
    const { position, normal, grain } = solids.geometry.attributes as Record<string, BufferAttribute>
    const visit = (metres: number, time: number) => {
      const { x, z } = course.at(metres)
      stage.update(x, z, time)
    }
    for (const metres of [20243, 22228]) {
      position.clearUpdateRanges()
      normal.clearUpdateRanges()
      visit(metres, 3721.125)
      expect(solids.castShadow && solids.receiveShadow).toBe(true)
      expect(solids.customDepthMaterial).toBeDefined()
      expect(position.updateRanges).toHaveLength(1)
      expect(normal.updateRanges).toEqual(position.updateRanges)
      const { start, count } = position.updateRanges[0]
      expect(count * (position.array.BYTES_PER_ELEMENT + normal.array.BYTES_PER_ELEMENT)).toBeLessThan(
        24 * 1024,
      )
      const frame = (a: BufferAttribute) => a.array.slice(start, start + count)
      const points = frame(position),
        normals = frame(normal)
      const version = position.version
      visit(metres + 1, 3721.125)
      visit(0, 9000)
      expect(position.version).toBe(version)
      visit(metres, 8.5)
      expect(frame(position).some((n, i) => n !== points[i])).toBe(true)
      expect(frame(normal).some((n, i) => n !== normals[i])).toBe(true)
      for (let i = start / 3; i < (start + count) / 3; i++)
        if (grain.getZ(i) !== Kind.Coat) throw Error('Upload includes a bale or tree')
      visit(metres === 20243 ? 22228 : 20243, 11)
      visit(metres, 3721.125)
      expect(position.updateRanges).toHaveLength(1)
      expect(frame(position).every((n, i) => n === points[i])).toBe(true)
      expect(frame(normal).every((n, i) => n === normals[i])).toBe(true)
    }
  })
  it('disposes of all geometry, materials and shared textures exactly once', () => {
    const stage = createFields(course, () => 6)
    const batches = stage.root.children as Mesh<BufferGeometry, Material>[]
    const parent = new Group()
    parent.add(stage.root)
    const calls = batches.map((m) => vi.spyOn(m.geometry, 'dispose'))
    const materials = batches.map((m) => vi.spyOn(m.material, 'dispose'))
    const depth = batches.slice(0, 2).map((m) => vi.spyOn(m.customDepthMaterial!, 'dispose'))
    const textures = batches.slice(0, 2).map((m) => {
      if (!('map' in m.material) || !m.material.map) throw Error('missing map')
      return vi.spyOn(m.material.map as { dispose(): void }, 'dispose')
    })
    stage.dispose()
    stage.dispose()
    expect(parent.children).toHaveLength(0)
    expect(stage.root.children).toHaveLength(0)
    for (const spy of [...calls, ...materials, ...textures, ...depth]) expect(spy).toHaveBeenCalledOnce()
  })
})
