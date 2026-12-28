import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { type Mesh, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { columns, decodeStrip, groundSampler, rows, strips } from '../../src/fernrelief/field'
import { createHedges } from '../../src/hecken'
import { gardenSpan, gates, riverSteps } from '../../src/hecken/gardens'
import * as geography from '../../src/long-course'
import { readTiles } from '../../src/nordstadt/tiles'
import { northPlan, readSites } from '../../src/nordgruen/plan'
import { circuits } from '../../src/world/course'
import { offset, Path } from '../../src/world/path'

const cache = process.env.STROM_ASSETS ?? process.env.NORTH_ASSETS
const course = circuits.long
const first = course.distances.findIndex((s) => s > 24290)
const stretch = new Path(geography.route.slice(first, first + 45), false)
function locate(x: number, z: number) {
  const { distance } = stretch.project({ x, z })
  const at = stretch.at(distance)
  return {
    s: course.distances[first] + distance,
    left: (x - at.x) * at.dz - (z - at.z) * at.dx,
  }
}
const near = (x: number, z: number) => x > -3375 && x < -3205 && z > -11430 && z < -11170

it.runIf(cache)(
  'fits the gardens between the lane, the surveyed houses and the trees',
  async () => {
    const tiles = Array.from({ length: strips }, (_, i) =>
      decodeStrip(gunzipSync(readFileSync(join(cache!, 'fernrelief', i + '.bin'))), i),
    ).flat()
    const ground = groundSampler({ tiles, width: columns, depth: rows })
    const packed = gunzipSync(readFileSync(join(cache!, 'nordstadt/stadt.bin')))
    const city = readTiles(new Uint8Array(packed).buffer, ground, () => true)

    // Frontage towards the river in half-metre bins, sampled along each edge.
    const front = new Map<number, number>()
    const bin = (s: number) => Math.floor(2 * s)
    for (const { geometry } of city.tiles) {
      const { position } = geometry.attributes
      const index = geometry.index!
      for (let i = 0; i < index.count; i++) {
        const a = index.getX(i),
          b = index.getX(i % 3 === 2 ? i - 2 : i + 1)
        if (!near(position.getX(a), position.getZ(a))) continue
        for (let k = 0; k <= 40; k++) {
          const t = k / 40
          const { s, left } = locate(
            position.getX(a) * (1 - t) + position.getX(b) * t,
            position.getZ(a) * (1 - t) + position.getZ(b) * t,
          )
          if (left > 0 && left < (front.get(bin(s)) ?? Infinity)) front.set(bin(s), left)
        }
      }
    }
    expect(front.size).toBeGreaterThan(100)

    const stage = createHedges(geography, ground)
    try {
      const point = new Vector3()
      let tightest = Infinity,
        floating = 0
      const feet = new Map<number, number>()
      for (const { geometry } of stage.root.children as Mesh[]) {
        const { position } = geometry.attributes
        for (let i = 0; i < position.count; i++) {
          point.fromBufferAttribute(position, i)
          if (!near(point.x, point.z)) continue
          const { s, left } = locate(point.x, point.z)
          if (left < 0 || s > gardenSpan.to + 1) continue
          // Terraces return 25 cm into the facade so that no slit remains.
          tightest = Math.min(tightest, (front.get(bin(s)) ?? Infinity) - left)
          const above = point.y - ground(point.x, point.z)
          floating = Math.max(floating, above)
          const key = Math.floor(s) * 100 + Math.floor(left)
          feet.set(key, Math.min(feet.get(key) ?? Infinity, above))
        }
      }
      console.info('Gärten', { tightest, tallest: floating, cells: feet.size })
      expect(tightest).toBeGreaterThan(-0.35)
      expect(floating).toBeLessThan(4)
      // Copings, crowns and trimmed tops overhang one cell. Their foot is next to it.
      const hovering = [...feet.keys()].filter((key) => {
        for (let ds = -2; ds <= 2; ds++)
          for (let dl = -1; dl <= 1; dl++) if ((feet.get(key + 100 * ds + dl) ?? 9) < 0.1) return false
        return true
      })
      expect(hovering).toEqual([])
    } finally {
      stage.dispose()
    }

    // The steps really climb the bank and lie between the two houses.
    const rise = [riverSteps.near, riverSteps.far].map((d) => {
      const p = offset(course.at(riverSteps.at), -d)
      return ground(p.x, p.z)
    })
    expect(rise[1] - rise[0]).toBeGreaterThan(4)

    // Trees keep their places. None stands on the steps, a gate or a hedge.
    const groves = readSites(readFileSync(join(cache!, 'nordgruen/groves.csv'), 'utf8'))
    const local = await northPlan(geography, ground, [])
    for (const { x, z } of [...groves, ...local]) {
      if (!near(x, z)) continue
      const { s, left } = locate(x, z)
      if (left < 0 || left > 14) continue
      expect(s < gardenSpan.from - 2 || s > gardenSpan.to + 2, `tree at ${s.toFixed(1)} m`).toBe(true)
      for (const at of [riverSteps.at, ...gates]) expect(Math.abs(s - at)).toBeGreaterThan(3)
    }
  },
  60000,
)
