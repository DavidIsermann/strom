import { readFileSync, writeFileSync } from 'node:fs'
import type { Mesh } from 'three'
import { describe, expect, it } from 'vitest'
import { createAVUS } from '../../src/avus'
import { paving } from '../../src/avus/stern'
import { covers, parked } from '../../src/avus/stern-survey'
import { sections, spans } from '../../src/havel-course'
import { fallback } from '../../src/havel-terrain/fallback'
import { decode, sampler } from '../../src/havel-terrain/field'
import { refine } from '../../src/havel-terrain/lod'
import { fitRoad } from '../../src/havel-terrain/road'
import { planHavelPeople } from '../../src/havelmenschen/plan'
import { arms } from '../../src/waldsaum/sites'
import { rows } from '../../src/waldsaum/tracks'
import { circuits } from '../../src/world/course'
import { offset } from '../../src/world/path'
import { rideCamera, type CameraView } from '../../src/world/rideCamera'
import { passages } from '../clearance/passages'
import { Raster, plan, shade } from './raster'

const pack = process.env.AVUS_DGM
const sketches = process.env.STERN_SKETCH
const course = circuits.havel
const grid = { points: course.points, distances: course.distances, sections, spans }

describe.skipIf(!pack).each(['DGM1', 'Basis'])('Großer Stern auf %s', (name) => {
  it('sitzt auf dem Gelände, lässt Rad und Kamera frei und ist vom Rad aus zu sehen', async () => {
    const field =
      name === 'Basis'
        ? fallback(grid)
        : await decode(
            new Response(new Uint8Array(readFileSync(pack!))).body!.pipeThrough(
              new DecompressionStream('gzip'),
            ),
          )
    fitRoad(field, grid)
    refine(field)
    const ground = sampler(field)
    const stage = createAVUS(course, ground)
    try {
      const height = paving(course, ground)
      const mesh = (part: string) => stage.root.children.find((m) => m.name.endsWith(part)) as Mesh
      const floor = mesh('Platz'),
        cars = mesh('Parkende Wagen')

      // Dense samples of the drawn triangles, not only of their corners.
      const samples = plan(floor, 0.5).filter(({ x, z }) => covers(x, z))
      let buried = 0,
        gap = Infinity,
        lift = 0,
        steep = 0
      for (const { x, y, z } of samples) {
        const d = y - ground(x, z)
        if (d < 0) buried++
        gap = Math.min(gap, d)
        lift = Math.max(lift, d)
        steep = Math.max(steep, Math.abs(height(x + 0.5, z) - height(x - 0.5, z)))
      }

      // The whole stage is checked against the same corridor in
      // terrain.test.ts. The paving itself passes below the pedals.
      const inspect = passages(course, { left: 4.5, right: 4.5, floor: 0.06, height: 10 })
      const conflicts = [...inspect(floor), ...inspect(cars)]

      // The side paths of Waldsaum dip below the paving where both overlap.
      let above = 0
      for (const arm of arms.filter((a) => a[1] > 2660 && a[1] < 2780))
        for (const row of rows(course, ground, arm))
          for (const p of row) {
            const y = covers(p.x, p.z) ? height(p.x, p.z) : Infinity
            if (y > ground(p.x, p.z) && p.y > y - 0.01) above++
          }
      const feet = planHavelPeople(course, ground).people.filter((p) => covers(p.x, p.z)).length

      // Share of the picture behind terrain, embankments and the lane.
      const solids = (stage.root.children as Mesh[]).filter((m) => {
        if (!/^AVUS · \d+$/.test(m.name)) return false
        const { center, radius } = m.geometry.boundingSphere!
        return Math.hypot(center.x + 945, center.z - 2285) < radius + 160
      })
      const frame = (s: number, view: CameraView, w: number, h: number, square = true) => {
        const shot = new Raster(w, h, rideCamera(course, s, view, true))
        const tile = (p: [number, number][], id: number, rgb: number[]) => {
          const q = p.map(([x, z]) => ({ x, y: ground(x, z), z }))
          for (const t of [
            [q[0], q[1], q[2]],
            [q[0], q[2], q[3]],
          ])
            shot.triangle(
              t,
              id,
              rgb.map((v) => v * shade(t)),
            )
        }
        for (let x = -1065; x < -825; x += 3)
          for (let z = 2165; z < 2405; z += 3)
            tile(
              [
                [x, z],
                [x + 3, z],
                [x + 3, z + 3],
                [x, z + 3],
              ],
              1,
              [0.14, 0.16, 0.07],
            )
        for (let q = 2600; q < 2800; q += 4) {
          const [a, b] = [course.at(q), course.at(q + 4)]
          const [l, r, n, m] = [offset(a, -3.15), offset(a, 1.65), offset(b, 1.65), offset(b, -3.15)]
          shot.triangle([l, r, n], 2, [0.09, 0.09, 0.09])
          shot.triangle([l, n, m], 2, [0.09, 0.09, 0.09])
        }
        for (const m of solids) shot.mesh(m, 3)
        if (square) {
          shot.mesh(floor, 4)
          shot.mesh(cars, 5)
        }
        return shot
      }
      const views: Record<string, number[]> = {}
      for (const view of ['chase', 'cockpit'] as const)
        views[view] = [2660, 2680, 2700].map(
          (s) => Math.round(1000 * frame(s, view, 128, 72).share(4, 5)) / 10,
        )
      // Optional flat-shaded sketch for a look at masses, e.g. STERN_SKETCH=/tmp
      if (sketches)
        for (const s of [2655, 2672, 2688]) {
          const { rgb, width, height: h, id } = frame(s, 'chase', 800, 450)
          const pixels = Uint8Array.from(rgb, (v, i) =>
            id[Math.floor(i / 3)] ? 255 * Math.min(1, v * 1.7) ** (1 / 2.2) : [178, 199, 217][i % 3],
          )
          writeFileSync(
            `${sketches}/stern-${name}-${s}.ppm`,
            Buffer.concat([Buffer.from(`P6 ${width} ${h} 255\n`), pixels]),
          )
        }

      const triangles = [floor, cars].map((m) => m.geometry.index!.count / 3)
      console.log(name, {
        samples: samples.length,
        buried,
        gap,
        lift,
        steep,
        above,
        feet,
        triangles,
        views,
        conflicts,
      })
      expect(conflicts).toEqual([])
      // In the fallback relief a path surfaces only where its bank begins.
      expect(above).toBeLessThan(name === 'DGM1' ? 1 : 20)
      expect(feet).toBe(0)
      expect(triangles[0]).toBeLessThan(5500)
      expect(triangles[1]).toBeLessThan(2600)
      if (name === 'DGM1') {
        expect(buried).toBe(0)
        expect(lift).toBeLessThan(0.6)
        expect(steep).toBeLessThan(0.24)
        // Every car stands upright in its place in the row.
        const tops = plan(cars, 0.25)
        for (const { x, z } of parked) {
          const roof = Math.max(
            ...tops.filter((p) => Math.hypot(p.x - x, p.z - z) < 0.3).map((p) => p.y),
          )
          expect(roof - height(x, z)).toBeGreaterThan(1.3)
          expect(roof - height(x, z)).toBeLessThan(2.4)
        }
        for (const share of [...views.chase.slice(1), ...views.cockpit.slice(1)])
          expect(share).toBeGreaterThan(8)
      } else expect(triangles[1]).toBeLessThan(100)
    } finally {
      stage.dispose()
    }
  }, 60000)
})
