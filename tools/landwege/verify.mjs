import { runnerImport } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
const assets = join(homedir(), '.cache/strom-assets')
const out = join(homedir(), '.cache/strom-review/landwege')
await mkdir(out, { recursive: true })
async function source(file) {
  return (await runnerImport(resolve(file), { configFile: false, logLevel: 'error' })).module
}
const { columns, rows, strips, groundSampler, decodeStrip } = await source('src/fernrelief/field.ts')
const tiles = []
for (let strip = 0; strip < strips; strip++) {
  const path = join(assets, 'fernrelief', strip + '.bin')
  tiles.push(...decodeStrip(gunzipSync(await readFile(path)), strip))
}
const ground = groundSampler({ tiles, width: columns, depth: rows })
const { review } = await source('tools/landwege/audit.ts')
const { report, details } = review(ground)
const { overlap } = await source('tools/landwege/overlap.ts')
const city = gunzipSync(await readFile(join(assets, 'nordstadt/stadt.bin')))
const plants = await Promise.all(
  ['src/nordgruen/sites.csv', join(assets, 'nordgruen/groves.csv')].map((file) =>
    readFile(file, 'utf8'),
  ),
)
Object.assign(report, overlap(details.root, city.buffer, plants))
// Optionally check the parallel north-walks stage, including the second
// member of each pair. The projects can be reviewed before either merges.
if (process.env.WALKS_SRC) {
  const { layout } = await source(join(process.env.WALKS_SRC, 'layout.ts'))
  const geography = await source('src/long-course/index.ts')
  const { Path } = await source('src/world/path.ts')
  const { passages } = await source('tools/clearance/passages.ts')
  const { people } = layout(geography, ground)
  report.walkers = people.length
  report.walks = []
  for (const p of people) {
    const reach = p.action === 'sit' ? 0.53 : 0.22
    const front = { x: p.x - reach * Math.sin(p.heading), y: p.y, z: p.z - reach * Math.cos(p.heading) }
    const walk = new Path([p, ...(p.path ?? [front])], false)
    const check = passages(walk, { left: 0.52, right: 0.52, floor: -0.02, height: 2.1 })
    const hits = check(details.root, ({ geometry }) => {
      if (!geometry.hasAttribute('finish')) return false
      const { center, radius } = geometry.boundingSphere
      return center.distanceTo(p) <= radius + walk.length + 3
    })
    report.walks.push(...hits)
  }
}
console.log(JSON.stringify(report))
await writeFile(join(out, 'audit.json'), JSON.stringify(report, null, 2))
details.dispose()
if (
  report.road.length ||
  report.asphalt.length ||
  report.branches.length ||
  report.overlap.length ||
  report.walks?.length
)
  process.exitCode = 1
