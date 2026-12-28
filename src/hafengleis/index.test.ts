import { Group, Mesh, type BufferGeometry, type MeshStandardMaterial, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { circuits } from '../world/course'
import { passages } from '../../tools/clearance/passages'
import { createHarbourEdge } from './index'
import { Skin } from './surfaces'

const course = circuits.long
const grade = (x: number, z: number) => 8 + 0.002 * (x + 6800) - 0.001 * (z + 12500)
type Tile = Mesh<BufferGeometry, MeshStandardMaterial>

describe('Krefeld · Bataverstraße', () => {
  it('keeps the full width of the riding surface free, including the shoulders', () => {
    const edge = createHarbourEdge(course, grade)
    const sweep = passages(course, { left: 2, right: 2, floor: -20, height: 30 })
    expect(sweep(edge.root)).toEqual([])
    expect(edge.lamps!.every((p) => Number.isFinite(p.y) && p.y >= grade(p.x, p.z) + 4)).toBe(true)
    edge.dispose()
  }, 30000)
  it('covers the through road with complete, upward-facing triangles', () => {
    const edge = createHarbourEdge(course, grade)
    const a = new Vector3(),
      b = new Vector3(),
      c = new Vector3()
    let area = 0,
      invalid = 0,
      reversed = 0,
      atBridge = false
    const abutment = course.geography.bridges.find((b) => b.name === 'Rheinbrücke Uerdingen')!.points[0]
    for (const { geometry: g } of edge.root.children as Tile[]) {
      const { position, uv } = g.attributes,
        idx = g.index!
      for (let i = 0; i < idx.count; i += 3) {
        const j = idx.getX(i)
        a.fromBufferAttribute(position, j)
        b.fromBufferAttribute(position, idx.getX(i + 1)).sub(a)
        c.fromBufferAttribute(position, idx.getX(i + 2)).sub(a)
        const n = b.cross(c)
        if (!(n.lengthSq() > 1e-12)) invalid++
        if (Math.floor(uv.getX(j) * 4) === Skin.Road && uv.getY(j) > 0.75) {
          if (n.y <= 0) reversed++
          // Asphalt around the swing bridge is not part of the through road.
          if (Math.hypot(a.x + 7405, a.z + 12745) < 150) continue
          area += n.y / 2
          const end = idx.getX(i + 2)
          if (Math.hypot(position.getX(end) - abutment.x, position.getZ(end) - abutment.z) < 0.03) {
            atBridge = Math.abs(position.getY(end) - (abutment.y - 0.2)) < 0.04
          }
        }
      }
    }
    expect(invalid).toBe(0)
    expect(reversed).toBe(0)
    expect(atBridge).toBe(true)
    expect(area).toBeGreaterThan(19300)
    expect(area).toBeLessThan(20900)
    edge.dispose()
  })
  it('shares material and releases the meshes once, even after jumping out of the harbour', () => {
    const stage = createHarbourEdge(course, grade)
    const cells = stage.root.children as Tile[]
    const parent = new Group().add(stage.root)
    expect(stage.root.visible).toBe(false)
    const { material } = cells[0]
    expect(cells.every((m) => m.material === material)).toBe(true)
    const visible = new Map<Tile, Set<number>>(cells.map((m) => [m, new Set<number>()]))
    let peak = 0,
      tris = 0
    for (let s = 13500; s <= 18100; s += 4) {
      const { x, z } = course.position(s)
      stage.update(x, z, s / 7)
      let count = 0,
        total = 0
      for (const cell of cells) {
        const n = cell.geometry.drawRange.count
        if (cell.visible) {
          visible.get(cell)!.add(n)
          count++
          total += n / 3
        }
      }
      peak = Math.max(peak, count)
      tris = Math.max(tris, total)
    }
    expect(Array.from(visible.values()).some((counts) => counts.size === 3)).toBe(true)
    expect(peak).toBeLessThanOrEqual(9)
    expect(tris).toBeLessThan(42000)
    stage.update(0, 0, 0)
    expect(stage.root.visible).toBe(false)
    const m = vi.spyOn(material, 'dispose'),
      g = vi.spyOn(cells[0].geometry, 'dispose')
    stage.dispose()
    stage.dispose()
    expect(m).toHaveBeenCalledOnce()
    expect(g).toHaveBeenCalledOnce()
    expect(parent.children).toHaveLength(0)
    expect(stage.root.children).toHaveLength(0)
  })
  it('does not place industry on the city loops', () => {
    const stage = createHarbourEdge(circuits.north, grade)
    expect(stage.root.children).toHaveLength(0)
    stage.dispose()
  })
})
