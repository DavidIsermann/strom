import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import type { InstancedBufferGeometry, Mesh } from 'three'
import { describe, expect, it } from 'vitest'
import { approach } from '../../src/handelshafen/entrance'
import { createHafenferne } from '../../src/hafenferne'
import { type Crown, edge, type Ground } from '../../src/hafenferne/data'
import { decodeField, groundSampler } from '../../src/terrain/field'
import { north, rhine } from '../../src/terrain/grid'
import { circuits } from '../../src/world/course'
import { type Deck, decks, walkway } from './decks'

const assets = process.env.STROM_ASSETS
const laps = ['city', 'north'] as const
type Lap = (typeof laps)[number]

// The same limits as in build.py.
const clearance = 1
const depth = 1

/** Distance in plan, 0 inside. */
function gap({ ring }: Deck, x: number, z: number) {
  let inside = false
  let least = Infinity
  ring.forEach(([bx, bz], i) => {
    const [ax, az] = ring.at(i - 1)!
    const [dx, dz] = [bx - ax, bz - az]
    if (az > z !== bz > z && x < ax + (dx * (z - az)) / dz) inside = !inside
    const f = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    least = Math.min(least, Math.hypot(x - ax - f * dx, z - az - f * dz))
  })
  return inside ? 0 : least
}

/** Crowns whose trunk stands on a deck or reaches through it. */
const standing = (crowns: Crown[], list: Deck[]) =>
  crowns.flatMap(({ x, y, z, height }) => {
    const deck = list.find((d) => gap(d, x, z) < clearance && y + height > d.y - depth)
    return deck ? [`${deck.name}: ${x}, ${z}`] : []
  })

/** Crowns as drawn. Their quads turn in the shader, so `passages` cannot see them. */
function drawn(id: Lap, ground: Ground): Crown[] {
  const stage = createHafenferne(circuits[id], ground)
  const trees = stage.root.children[1] as Mesh<InstancedBufferGeometry>
  const { site, crown } = trees.geometry.attributes
  const crowns = Array.from({ length: site.count }, (_, i) => ({
    x: site.getX(i),
    y: site.getY(i),
    z: site.getZ(i),
    height: crown.getX(i),
    width: crown.getY(i),
  }))
  stage.dispose()
  return crowns
}

function surveyed(id: Lap): Ground {
  const grid = id === 'city' ? rhine : north
  const { heights } = decodeField(gunzipSync(readFileSync(join(assets!, 'terrain', grid.file))), grid)
  return groundSampler(heights, grid)
}

const all = (id: Lap) => [...decks, ...walkway('east ramp', approach(circuits[id]))]
// At least as high as the wood beside the bridge, so no crown hides below a deck.
const flat: Ground = (x) => (x < edge ? 0 : 9)

describe('footbridges at the harbour and the trees of the Lausward', () => {
  it('recognises the bridge that the survey took for trees', () => {
    const bridge = [
      { x: -961, y: 4.24, z: 1288, height: 12, width: 14 },
      { x: -985, y: 5.76, z: 1294, height: 9, width: 10 },
      { x: -1037, y: 7.32, z: 1296, height: 7, width: 8 },
    ]
    expect(standing(bridge, decks)).toEqual([
      'west platform: -961, 1288',
      'west ramp: -985, 1294',
      'west ramp: -1037, 1296',
    ])
    // Low growth may stay under the bridge, and a tree beside the railing as well.
    expect(standing([{ ...bridge[1], height: 5 }], decks)).toEqual([])
    expect(standing([{ ...bridge[1], z: 1297 }], decks)).toEqual([])
  })

  it.each(laps)('keeps every trunk off the decks, %s', (id) => {
    expect(standing(drawn(id, flat), all(id))).toEqual([])
  })

  it.skipIf(!assets).each(laps)('keeps them free on the surveyed terrain as well, %s', (id) => {
    expect(standing(drawn(id, surveyed(id)), all(id))).toEqual([])
  })

  it.each(laps)('keeps the surveyed trees beside the western ramp, %s', (id) => {
    const ramp = decks.filter(({ name }) => name.startsWith('west'))
    const near = drawn(id, flat).filter(({ x, z }) => ramp.some((d) => gap(d, x, z) < 10))
    const found = near.map(({ x, z, height, width }) => [x, z, height, width])
    expect(found.sort((a, b) => a[0] - b[0] || a[1] - b[1])).toEqual([
      [-1056, 1303, 11, 11],
      [-1053, 1284, 14, 17],
      [-1045, 1299, 10, 12],
      [-1026, 1285, 17, 19],
      [-1022, 1300, 11, 13],
      [-1009, 1304, 13, 15],
      [-996, 1286, 12, 14],
      [-977, 1285, 8, 9],
      [-977, 1298, 12, 12],
      [-964, 1274, 12, 12],
    ])
  })
})
