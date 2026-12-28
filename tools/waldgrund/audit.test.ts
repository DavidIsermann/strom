import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { InstancedBufferGeometry, Mesh } from 'three'
import { expect, it } from 'vitest'
import { sections, spans } from '../../src/havel-course'
import { fallback } from '../../src/havel-terrain/fallback'
import { decode, sampler } from '../../src/havel-terrain/field'
import { fitRoad } from '../../src/havel-terrain/road'
import { refine } from '../../src/havel-terrain/lod'
import { roadWidth } from '../../src/havelweg/profile'
import { createWaldgrund } from '../../src/waldgrund'
import { clearance } from '../../src/waldgrund/clearance'
import { scatter, stride, stripLength } from '../../src/waldgrund/scatter'
import { arms } from '../../src/waldsaum/sites'
import { rows } from '../../src/waldsaum/tracks'
import { circuits } from '../../src/world/course'
import { offset, clamp, type XYZ } from '../../src/world/path'

const dir = process.env.WALDGRUND_ASSETS ?? process.env.STROM_ASSETS
const course = circuits.havel
const route = { points: course.points, distances: course.distances, sections, spans }
const profile = roadWidth(sections, spans)

function segment(x: number, z: number, a: XYZ, b: XYZ) {
  const dx = b.x - a.x,
    dz = b.z - a.z
  const u = x - a.x,
    v = z - a.z
  const t = clamp((u * dx + v * dz) / (dx * dx + dz * dz || 1), 0, 1)
  return (u - dx * t) ** 2 + (v - dz * t) ** 2
}

it.skipIf(!dir).each(['dgm', 'base'])(
  'checks the complete swept footprints against the Berlin mesh (%s)',
  async (mode) => {
    const field =
      mode === 'base'
        ? fallback(route)
        : await decode(
            new Response(readFileSync(join(dir!, 'havel-terrain/grunewald-v1.bin'))).body!.pipeThrough(
              new DecompressionStream('gzip'),
            ),
          )
    fitRoad(field, route)
    refine(field)
    const ground = sampler(field)
    const clear = clearance(course, [])
    // Match the drawn cross sections down to the toe at the foot of the
    // skirt. Check the right-side camera envelope independently.
    const road = course.distances.map((s) => {
      const p = course.at(s, 3.8),
        w = profile(s)
      return [
        offset(p, w.left - w.shoulder - 0.012),
        offset(p, w.right + w.shoulder + 0.012),
        offset(p, 2.65),
      ]
    })
    const paths = arms.map((arm) => {
      const runs = rows(course, ground, arm)
      return { s: arm[1], edges: [runs.map((row) => row[0]), runs.map((row) => row.at(-1)!)] }
    })

    let k = 0,
      count = 0,
      minRoad = Infinity,
      minPath = Infinity,
      anchor = 0,
      wet = Infinity
    for (let s = stripLength / 2; s < course.length; s += stripLength) {
      const data = scatter(course, s, ground, clear)
      if (!data.length) continue
      while (course.distances[k + 1] < s) k++
      const near = paths.filter((path) => Math.abs(path.s - s) < 55)
      for (let i = 0; i < data.length; i += stride) {
        const x = data[i],
          y = data[i + 1],
          z = data[i + 2]
        const r = Math.hypot(data[i + 4], data[i + 5])
        const reach = r + 0.055 * data[i + 3]
        count++
        anchor = Math.max(anchor, Math.abs(y - ground(x, z)))
        wet = Math.min(wet, ground(x, z))
        let road2 = Infinity,
          path2 = Infinity
        for (let j = k - 6; j <= k + 6; j++) {
          for (let side = 0; side < 3; side++)
            road2 = Math.min(road2, segment(x, z, road[j][side], road[j + 1][side]))
        }
        for (const path of near)
          for (const edge of path.edges)
            for (let j = 1; j < edge.length; j++)
              path2 = Math.min(path2, segment(x, z, edge[j - 1], edge[j]))
        minRoad = Math.min(minRoad, Math.sqrt(road2) - reach)
        minPath = Math.min(minPath, Math.sqrt(path2) - reach)
      }
    }
    console.log(mode, { count, minRoad, minPath, anchor, wet })
    expect(count).toBeGreaterThan(600000)
    expect(minRoad).toBeGreaterThan(0)
    expect(minPath).toBeGreaterThan(0)
    expect(anchor).toBeLessThan(0.001)
    expect(wet).toBeGreaterThan(0.31)

    const stage = createWaldgrund(course, ground, [])
    const meshes = stage.root.children as Mesh<InstancedBufferGeometry>[]
    const maxima = meshes.map(() => 0)
    let peak = 0
    for (let s = 0; s < course.length; s += 2) {
      const p = course.position(s)
      stage.update(p.x, p.z, s / 8)
      let tris = 0
      for (let j = 0; j < meshes.length; j++) {
        const g = meshes[j].geometry
        maxima[j] = Math.max(maxima[j], g.instanceCount)
        tris += (g.instanceCount * g.index!.count) / 3
      }
      peak = Math.max(peak, tris)
    }
    console.log(mode, { maxima, peak })
    for (const [j, m] of meshes.entries())
      expect(maxima[j]).toBeLessThan(m.geometry.attributes.origin.count)
    expect(peak).toBeLessThan(50000)
    stage.dispose()
  },
  180000,
)
