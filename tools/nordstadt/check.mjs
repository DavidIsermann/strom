// Asset smoke test and submission budget before frustum culling or shadow passes.
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const data = await readFile(process.argv[3] ?? homedir() + '/.cache/strom-assets/nordstadt/stadt.bin')
const options = JSON.parse(await readFile(process.argv[2], 'utf8'))
const entry = fileURLToPath(new URL('../../src/nordstadt/index.ts', import.meta.url))
const {
  module: { createNorthCity },
} = await runnerImport(entry, { configFile: false })
let parts = 0
globalThis.fetch = async (path) => {
  assert.equal(path, '/nordstadt/stadt.bin')
  return new Response(data)
}
const start = performance.now()
const city = await createNorthCity(options, () => {
  parts++
  return 6
}, [])
const ms = performance.now() - start
const tiles = city.root.children
const total = tiles.reduce((n, t) => n + t.geometry.index.count / 3, 0)
const vertices = tiles.reduce((n, t) => n + t.geometry.attributes.position.count, 0)
let calls = 0,
  triangles = 0,
  shadows = 0
const t0 = performance.now()
for (const { x, z } of options.route) {
  city.update(x, z, 0)
  let draws = 0,
    indices = 0,
    casters = 0
  for (const mesh of tiles) {
    if (!mesh.visible) continue
    draws++
    indices += mesh.geometry.drawRange.count
    if (mesh.castShadow) casters++
  }
  calls = Math.max(calls, draws)
  triangles = Math.max(triangles, indices / 3)
  shadows = Math.max(shadows, casters)
}
const micros = ((performance.now() - t0) * 1000) / options.route.length
console.log({
  bytes: data.length,
  parts,
  tiles: tiles.length,
  vertices,
  total,
  calls,
  triangles,
  shadows,
  loadMs: Math.round(ms),
  updateAndCountUs: Math.round(micros),
})
assert.ok(data.length < 35_000_000 && parts > 3500 && calls > 0 && triangles > 10000)
assert.ok(calls < 48 && triangles < 115000 && shadows <= 8)
city.update(4000, 4000, 0)
assert.ok(tiles.every((mesh) => !mesh.visible && !mesh.castShadow))
city.dispose()
assert.equal(tiles.length, 0)
