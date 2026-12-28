import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { Vector3 } from 'three'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { groundFor } from '../../../tools/encounters/ground'
import { circuits } from '../../world/course'
import type { XYZ } from '../../world/path'
import { createTankstelle, parked } from '.'
import { coat } from './model'
import { along, bays, covers, edge, place, shafts, shop, slab } from './survey'

const course = circuits.havel
const assets = process.env.STROM_ASSETS ?? 'public'
const measured = existsSync(join(assets, 'havel-terrain/grunewald-v1.bin'))
type Face = { points: Vector3[]; kind: number; slot: number }

const height = ([a, b, c]: XYZ[], x: number, z: number) => {
  const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)
  if (Math.abs(area) < 1e-6) return -Infinity
  const v = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area
  const w = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area
  return v < -1e-4 || w < -1e-4 || v + w > 1.0001 ? -Infinity : a.y + v * (b.y - a.y) + w * (c.y - a.y)
}

for (const variant of ['base', 'dgm'])
  describe.skipIf(variant === 'dgm' && !measured)('Vorplatz und Fahrzeuge, ' + variant, () => {
    let ground: (x: number, z: number) => number, stage: ReturnType<typeof createTankstelle>
    let faces: Face[], paving: Face[]
    beforeAll(async () => {
      ground = await groundFor(course, variant === 'dgm' ? assets : '')
      stage = createTankstelle(course, ground)
      const { position, finish } = stage.mesh.geometry.attributes
      const index = stage.mesh.geometry.index!
      faces = Array.from({ length: index.count / 3 }, (_, i) => {
        const ids = [0, 1, 2].map((k) => index.getX(3 * i + k))
        return {
          points: ids.map((k) => new Vector3().fromBufferAttribute(position, k)),
          kind: finish.getX(ids[0]),
          slot: 3 * i,
        }
      })
      paving = faces.filter((f) => f.kind === coat.asphalt || f.kind === coat.slabs)
    }, 60000)
    afterAll(() => stage?.dispose())
    const surface = (x: number, z: number) => Math.max(...paving.map((f) => height(f.points, x, z)))

    it('puts every tyre on the concrete, in both levels of detail', () => {
      const { near, far } = stage.ranges
      for (const [start, count] of [near, far])
        for (const [u, v] of parked) {
          const c = place(shop, u, v)
          // Lowest point of each quarter of the car.
          const gaps = [Infinity, Infinity, Infinity, Infinity]
          for (const { points, kind, slot } of faces) {
            if (slot < start || slot >= start + count || kind === coat.slabs || kind === coat.asphalt)
              continue
            for (const p of points) {
              const [x, z] = [p.x - c.x, p.z - c.z]
              const a = x * shop.dx + z * shop.dz,
                b = z * shop.dx - x * shop.dz
              // The hose lies beside the car, the wheels are inside its outline.
              if (Math.abs(a) > 0.9 || Math.abs(b) > 2.2) continue
              const k = (a > 0 ? 1 : 0) + (b > 0 ? 2 : 0)
              gaps[k] = Math.min(gaps[k], p.y - surface(p.x, p.z))
            }
          }
          for (const gap of gaps) {
            expect(gap).toBeGreaterThan(-0.025)
            expect(gap).toBeLessThan(0.004)
          }
        }
    }, 30000)

    it('keeps the concrete below the roof closed and above the terrain', () => {
      let low = Infinity
      for (let u = slab.from + 0.2; u < slab.to; u += 0.8)
        for (let v = slab.near + 0.2; v < slab.far; v += 0.8) {
          const { x, z } = place(shop, u, v)
          low = Math.min(low, surface(x, z) - ground(x, z))
        }
      console.log(variant, 'Beton über Gelände ab', low.toFixed(3), 'm')
      expect(low).toBeGreaterThan(0.01)
    })

    it('lays lids and lines flat on the yard, behind the planted strip', () => {
      const lids = [...covers.map(([x, z]) => [x, z]), ...shafts]
      for (const [x, z] of lids) {
        const { distance, separation } = course.project({ x, z })
        expect(separation).toBeGreaterThan(along(edge, distance, 1) + 0.35)
      }
      let low = Infinity,
        high = 0,
        count = 0
      for (const { points, kind } of faces) {
        if (kind !== coat.plain) continue
        const n = points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])).normalize()
        const mid = points[0].clone().add(points[1]).add(points[2]).divideScalar(3)
        if (Math.abs(n.y) < 0.95) continue
        const [x, z] = [mid.x - shop.x, mid.z - shop.z]
        const u = x * shop.dx + z * shop.dz,
          v = z * shop.dx - x * shop.dz
        // Tyres have their own check, the islands are kerbs.
        if (parked.some((p) => Math.abs(u - p[0]) < 1 && Math.abs(v - p[1]) < 2.4)) continue
        if (v > 3 && v < 15.6 && bays.some((b) => Math.abs(u - b) < 0.65)) continue
        const gap = mid.y - surface(mid.x, mid.z)
        // Lids and paint are the only plain faces this close to the surface.
        if (Math.abs(gap) > 0.08) continue
        count++
        for (const p of [mid, ...points.map((p) => p.clone().lerp(mid, 0.1))])
          low = Math.min(low, p.y - surface(p.x, p.z))
        high = Math.max(high, gap)
      }
      console.log(variant, { low, high, count })
      expect(count).toBeGreaterThan(60)
      expect(low).toBeGreaterThan(0.004)
      expect(high).toBeLessThan(0.06)
    })

    it('switches one mesh between three ranges without drawing a car twice', () => {
      const { near, past, far } = stage.ranges
      const { geometry } = stage.mesh
      const at = (s: number) => {
        const p = course.position(s)
        stage.update(p.x, p.z)
        return [geometry.drawRange.start, geometry.drawRange.count]
      }
      expect(at(19200)).toEqual(far)
      expect(at(19350)).toEqual(near)
      expect(at(19445)).toEqual(past)
      console.log(variant, 'nah', near[1] / 3, 'vorbei', past[1] / 3, 'fern', far[1] / 3)
      // The leg from 19420 m sets the peak of the whole cutting. Before, it cost 6434.
      expect(past[1] / 3).toBeLessThan(6434)
      expect(far[1] / 3).toBeLessThan(5258)
      expect(near[0] + near[1]).toBe(geometry.index!.count)
      expect(near[0]).toBe(past[0])
      expect(far[0]).toBe(0)
    })
  })
