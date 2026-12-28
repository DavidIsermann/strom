import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { expect, it, vi } from 'vitest'
import { createFaehrdorf } from '../../src/faehrdorf'
import * as walls from '../../src/faehrdorf/fronts'
import { base, groundSampler, loadField, strips } from '../../src/fernrelief/field'
import { lanes } from '../../src/landwege/sites'
import { centre, rows } from '../../src/landwege/tracks'
import roadside from '../../src/nordgruen/sites.csv?raw'
import { clearance } from '../../src/nordstadt/clearance'
import { readTiles } from '../../src/nordstadt/tiles'
import { circuits } from '../../src/world/course'
import { relief } from '../../src/world/fallback/relief'
import { Path } from '../../src/world/path'
import { inspection } from '../clearance/inspection'
import { passages } from '../clearance/passages'
import { overlap } from '../landwege/overlap'

const course = circuits.long
const assets = process.env.STROM_ASSETS ?? 'public'
const required = [
  'nordstadt/stadt.bin',
  'nordgruen/groves.csv',
  ...Array.from({ length: strips }, (_, i) => base + i + '.bin'),
]
const withAssets = !!process.env.STROM_ASSETS || required.every((file) => existsSync(join(assets, file)))

function inspect(ground: (x: number, z: number) => number, city: boolean) {
  const stage = createFaehrdorf(course, ground, city)
  try {
    const { scan, body, camera, room, wind } = inspection(course, true)
    scan(stage.root, { foliage: true })
    expect([...body, ...camera, ...wind]).toEqual([])
    expect(room!.bins.every(([, l, r]) => Math.min(l, r) > 3.25 + 0.38)).toBe(true)
    const circle = passages(course, { left: 3.25 + 0.38, right: 3.25 + 0.38, floor: -5, height: 20 })
    expect(circle(stage.root)).toEqual([])
    // Include all static solid details and moving foliage at the narrowest
    // entrances. The Landwege contact map is drawn directly on the soil.
    const conflicts = []
    for (const lane of lanes) {
      if (lane[0] < 8000 || lane[0] > 9200 || lane[1] > 0) continue
      const path = new Path(rows(course, ground, lane).map(centre), false)
      const width = lane[3] / 2 + 0.08
      const hits = passages(path, { left: width, right: width, floor: -0.12, height: 2.4 })(
        stage.root,
        (m) => !m.geometry.hasAttribute('track'),
      )
      if (hits.length) conflicts.push([lane[0], hits])
    }
    expect(conflicts).toEqual([])
  } finally {
    stage.dispose()
  }
}

it('keeps side camera, full 3.25 m orbit and driveways free on both variants of the fallback', () => {
  const { ground } = relief(course)
  inspect(ground, false)
  inspect(ground, true)
}, 60000)

it.skipIf(!withAssets)(
  'fits the live DGM, the retained Nordstadt parts and both tree catalogues',
  async () => {
    vi.stubGlobal(
      'fetch',
      async (path: string) => new Response(new Uint8Array(await readFile(join(assets, path)))),
    )
    try {
      const ground = groundSampler(await loadField(new AbortController().signal))
      const city = new Uint8Array(gunzipSync(await readFile(join(assets, 'nordstadt/stadt.bin')))).buffer
      const groves = await readFile(join(assets, 'nordgruen/groves.csv'), 'utf8')
      // Freestanding details must clear even the decorated buildings.
      const mounted = vi.spyOn(walls, 'facing').mockImplementation(() => {})
      const gardens = createFaehrdorf(course, ground, true)
      mounted.mockRestore()
      try {
        const report = overlap(gardens.root, city, [roadside, groves])
        console.info('Langst', report)
        expect(report.buildings).toBeGreaterThan(6000)
        expect(report.plants).toBeGreaterThan(7000)
        expect(report.overlap).toEqual([])
      } finally {
        gardens.dispose()
      }

      // Match the exact corners and foundation of every decorated face against
      // the real package. Probe before compaction, as in the Landwege survey.
      const found = new Set<string>()
      const joined = new Set<string>()
      const keep = clearance(course.geography, [])
      readTiles(city, ground, (...args) => {
        const [xyz, , first, n, , , cx, cz] = args
        if (!keep(...args)) return false
        function has(x: number, z: number) {
          for (let i = first; i < first + n; i++)
            if (Math.hypot(xyz[3 * i] - x, xyz[3 * i + 2] - z) < 0.001) return true
          return false
        }
        for (const [name, [x, z, a, b, c, d]] of Object.entries(walls.fronts)) {
          if (Math.abs(cx - x) > 40 || Math.abs(cz - z) > 40) continue
          const firstCorner = has(a, b)
          const lastCorner = has(c, d)
          if (cx === x && cz === z && firstCorner && lastCorner) found.add(name)
          // At three party walls the eave continues into an adjoining wing.
          if (firstCorner || lastCorner) joined.add(`Nordstadt ${cx} ${cz}`)
        }
        return false
      })
      expect([...found].sort()).toEqual(Object.keys(walls.fronts).sort())
      const village = createFaehrdorf(course, ground, true)
      try {
        const all = overlap(village.root, city, [roadside, groves])
        expect(all.overlap.filter((hit) => !joined.has(hit.split(' / ')[1]))).toEqual([])
      } finally {
        village.dispose()
      }
      inspect(ground, false)
      inspect(ground, true)
    } finally {
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    }
  },
  60000,
)
