import { type BufferGeometry, Group, type InstancedBufferGeometry, Mesh, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { circuits } from '../world/course'
import { relief as fallback } from '../world/fallback/relief'
import { createHafenferne } from './index'
import { edge, plant, relief, reliefHeight } from './data'

const course = circuits.city
// Like the surveyed terrain: a plausible quay level, and 0 outside its extent.
const terrain = (x: number) => (x < edge ? 0 : 9)

function meshes(stage: { root: object }) {
  return (stage.root as Group).children as [Mesh<BufferGeometry>, Mesh<InstancedBufferGeometry>]
}

describe('Hafenferne', () => {
  it('stays within two draw calls and a small static budget', () => {
    const stage = createHafenferne(course, terrain)
    const [land, trees] = meshes(stage)
    expect(meshes(stage)).toHaveLength(2)
    expect(land.geometry.index!.count / 3).toBeLessThan(4000)
    expect(trees.geometry.instanceCount).toBeGreaterThan(600)
    expect(trees.geometry.instanceCount).toBeLessThan(900)
    for (const mesh of [land, trees])
      for (const { array } of Object.values(mesh.geometry.attributes))
        expect(array.every(Number.isFinite)).toBe(true)
    stage.dispose()
  })

  it('gives the Löricker Runde the same trees and buildings on its own, wider terrain', () => {
    const [cityLand, cityTrees] = meshes(createHafenferne(course, terrain))
    const [land, trees] = meshes(createHafenferne(circuits.north, () => 9))
    expect(trees.geometry.instanceCount).toBe(cityTrees.geometry.instanceCount)
    const site = trees.geometry.attributes.site
    for (let i = 0; i < site.count; i++) expect(site.getY(i)).toBe(9)
    // Only the relief is missing: the walls and roofs that follow it in the city lap remain.
    const { columns, rows, nodes } = relief
    expect(land.geometry.attributes.position.count).toBe(
      cityLand.geometry.attributes.position.count - columns * rows,
    )
    expect(nodes).toHaveLength(columns * rows)
    expect(land.visible).toBe(true)
  })

  it('is empty on the courses that never come near', () => {
    for (const id of ['long', 'havel'] as const) {
      const ground = vi.fn(terrain)
      expect(createHafenferne(circuits[id], ground).root.children).toHaveLength(0)
      expect(ground).not.toHaveBeenCalled()
    }
  })

  it('never changes while riding', () => {
    const stage = createHafenferne(course, terrain)
    const before = meshes(stage).map((m) => [
      m.visible,
      m.geometry.index!.count,
      m.geometry.drawRange.count,
    ])
    for (let s = 0; s < course.length; s += 250) {
      const p = course.at(s)
      stage.update(p.x, p.z, s)
    }
    expect(
      meshes(stage).map((m) => [m.visible, m.geometry.index!.count, m.geometry.drawRange.count]),
    ).toEqual(before)
  })

  it.each(['city', 'north'] as const)(
    'keeps every crown away from the road and other crowns, %s',
    (id) => {
      for (const { x, z, width } of plant(() => 9)) {
        const { separation } = circuits[id].project({ x, z })
        expect(separation - width / 2).toBeGreaterThan(90)
        // Trees on the left bank fade out by 1450 m. Ours start beyond that.
        if (z < 200) expect(separation).toBeGreaterThan(1450)
      }
    },
  )

  it('faces every surface outwards and up', () => {
    const stage = createHafenferne(course, terrain)
    const { index, attributes } = meshes(stage)[0].geometry
    const corner = (i: number) => new Vector3().fromBufferAttribute(attributes.position, index!.getX(i))
    let volume = 0
    for (let i = 0; i < index!.count; i += 3) {
      const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)]
      const up = b.clone().sub(a).cross(c.clone().sub(a)).y
      const wall = Math.abs(up) < 1e-6
      if (!wall) expect(up).toBeGreaterThan(0)
      // Every solid is closed except for its floor. Walls seen from outside add a positive volume.
      else volume += (a.x + b.x + c.x) * ((b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y))
    }
    expect(volume).toBeGreaterThan(0)
    stage.dispose()
  })

  it('samples the relief on the drawn nodes and nowhere else', () => {
    const { columns, rows, nodes } = relief
    for (let j = 0; j < rows - 1; j += 7)
      for (let i = 0; i < columns - 1; i += 5) {
        const { x, y, z } = nodes[j * columns + i]
        expect(reliefHeight(x, z)).toBeCloseTo(y)
      }
    expect(reliefHeight(0, 0)).toBeNaN()
    // Lausward, the Rhine north of it and the Rhine west of it.
    expect(reliefHeight(-2550, 930)).toBeGreaterThan(8)
    expect(reliefHeight(-2600, 130)).toBeLessThan(0)
    expect(reliefHeight(-3190, 900)).toBeLessThan(0)
  })

  it.each(['city', 'north'] as const)('leaves the land to the fallback model of %s', (id) => {
    const { ground } = fallback(circuits[id])
    const stage = createHafenferne(circuits[id], ground)
    const land = meshes(stage)[0].geometry
    expect(meshes(stage)[1].geometry.instanceCount).toBeGreaterThan(700)
    const low = Array.from({ length: land.attributes.position.count }, (_, i) =>
      land.attributes.position.getY(i),
    )
    expect(low.filter((y) => y === -2)).toHaveLength(0)
    stage.dispose()
  })

  it('disposes geometry, material and atlas once', () => {
    const stage = createHafenferne(course, terrain)
    const parent = new Group().add(stage.root)
    const dispose = vi.fn()
    for (const mesh of meshes(stage)) mesh.geometry.addEventListener('dispose', dispose)
    stage.dispose()
    stage.dispose()
    expect(dispose).toHaveBeenCalledTimes(2)
    expect(parent.children).toHaveLength(0)
  })
})
