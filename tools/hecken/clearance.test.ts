import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { columns, decodeStrip, groundSampler, rows, strips } from '../../src/fernrelief/field'
import { createHedges } from '../../src/hecken'
import * as geography from '../../src/long-course'
import { circuits } from '../../src/world/course'
import { relief } from '../../src/world/fallback/relief'
import { inspection } from '../clearance/inspection'

const cache = process.env.STROM_ASSETS ?? process.env.NORTH_ASSETS
function terrain() {
  const tiles = Array.from({ length: strips }, (_, i) =>
    decodeStrip(gunzipSync(readFileSync(join(cache!, 'fernrelief', i + '.bin'))), i),
  ).flat()
  return groundSampler({ tiles, width: columns, depth: rows })
}

// Opt in to the larger terrain and full-course camera audit on a build host.
it.runIf(cache)(
  'clears the rider and all four cameras on both terrain models',
  () => {
    const course = circuits.long
    const report = inspection(course)
    for (const name of ['fernrelief', 'fallback']) {
      const ground = name === 'fernrelief' ? terrain() : relief(course).ground
      const stage = createHedges(geography, ground)
      try {
        report.scan(stage.root, { label: name, foliage: true })
      } finally {
        stage.dispose()
      }
    }
    expect(report.body).toEqual([])
    expect(report.wind).toEqual([])
    expect(report.camera).toEqual([])
  },
  60000,
)
