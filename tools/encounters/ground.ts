import { water } from '../../src/paderborn/lakes.json'
import valley from '../../src/paderborn/relief.json'
import lakes from '../../src/paderborn/lake-relief.json'
import { createField } from '../../src/paderborn/field'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { columns, decodeStrip, groundSampler as long, rows, strips } from '../../src/fernrelief/field'
import { decodeField, groundSampler } from '../../src/terrain/field'
import { north, rhine } from '../../src/terrain/grid'
import { levelPromenade } from '../../src/terrain/promenade'
import type { Circuit } from '../../src/world/course'
import { sections } from '../../src/havel-course'
import { decode, sampler } from '../../src/havel-terrain/field'
import { fallback } from '../../src/havel-terrain/fallback'
import { fitRoad } from '../../src/havel-terrain/road'
import { refine } from '../../src/havel-terrain/lod'
import { relief } from '../../src/world/fallback/relief'

export async function groundFor(course: Circuit, assets = process.env.STROM_ASSETS) {
  if (course.id === 'seentour') return createField(course, lakes, water).ground
  if (course.id === 'haxterberg') return createField(course, valley).ground
  if (course.id === 'havel') {
    const line = {
      points: course.points,
      distances: course.distances,
      sections,
      spans: course.geography.spans,
    }
    const field = assets
      ? await decode(
          new Response(readFileSync(join(assets, 'havel-terrain/grunewald-v1.bin'))).body!.pipeThrough(
            new DecompressionStream('gzip'),
          ),
        )
      : fallback(line)
    fitRoad(field, line)
    refine(field)
    return sampler(field)
  }
  if (!assets) return relief(course).ground
  const read = (file: string) => gunzipSync(readFileSync(join(assets, file)))
  if (course.id === 'long') {
    const tiles = Array.from({ length: strips }, (_, i) =>
      decodeStrip(read('fernrelief/' + i + '.bin'), i),
    ).flat()
    return long({ tiles, width: columns, depth: rows })
  }
  const grid = course.id === 'north' ? north : rhine
  const { heights } = decodeField(read('terrain/' + grid.file), grid)
  levelPromenade(heights, grid, course.geography.route)
  return groundSampler(heights, grid)
}
