import { type Mesh, Texture } from 'three'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { approach } from '../../src/handelshafen/entrance'
import { entrance, interpolate, living, stations, west, type Vec } from '../../src/handelshafen/survey'
import { circuits } from '../../src/world/course'
import { Path } from '../../src/world/path'
import type { Stage } from '../../src/world/renderer'
import type { CameraView } from '../../src/world/rideCamera'
import { passages } from '../clearance/passages'
import { draw, frame, look } from './raster'
import { riverside } from './scene'

vi.mock('../../src/trees/atlas', async (original) => ({
  ...(await original<typeof import('../../src/trees/atlas')>()),
  paintAtlas: () => new Texture(),
}))

const assets = process.env.STROM_ASSETS
const course = circuits.city
const trees = 'Rhein – vegetation'
const point = ([x, y, z]: Vec) => ({ x, y, z })

describe.skipIf(!assets)('footbridges in the complete scene', () => {
  let all: Stage[] = []
  let stages: Stage[]
  let stage: Stage
  beforeAll(async () => {
    all = await riverside(course, assets!)
    const bridges = all.filter(({ root }) => root.name === 'Handelshafen')
    expect(bridges).toHaveLength(1)
    stage = bridges[0]
    stages = all.filter((s) => s !== stage)
  }, 60000)
  afterAll(() => {
    for (const s of all) s.dispose()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  /** Pixels of both bridges in 960 x 540: alone, behind the scene, behind its trees as well. */
  function pixels(s: number, view: CameraView) {
    const p = course.at(s)
    for (const part of [stage, ...stages]) part.update(p.x, p.z, 0, s)
    const project = look(course, s, view)
    const f = frame()
    draw(f, project, stage.root, (mesh: Mesh) => mesh.name === 'Handelshafen · Brücken')
    // The inner harbour lies south of every part of the entrance bridge.
    const inner = f.south
    const count = () => {
      const seen = { entrance: 0, living: 0 }
      f.owner.forEach((o, i) => {
        if (o === 0) seen[inner[i] > 1500 ? 'living' : 'entrance']++
      })
      return seen
    }
    const alone = count()
    for (const part of stages) if (part.root.name !== trees) draw(f, project, part.root)
    const bare = count()
    for (const part of stages) if (part.root.name === trees) draw(f, project, part.root)
    return { alone, bare, leafy: count() }
  }

  it.each([
    [1150, 150, 60],
    [1250, 350, 150],
    [1350, 1500, 200],
    [1400, 5000, 250],
    [1450, 25000, 300],
    [1500, 4000, 400],
    [1520, 0, 700],
  ])('shows both bridges at %i m', (s, entranceLeast, livingLeast) => {
    for (const view of ['chase', 'wide', 'cockpit'] as const) {
      const { alone, bare, leafy } = pixels(s, view)
      console.info(
        `${s} m ${view}: entrance ${alone.entrance}/${bare.entrance}/${leafy.entrance}, ` +
          `living ${alone.living}/${bare.living}/${leafy.living}`,
      )
      if (view !== 'chase') continue
      expect(leafy.entrance).toBeGreaterThanOrEqual(entranceLeast)
      expect(bare.living).toBeGreaterThan(livingLeast)
    }
  })

  // The crowns of the Lausward turn in their shader and stay invisible to `passages`.
  // tools/hafenferne/decks.test.ts checks them on both city laps.
  it('has nothing else on either deck', () => {
    const { axis, centre, deck } = entrance
    const span = Array.from({ length: 19 }, (_, i) =>
      point(axis.at(2 + 5.5 * i, centre, deck(2 + 5.5 * i))),
    )
    const inner = Array.from({ length: 22 }, (_, i) =>
      point(living.axis.at(8 + 6 * i, living.centre, interpolate(living.deck, 8 + 6 * i))),
    )
    const lines = { east: approach(course), span, west: stations(west), living: inner }
    const touched: string[] = []
    for (const [name, points] of Object.entries(lines)) {
      const side = name === 'living' ? 5.6 : name === 'span' ? 1.9 : 1.25
      const within = (free: number) =>
        passages(new Path(points, false), { left: free, right: free, floor: 0.12, height: 2 })
      const inside = within(side)
      // Leaves of the plane beside the eastern ramp brush its railing. The walkway stays free.
      const walkway = within(0.8)
      for (const p of [points[0], points[points.length >> 1], points[points.length - 1]])
        for (const part of stages) {
          part.update(p.x, p.z, 0, course.project(p).distance)
          for (const hit of (part.root.name === trees ? walkway : inside)(part.root))
            touched.push(`${name}: ${part.root.name} / ${hit.name} @ ${hit.metres.map(Math.round)}`)
        }
    }
    expect(touched).toEqual([])
  })
})
