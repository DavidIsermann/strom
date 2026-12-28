import { readFileSync } from 'node:fs'
import { InstancedMesh, Mesh, Raycaster, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { createAVUS } from '../../src/avus'
import {
  alignment,
  fall,
  lane,
  lateral,
  length,
  level,
  point,
  spacing,
  station,
} from '../../src/avus/alignment'
import { sections, spans } from '../../src/havel-course'
import { decode, sampler } from '../../src/havel-terrain/field'
import { fallback } from '../../src/havel-terrain/fallback'
import { fitRoad } from '../../src/havel-terrain/road'
import { refine } from '../../src/havel-terrain/lod'
import { circuits } from '../../src/world/course'
import { mix } from '../../src/world/path'
import { passages } from '../clearance/passages'

const pack = process.env.AVUS_DGM
const course = circuits.havel
const grid = { points: course.points, distances: course.distances, sections, spans }

it.skipIf(!pack)(
  'prüft Trasse, Sicht und freien Fahrraum auf DGM1 und Basismodell',
  async () => {
    const inspect = passages(course, { left: 4.5, right: 4.5, floor: -5, height: 10 })
    for (const name of ['DGM1', 'Basis']) {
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
      const rows = alignment(ground)
      expect(rows[0].y).toBeCloseTo(20.165, 3)
      const stage = createAVUS(course, ground)
      try {
        // The paving at Großer Stern lies flush beside the lane, see stern.test.ts.
        const conflicts = inspect(stage.root, (m) => m.name !== 'Großer Stern · Platz')
        const road = stage.root.children.filter((m) => /^AVUS · \d+$/.test(m.name))
        expect(road.length).toBeGreaterThan(20)
        const unobstructed = (from: Vector3, to: Vector3) => {
          const ray = new Raycaster(from, to.clone().sub(from).normalize(), 0, from.distanceTo(to))
          return ray.intersectObjects(road, false).length === 0
        }
        let samples = 0,
          calls = 0,
          faces = 0,
          min = Infinity,
          where = 0,
          max = -Infinity,
          covered = 0,
          clear = 0,
          highestGrade = 0
        const views: number[] = []
        for (let u = 0; u < length; u++) {
          const i = Math.floor(u / spacing)
          const a = rows[i],
            c = rows[i + 1],
            k = (u - a.u) / spacing
          const v = mix(a.mid, c.mid, k),
            y = mix(a.y, c.y, k)
          highestGrade = Math.max(highestGrade, Math.abs(a.y - c.y) / spacing)
          for (const sign of [-1, 1]) {
            for (const d of [0.5, 1.5, 2.5]) {
              if (d === 2.5 && u >= (sign > 0 ? 1968 : 1974)) continue
              const r = mix(a.inside, c.inside, k) + 0.35 + lane * d
              for (const tyre of [-0.9, 0, 0.9]) {
                samples++
                const w = sign * r + tyre
                const height = y - Math.abs(w) * fall - level(ground, u, v + w)
                if (height < min) {
                  min = height
                  where = u
                }
                if (height < 0) covered++
                max = Math.max(max, height)
              }
            }
          }
        }
        // Eye at cockpit height. Sight lines to the near traffic lane
        // 58 m ahead fit inside the chase camera at both review stations.
        for (let s = 396; s <= 6580; s += 2) {
          const p = course.at(s)
          stage.update(p.x, p.z, s / 7)
          let active = 0,
            triangles = 0
          for (const m of stage.root.children) {
            if (!(m instanceof Mesh) || !m.visible) continue
            active++
            const count = Math.min(m.geometry.index!.count, m.geometry.drawRange.count)
            triangles += (count / 3) * (m instanceof InstancedMesh ? m.count : 1)
          }
          calls = Math.max(calls, active)
          faces = Math.max(faces, triangles)
          const u = station(p.x, p.z)
          const v = lateral(p.x, p.z)
          const row = rows[Math.round((u + 58) / spacing)]
          const r = row.inside + 0.35 + lane * 1.5
          const dest = point(row.u, row.mid + r, row.y - r * fall + 1.4)
          let margin = Infinity
          for (let j = 1; j < 100; j++) {
            const t = j / 100
            const x = mix(p.x, dest[0], t),
              z = mix(p.z, dest[2], t)
            margin = Math.min(margin, mix(p.y + 1.57, dest[1], t) - ground(x, z))
          }
          if (margin > 0) clear++
          if (s === 882 || s === 4300) {
            views.push(margin)
            expect(v - row.mid - row.edge).toBeGreaterThan(10)
            // Check the 3D guardrails, posts and roadside structures too.
            expect(unobstructed(new Vector3(p.x, p.y + 1.57, p.z), new Vector3(...dest))).toBe(true)
          }
        }
        // The Fischerhüttenweg cut stays open across the full width of
        // the A115 in DGM1. The coarser terrain fills the far exit.
        const path = (v: number) => new Vector3(...point(4488.3 + (v + 20.7) * 0.018, v, 23))
        expect(unobstructed(path(-7), path(-42))).toBe(name === 'DGM1')
        console.log(name, {
          samples,
          calls,
          faces,
          min,
          where,
          max,
          covered,
          highestGrade,
          clear,
          views,
          conflicts,
        })
        expect(calls).toBeLessThanOrEqual(10)
        expect(faces).toBeLessThan(32000)
        expect(conflicts).toEqual([])
        expect(clear).toBeGreaterThan(2300)
        expect(Math.min(...views)).toBeGreaterThan(0.1)
        expect(highestGrade).toBeLessThan(0.04)
        expect(min).toBeGreaterThan(0.01)
      } finally {
        stage.dispose()
      }
    }
  },
  180000,
)
