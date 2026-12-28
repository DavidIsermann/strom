import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { type BufferGeometry, type Mesh, MeshBasicMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { createHafenmund } from '../../src/hafenmund'
import { beacon, rows } from '../../src/hafenmund/groyne'
import { banks, shape } from '../../src/hafenmund/profile'
import { decodeField, groundSampler } from '../../src/terrain/field'
import { north, rhine } from '../../src/terrain/grid'
import { buildMesh } from '../../src/terrain/mesh'
import { circuits } from '../../src/world/course'
import { look } from './sight'

const assets = process.env.STROM_ASSETS

// Each route has its own terrain package.
describe.skipIf(!assets).each([
  { id: 'city', grid: rhine },
  { id: 'north', grid: north },
] as const)('groyne on the Lausward, $id', ({ id, grid }) => {
  const course = circuits[id]
  const { heights } = assets
    ? decodeField(gunzipSync(readFileSync(join(assets, 'terrain', grid.file))), grid)
    : { heights: new Int16Array(grid.vertices) }
  const ground = groundSampler(heights, grid)
  const stage = createHafenmund(course, ground)
  const low = shape(banks[0], ground) === 'shelf'

  it.runIf(low)('leaves the beach without a gap and ends in deep water', () => {
    const all = rows(ground)
    const middle = all.map((row) => row[(row.length - 1) / 2])
    expect(middle[0].y).toBeLessThan(ground(middle[0].x, middle[0].z))
    middle.slice(1, -3).forEach((p) => {
      // Stones all the way: on the beach, across the model's shore and out to the head.
      expect(p.y).toBeGreaterThan(-0.3)
      expect(p.y).toBeGreaterThan(ground(p.x, p.z))
      expect(p.y).toBeLessThan(Math.max(0.4, ground(p.x, p.z) + 0.7))
    })
    const wet = middle.filter((p) => ground(p.x, p.z) < -1)
    expect(wet[0].z - wet[wet.length - 1].z).toBeGreaterThan(33)
    expect(ground(beacon.x, beacon.z)).toBeLessThan(-1)
  })

  it.runIf(low)('shows from the saddle until the harbour turn', () => {
    const terrain = buildMesh(
      heights,
      new MeshBasicMaterial(),
      grid,
      course.points as { x: number; y: number; z: number }[],
    )
    for (const [s, view, wide] of [
      [900, 'chase', 45],
      [1050, 'chase', 45],
      [1255, 'chase', 65],
      [1330, 'cockpit', 65],
      [1405, 'chase', 110],
      [1430, 'chase', 130],
    ] as const) {
      const columns = new Set<number>()
      const mast = new Set<number>()
      let samples = 0
      const seen = look(course, terrain, stage.root, s, view, { x: -1083, y: 0, z: 1215 })
      seen((layer, x, y, z, _, [column, row]) => {
        if (layer !== 'bank' || x < -1093 || x > -1073 || z > 1234) return
        if (y > 0.8) return void mast.add(row)
        samples++
        columns.add(column)
      })
      // Two samples per pixel in either direction.
      const [width, height] = [columns.size / 2, samples / columns.size / 2]
      console.info(
        `${id} ${s} m ${view}: ${width} px wide, ${height.toFixed(1)} px high, pole ${mast.size / 2} px`,
      )
      expect(width).toBeGreaterThan(wide)
      expect(height).toBeGreaterThan(0.6)
      // Farther away the pole is thinner than half a pixel.
      if (s >= 1255) expect(mast.size / 2).toBeGreaterThan(5)
      // An unbroken line, no crumbs that flicker.
      const span = Math.max(...columns) - Math.min(...columns) + 1
      expect(columns.size / span).toBeGreaterThan(0.95)
    }
  })

  it.runIf(low)('stays one draw call', () => {
    expect(stage.root.children).toHaveLength(1)
    const { geometry } = stage.root.children[0] as Mesh<BufferGeometry>
    console.info(`${id}: ${geometry.index!.count / 3} triangles`)
    expect(geometry.index!.count / 3).toBeLessThan(4600)
  })
})
