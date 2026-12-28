// Verify the real data in Node, without a renderer or a network server.
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'
import { gunzipSync } from 'node:zlib'
import { Frustum, PerspectiveCamera, Matrix4 } from 'three'

const cache = homedir() + '/.cache/strom-review/berlin-data/'
const data = await readFile(homedir() + '/.cache/strom-assets/havelstadt/stadt.bin')
const { route, sections } = JSON.parse(await readFile(cache + 'course.json', 'utf8'))
const entry = async (file) =>
  (
    await runnerImport(fileURLToPath(new URL('../../src/' + file + '.ts', import.meta.url)), {
      configFile: false,
    })
  ).module
const { Path } = await entry('world/path')
const { createHavelstadt } = await entry('havelstadt/index')
const { clearance } = await entry('havelstadt/clearance')
const { readTiles } = await entry('nordstadt/tiles')
const course = new Path(route)
const exclusions = []
const decoded = gunzipSync(data)
const raw = decoded.buffer.slice(decoded.byteOffset, decoded.byteOffset + decoded.byteLength)

function reserved(sites) {
  const valid = clearance(course, sections, sites)
  let count = 0
  const bundle = readTiles(
    raw.slice(0),
    () => 0,
    (...args) => {
      if (valid(...args)) return true
      count++
      return false
    },
  )
  for (const { geometry } of bundle.tiles) geometry.dispose()
  return count
}
console.log('Road exclusions:', reserved([]))
for (const file of process.argv.slice(2)) {
  const sites = JSON.parse(await readFile(file, 'utf8'))
  console.log(file, reserved(sites))
  exclusions.push(...sites)
}

for (const offline of [false, true]) {
  globalThis.fetch = async (url) => {
    assert.equal(url, '/havelstadt/stadt.bin')
    return offline ? new Response('missing', { status: 404 }) : new Response(data)
  }
  const start = performance.now()
  let samples = 0
  const model = await createHavelstadt(
    course,
    sections,
    () => {
      samples++
      return 10
    },
    exclusions,
  )
  const loadMs = performance.now() - start
  const tiles = model.root.children
  assert.ok(offline ? tiles.length > 5 && tiles.length < 100 : tiles.length > 100)
  const vertices = tiles.reduce((v, t) => v + t.geometry.attributes.position.count, 0)
  const total = tiles.reduce((v, t) => v + t.geometry.index.count / 3, 0)
  const test = clearance(course, sections, exclusions)
  for (const { geometry: g } of tiles) {
    const xyz = g.attributes.position
    assert.ok(xyz.array.every(Number.isFinite))
    assert.ok(test(xyz.array, g.index.array, 0, xyz.count, 0, g.index.count))
  }
  const camera = new PerspectiveCamera(65, 16 / 9, 0.12, 4250)
  const frustum = new Frustum()
  const transform = new Matrix4()
  const peak = { draws: 0, triangles: 0, shadowCasters: 0, inViewDraws: 0, inViewTriangles: 0 }
  for (const [i, { x, y, z }] of route.entries()) {
    model.update(x, z, 0)
    const p = course.position(course.distances[i] + 15)
    camera.position.set(x, y + 1.57, z)
    camera.lookAt(p.x, p.y + 1.08, p.z)
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(
      transform.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    const row = { draws: 0, triangles: 0, shadowCasters: 0, inViewDraws: 0, inViewTriangles: 0 }
    for (const mesh of tiles) {
      if (!mesh.visible) continue
      row.draws++
      row.triangles += mesh.geometry.drawRange.count / 3
      if (mesh.castShadow) row.shadowCasters++
      if (frustum.intersectsSphere(mesh.geometry.boundingSphere)) {
        row.inViewDraws++
        row.inViewTriangles += mesh.geometry.drawRange.count / 3
      }
    }
    for (const key of Object.keys(peak)) peak[key] = Math.max(peak[key], row[key])
  }
  console.log({ offline, loadMs, samples, vertices, total, tiles: tiles.length, peak })
  model.dispose()
  assert.equal(tiles.length, 0)
}
