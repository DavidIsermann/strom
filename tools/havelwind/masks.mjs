// Optional independent reconstruction of the shared one-metre survey grids.
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { runnerImport } from 'vite'

const cache = join(homedir(), '.cache')
const berlin = process.env.BERLIN_DATA ?? join(cache, 'strom-review/berlin-data')
const assets = process.env.STROM_ASSETS ?? join(cache, 'strom-assets')
const terrain = resolve(process.env.HAVEL_TERRAIN ?? 'src/havel-terrain')
const out = process.argv[2]
if (!out) throw Error('Bitte neues Ausgabeverzeichnis angeben')
const load = async (file) =>
  (await runnerImport(resolve(file), { configFile: false, logLevel: 'error' })).module
const { Path } = await load('src/world/path.ts')
const { decode, sampler } = await load(join(terrain, 'field.ts'))
const { fitRoad } = await load(join(terrain, 'road.ts'))
const { refine } = await load(join(terrain, 'lod.ts'))
const { fallback } = await load(join(terrain, 'fallback.ts'))
const {
  route: points,
  spans,
  sections,
} = JSON.parse(await readFile(join(berlin, 'course.json'), 'utf8'))
const route = { points, spans, sections, distances: new Path(points).distances }
await mkdir(out, { recursive: true })
for (const mode of ['base', 'dgm']) {
  const field =
    mode === 'base'
      ? fallback(route)
      : await decode(
          new Response(await readFile(join(assets, 'havel-terrain/grunewald-v1.bin'))).body.pipeThrough(
            new DecompressionStream('gzip'),
          ),
        )
  fitRoad(field, route)
  refine(field)
  const ground = sampler(field)
  const bytes = new Uint8Array((6144 * 10752) / 8)
  let i = 0
  for (let z = -3584; z < 7168; z++)
    for (let x = -7168; x < -1024; x++, i++) if (ground(x, z) <= 0) bytes[i >>> 3] |= 1 << (i & 7)
  await writeFile(join(out, 'havel-terrain-' + mode + '-water.bin'), bytes, { flag: 'wx' })
}
