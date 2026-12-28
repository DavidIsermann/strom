import { describe, expect, it, vi } from 'vitest'
import type { Mesh } from 'three'
import { createKaiserufer, plantKaiserufer } from '../../src/kaiserufer'
import { cecilien, ring, riverFinish } from '../../src/kaiserufer/fronts'
import { streetTrees } from '../../src/kaiserufer/planting'
import { bend, dyke, friedrich, wilhelm } from '../../src/kaiserufer/streets'
import buildings from '../../src/city/rhine.json'
import { prepareSite, readRoofs } from '../../src/city/site'
import { circuits } from '../../src/world/course'
import type { Stage } from '../../src/world/renderer'

const ground = () => 7

describe('Kaiserufer', () => {
  it('pins every front to real City roof edges on both courses', () => {
    const rows = buildings.filter(([x, z]) => riverFinish(x, z))
    expect(rows).toHaveLength(49)
    const points = rows.flatMap((row) => readRoofs(row).flatMap((roof) => roof.outside))
    for (const course of [circuits.city, circuits.north]) {
      const prepare = prepareSite(course.geography)
      for (const row of rows) expect(prepare(row[0], row[1], readRoofs(row))).not.toBeNull()
    }
    for (const site of [...ring, ...cecilien]) {
      expect(riverFinish(...site.anchor)).toBeDefined()
      expect(site.entrance).toBeLessThan(site.axes)
      for (const [x, z] of [site.a, site.b]) {
        // An edge may span the adjoining annex. Allow one decimetre
        // rounding step on each coordinate in the LoD2 data.
        expect(points.some((p) => Math.hypot(p.x - x, p.z - z) < 0.15)).toBe(true)
      }
    }
    expect(riverFinish(-535, -213)).toBeUndefined()
    const projection = circuits.north.project(circuits.city.position(6652))
    expect(projection.separation).toBeLessThan(0.02)
    expect(projection.distance).toBeCloseTo(10728, 0)
  })

  it('reserves the street and keeps conservative tree envelopes clear of both courses', () => {
    const keep = { x: 170, y: 3, z: -81, height: 9, kind: 'plane' as const }
    const streets = [bend, dyke, friedrich, wilhelm]
    const onAsphalt = streets.map((s) => ({ ...keep, ...s.position(s.length * 0.5) }))
    const result = plantKaiserufer([keep, ...onAsphalt], ground)
    const trees = streetTrees(ground)
    expect(result).toEqual([keep, ...trees])
    for (const tree of trees) {
      for (const course of [circuits.city, circuits.north]) {
        expect(course.project(tree).separation - 0.67 * tree.height).toBeGreaterThan(3.1)
      }
    }
  })

  it('shares materials, reduces index counts by distance and releases the batches once', () => {
    const stage = createKaiserufer(circuits.city, ground) satisfies Stage
    const tiles = stage.root.children as Mesh[]
    expect(tiles.length).toBeLessThanOrEqual(16)
    expect(new Set(tiles.map((m) => m.material)).size).toBe(1)
    expect(new Set(tiles.map((m) => m.customDepthMaterial)).size).toBe(1)
    expect(stage.lamps.length).toBeGreaterThan(0)
    const first = tiles[0],
      box = first.geometry.boundingBox!
    const freed = vi.fn()
    first.geometry.addEventListener('dispose', freed)
    function count(m: number) {
      stage.update(box.max.x + m, box.max.z)
      return first.visible ? first.geometry.drawRange.count : 0
    }
    const totals = tiles.map((m) => m.geometry.index!.count / 3)
    expect(totals.reduce((a, b) => a + b, 0)).toBeLessThan(95000)
    expect(count(0)).toEqual(first.geometry.index!.count)
    expect(first.castShadow).toBe(true)
    stage.setDusk(true)
    expect(count(120)).toBeLessThan(first.geometry.index!.count)
    expect(first.castShadow).toBe(false)
    expect(count(120)).toBeGreaterThan(count(310))
    expect(count(310)).toBeGreaterThan(0)
    expect(count(550)).toBe(0)
    stage.setDusk(false)
    stage.dispose()
    stage.dispose()
    expect(freed).toHaveBeenCalledTimes(1)
    expect(stage.root.children).toHaveLength(0)
  }, 30000)
})
