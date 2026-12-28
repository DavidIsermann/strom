import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Mesh } from 'three'
import { expect, it } from 'vitest'
import { columns, decodeStrip, groundSampler, rows, strips } from '../../src/fernrelief/field'
import { createHarbourEdge } from '../../src/hafengleis'
import { circuits } from '../../src/world/course'
import { relief } from '../../src/world/fallback/relief'
import { inspection } from '../clearance/inspection'

const course = circuits.long
const assets = process.env.STROM_ASSETS

function withField() {
  const tiles = Array.from({ length: strips }, (_, i) => {
    const data = readFileSync(join(assets!, 'fernrelief', i + '.bin'))
    return decodeStrip(gunzipSync(data), i)
  }).flat()
  return groundSampler({ width: columns, depth: rows, tiles })
}

for (const offline of [false, true]) {
  const name = offline ? 'Basismodell' : 'DGM1'
  it.runIf(offline ? process.env.STROM_FALLBACK === '1' : !!assets)(
    'sweeps the rider and four eyes on ' + name,
    () => {
      const ground = offline ? relief(course).ground : withField()
      const start = performance.now()
      const cpu = process.cpuUsage()
      const stage = createHarbourEdge(course, ground)
      const usage = process.cpuUsage(cpu)
      const init = performance.now() - start
      const check = inspection(course)
      check.scan(stage.root)
      expect(check.body).toEqual([])
      expect(check.camera).toEqual([])
      const cells = stage.root.children as Mesh[]
      let bytes = 0,
        maxCalls = 0,
        maxTris = 0,
        shadow = 0
      for (const { geometry } of cells) {
        bytes += geometry.index!.array.byteLength
        for (const a of Object.values(geometry.attributes)) bytes += a.array.byteLength
      }
      for (let s = 13500; s <= 18100; s += 4) {
        const { x, z } = course.position(s)
        stage.update(x, z, s / 7)
        const visible = cells.filter((m) => m.visible)
        maxCalls = Math.max(maxCalls, visible.length)
        maxTris = Math.max(
          maxTris,
          visible.reduce((sum, m) => sum + m.geometry.drawRange.count / 3, 0),
        )
        shadow = Math.max(shadow, visible.filter((m) => m.castShadow).length)
      }
      console.log(name, {
        tiles: cells.length,
        lamps: stage.lamps?.length,
        triangles: check.totals[stage.root.name],
        bytes,
        maxCalls,
        maxTris,
        shadow,
        cpuMs: Math.round((usage.user + usage.system) / 1000),
        initMs: Math.round(init),
      })
      stage.dispose()
    },
    120000,
  )
}
