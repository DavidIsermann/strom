import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Mesh } from 'three'
import { describe, it, expect } from 'vitest'
import { columns, rows, strips, groundSampler, decodeStrip } from '../../src/fernrelief/field'
import { circuits } from '../../src/world/course'
import { Path, offset } from '../../src/world/path'
import { rideCamera } from '../../src/world/rideCamera'
import { relief } from '../../src/world/fallback/relief'
import { lanes } from '../../src/landwege/sites'
import { rows as laneRows, centre } from '../../src/landwege/tracks'
import { layout } from '../../src/north-walks/layout'
import { overlap } from '../landwege/overlap'
import { passages } from '../clearance/passages'
import { createFields } from '../../src/ackerbogen'

const course = circuits.long
const assets = process.env.STROM_ASSETS
function terrain() {
  const tiles = Array.from({ length: strips }, (_, i) =>
    decodeStrip(gunzipSync(readFileSync(join(assets!, 'fernrelief', i + '.bin'))), i),
  ).flat()
  return groundSampler({ tiles, width: columns, depth: rows })
}

describe.runIf(assets)('Ackerbogen · Standortprüfung', () => {
  it.each(['fernrelief', 'fallback'])(
    'prüft %s gegen Gelände, Wege, Baubestand und Kameras',
    (mode) => {
      const ground = mode === 'fernrelief' ? terrain() : relief(course).ground
      const start = process.cpuUsage()
      const t = performance.now()
      const stage = createFields(course, ground)
      const built = performance.now() - t
      const cpu = process.cpuUsage(start)
      try {
        const meshes = stage.root.children as Mesh[]
        let bytes = 0,
          triangles = 0,
          peak = 0,
          shadowPeak = 0,
          active = 0,
          sum = 0,
          calls = 0,
          maxCalls = 0
        for (const { geometry } of meshes) {
          for (const a of Object.values(geometry.attributes)) bytes += a.array.byteLength
          bytes += geometry.index!.array.byteLength
          triangles += geometry.index!.count / 3
        }
        const high = meshes.map(() => 0)
        for (let i = 0; i < course.points.length; i++) {
          const s = course.distances[i]
          const p = course.points[i]
          stage.update(p.x, p.z, s / 8)
          if (!stage.root.visible) continue
          active++
          let count = 0,
            shadow = 0,
            n = 0
          meshes.forEach((m, i) => {
            if (!m.visible) return
            const cost = m.geometry.drawRange.count / 3
            high[i] = Math.max(high[i], cost)
            n++
            count += cost
            if (m.castShadow) shadow += cost
          })
          peak = Math.max(peak, count)
          maxCalls = Math.max(maxCalls, n)
          shadowPeak = Math.max(shadowPeak, shadow)
          sum += count
          calls += n
        }
        expect(maxCalls).toBeLessThanOrEqual(5)
        expect(peak).toBeLessThan(64000)
        expect(shadowPeak).toBeLessThan(16000)
        // Advance the stage clock on every sample, including the two paddocks.
        const cycle = process.cpuUsage()
        for (let k = 0; k < 10; k++) {
          for (let i = 0; i < course.points.length; i++) {
            const p = course.points[i]
            stage.update(p.x, p.z, (k * course.length + course.distances[i]) / 8)
          }
        }
        const updated = process.cpuUsage(cycle)
        const rail = course.at(20243)
        const near = process.cpuUsage()
        for (let i = 0; i < 1800; i++) stage.update(rail.x, rail.z, i / 60)
        const paddock = process.cpuUsage(near)
        console.log(mode, {
          built,
          cpuMs: (cpu.user + cpu.system) / 1000,
          updateUs: (updated.user + updated.system) / (10 * course.points.length),
          paddockUs: (paddock.user + paddock.system) / 1800,
          active,
          bytes,
          triangles,
          peak,
          shadowPeak,
          high,
          maxCalls,
          mean: sum / course.points.length,
          meanCalls: calls / course.points.length,
        })

        const city = gunzipSync(readFileSync(join(assets!, 'nordstadt/stadt.bin')))
        const plants = ['src/nordgruen/sites.csv', join(assets!, 'nordgruen/groves.csv')].map((file) =>
          readFileSync(file, 'utf8'),
        )
        const report = overlap(stage.root, city.buffer, plants)
        console.log(report)
        expect.soft(report.overlap).toEqual([])
        const clear = (path: Path, margin: number) => {
          const test = passages(path, { left: margin, right: margin, floor: -15, height: 15 })
          expect.soft(test(stage.root)).toEqual([])
        }
        clear(course, 3.35)
        for (const view of ['side', 'chase', 'cockpit', 'wide'] as const) {
          const eyes = Array.from({ length: 4651 }, (_, i) => rideCamera(course, 19400 + i, view).eye)
          clear(new Path(eyes, false), 0.46)
        }
        for (const lane of lanes.filter(([at]) => at >= 19400 && at <= 24000)) {
          const line = new Path(laneRows(course, ground, lane).map(centre), false)
          clear(line, lane[3] * 0.5 + 0.18)
        }
        // Full contact patches of the trailer, both straw stacks, paddock
        // shelter and stable from landwege/layout. Include the turning aprons.
        for (const [s, d, yaw, length, width] of [
          [19970, 10.05, 0.17, 6.1, 3.54],
          [19961, 15.2, 0.09, 4.74, 4.15],
          [20416, -16.3, -0.17, 4.7, 4.15],
          [20210, -17.4, -0.14, 11.4, 6.65],
          [22366, -29.4, -0.06, 22, 10.7],
        ]) {
          const p = course.at(s)
          const ends = [-length / 2, length / 2].map((t) =>
            offset(p, d + Math.sin(yaw) * t, 0, Math.cos(yaw) * t),
          )
          clear(new Path(ends, false), width / 2)
        }
        for (const p of layout(course.geography, ground).people) {
          if (p.x < -7050 || p.x > -3150 || p.z < -14400 || p.z > -11000) continue
          const reach = p.action === 'sit' ? 0.53 : 0.22
          const front = {
            x: p.x - reach * Math.sin(p.heading),
            y: p.y,
            z: p.z - reach * Math.cos(p.heading),
          }
          clear(new Path([p, ...(p.path ?? [front])], false), 0.62)
        }
      } finally {
        stage.dispose()
      }
    },
    90000,
  )
})
