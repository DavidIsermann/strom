// Optional, independent verification against the full resampled north loop.
import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { Texture } from 'three'
import { northPlan, type Options } from '../../src/nordgruen/plan'
import { renderTrees } from '../../src/nordgruen/render'
import { Path } from '../../src/world/path'

vi.mock('../../src/trees/atlas', async (original) => ({
  ...(await original<typeof import('../../src/trees/atlas')>()),
  paintAtlas: () => new Texture(),
}))

const path = process.env.NORDGRUEN_COURSE
const groves = process.env.NORDGRUEN_GROVES

it.skipIf(!path)(
  'keeps every stem clear of the actual course, views and bridge axes',
  async () => {
    const options = JSON.parse(readFileSync(path!, 'utf8')) as Options
    const loop = new Path(options.route)
    const axes = options.bridges.map((b) => new Path(b.points, false))
    vi.stubGlobal('fetch', async () => new Response(groves ? readFileSync(groves, 'utf8') : ''))
    const plants = await northPlan(options, () => 6, []).finally(() => vi.unstubAllGlobals())
    expect(plants.length).toBeGreaterThan(groves ? 7000 : 3000)
    expect(new Set(plants.map(({ x, z }) => x + ':' + z)).size).toBe(plants.length)

    let minimum = Infinity
    for (const plant of plants) {
      const { distance, separation } = loop.project(plant)
      const raised = options.spans.some((span) => distance >= span.from && distance <= span.to)
      minimum = Math.min(minimum, separation)
      if (separation <= (raised ? 12 : 4.7)) throw new Error('Road collision at ' + distance)
      if (axes.some((axis) => axis.project(plant).separation <= 14))
        throw new Error('Bridge collision at ' + distance)
    }
    // Sample moving views. The abutment bend is particularly important at Uerdingen.
    for (const [from, to, x, z] of [
      [1350, 1960, -2525, -3444],
      [4050, 4540, -4431, -5296],
      [30600, 31264, -4431, -5296],
      [14100, 14880, -6327, -11553],
      [15050, 15900, -6432, -12097],
      [16500, 17900, -7664, -13398],
      [25608, 26000, -2190, -10144],
      [28060, 28440, -2657, -7743],
    ]) {
      for (let d = from; d <= to; d += 12) {
        const view = new Path([loop.position(d), { x, z, y: 0 }], false)
        if (plants.some((p) => view.project(p).separation < 10))
          throw new Error('Obstructed view at ' + d)
      }
    }

    const trees = renderTrees(plants)
    let peak = 0,
      calls = 0,
      triangles = 0
    for (const { x, z } of options.route) {
      trees.update(x, z, 0)
      let submitted = 0,
        passes = 0,
        faces = 0
      for (const obj of trees.root.children) {
        if (!obj.visible) continue
        const mesh = obj as import('three').InstancedMesh
        submitted += mesh.count
        const count = mesh.castShadow ? 2 : 1
        passes += count
        faces += (mesh.geometry.index!.count / 3) * mesh.count * count
      }
      peak = Math.max(peak, submitted)
      calls = Math.max(calls, passes)
      triangles = Math.max(triangles, faces)
    }
    trees.dispose()
    console.info({ plants: plants.length, minimum, peak, calls, triangles })
    expect(peak).toBeLessThan(2500)
    expect(calls).toBeLessThanOrEqual(16)
    expect(triangles).toBeLessThan(110000)
  },
  30000,
)
