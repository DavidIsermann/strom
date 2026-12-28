import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { type BufferGeometry, type InstancedBufferGeometry, type Mesh, Texture } from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createHafenferne } from '../../src/hafenferne'
import { beacon, stations } from '../../src/hafenmund/groyne'
import { decodeField, groundSampler } from '../../src/terrain/field'
import { north, rhine } from '../../src/terrain/grid'
import { circuits } from '../../src/world/course'
import { rideCamera } from '../../src/world/rideCamera'
import { riverside } from '../handelshafen/scene'

vi.mock('../../src/trees/atlas', async (original) => ({
  ...(await original<typeof import('../../src/trees/atlas')>()),
  paintAtlas: () => new Texture(),
}))

const assets = process.env.STROM_ASSETS
const laps = ['city', 'north'] as const

describe.skipIf(!assets)('Lausward on the surveyed terrain of both city laps', () => {
  const [city, lap] = laps.map((id) => {
    if (!assets) return { crowns: [], triangles: 0 }
    const grid = id === 'city' ? rhine : north
    const { heights } = decodeField(gunzipSync(readFileSync(join(assets, 'terrain', grid.file))), grid)
    const stage = createHafenferne(circuits[id], groundSampler(heights, grid))
    const [land, trees] = stage.root.children as [Mesh<BufferGeometry>, Mesh<InstancedBufferGeometry>]
    const { site, crown } = trees.geometry.attributes
    const crowns = Array.from({ length: site.count }, (_, i) => ({
      x: site.getX(i),
      y: site.getY(i),
      z: site.getZ(i),
      height: crown.getX(i),
      width: crown.getY(i),
    }))
    stage.dispose()
    return { crowns, triangles: land.geometry.index!.count / 3 + 2 * crowns.length }
  })

  it('shows the same trees at the same height on the mole', () => {
    const near = [city, lap].map(({ crowns }) => crowns.filter(({ x }) => x > -1500))
    expect(near[0].length).toBeGreaterThan(50)
    expect(near[1]).toHaveLength(near[0].length)
    near[1].forEach((tree, i) => {
      expect({ ...tree, y: 0 }).toEqual({ ...near[0][i], y: 0 })
      expect(Math.abs(tree.y - near[0][i].y)).toBeLessThan(0.05)
    })
    // West of the harbour terrain, the coarse relief and the wider terrain differ at the shore.
    expect(Math.abs(lap.crowns.length - city.crowns.length)).toBeLessThan(5)
    expect(lap.triangles).toBeLessThan(city.triangles)
    console.info({
      crowns: [city.crowns.length, lap.crowns.length],
      near: near[0].length,
      triangles: [city.triangles, lap.triangles],
    })
  })

  it.each(laps)('leaves the groyne and its beacon open to the rider, %s', (id) => {
    const { crowns } = id === 'city' ? city : lap
    for (const { x, z, width } of crowns)
      for (const p of [beacon, ...stations])
        expect(Math.hypot(x - p.x, z - p.z)).toBeGreaterThan(width / 2)
    for (const s of [1255, 1405, 1430]) {
      const { eye } = rideCamera(circuits[id], s, 'chase')
      const [dx, dz] = [beacon.x - eye.x, beacon.z - eye.z]
      const far = Math.hypot(dx, dz)
      const hiding = crowns.filter(({ x, z, width }) => {
        const along = ((x - eye.x) * dx + (z - eye.z) * dz) / far
        const beside = Math.abs((x - eye.x) * dz - (z - eye.z) * dx) / far
        return along > 0 && along < far && beside < width / 2
      })
      expect(hiding).toEqual([])
    }
  })
})

describe('Lausward without the surveyed terrain', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it.each(laps)(
    'is part of the complete scene once, %s',
    async (id) => {
      const stages = await riverside(circuits[id], null)
      const own = stages.filter(({ root }) => root.name === 'Hafenferne')
      expect(own).toHaveLength(1)
      expect(own[0].root.children.map(({ visible }) => visible)).toEqual([true, true])
      for (const stage of stages) stage.dispose()
    },
    60000,
  )
})
