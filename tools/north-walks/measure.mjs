import { runnerImport } from 'vite'
import { resolve } from 'node:path'

async function load(path) {
  return (await runnerImport(resolve('src', path + '.ts'), { configFile: false, logLevel: 'error' }))
    .module
}

const geography = await load('long-course/index')
const { createNorthWalks } = await load('north-walks/index')
const { layout } = await load('north-walks/layout')
// Ground is used only in construction. Terrain and facade tests run separately.
const ground = () => 4
const { people, road } = layout(geography, ground)
const start = performance.now()
const stage = createNorthWalks(geography, ground)
console.log('First construction with flat ground (ms)', (performance.now() - start).toFixed(2))
console.log(
  'Cast',
  Object.fromEntries(
    ['stand', 'walk', 'run', 'sit'].map((action) => [
      action,
      people.filter((p) => p.action === action).length,
    ]),
  ),
)

const buffers = new Set()
stage.root.traverse((node) => {
  if (!node.isMesh) return
  const g = node.geometry
  for (const attr of [...Object.values(g.attributes), g.index, node.instanceMatrix])
    if (attr) buffers.add(attr.array.buffer)
})
console.log(
  'Geometry and instance buffers (bytes)',
  [...buffers].reduce((n, b) => n + b.byteLength, 0),
)

// Include off-screen meshes and all shadow casters, without frustum cuts or
// screen-space effects. The browser review measures actual submitted draws.
let count = 0,
  calls = 0,
  triangles = 0,
  peopleInRange = 0
function accumulate(m) {
  if (!m.isMesh) return
  const g = m.geometry
  const n = m.isInstancedMesh ? m.count : 1
  if (m.isInstancedMesh) peopleInRange += n
  triangles += (n * Math.min(g.drawRange.count, g.index?.count ?? g.attributes.position.count)) / 3
  calls++
}
let empty = 0,
  peakCalls = 0,
  peakTriangles = 0,
  peakPeople = 0,
  sumCalls = 0,
  sumTriangles = 0
for (const speed of [5, 8, 11]) {
  for (const [i, p] of geography.route.entries()) {
    stage.update(p.x, p.z, road.distances[i] / speed)
    calls = triangles = peopleInRange = 0
    stage.root.traverseVisible(accumulate)
    if (!calls) empty++
    peakCalls = Math.max(peakCalls, calls)
    peakTriangles = Math.max(peakTriangles, triangles)
    peakPeople = Math.max(peakPeople, peopleInRange)
    sumCalls += calls
    sumTriangles += triangles
    count++
  }
}
console.log('Colour pass before frustum culling', {
  count,
  empty,
  peakPeople,
  peakCalls,
  peakTriangles,
  meanCalls: sumCalls / count,
  meanTriangles: sumTriangles / count,
})

for (const s of [15000, 24914, 151, 28085]) {
  const { x, z } = road.at(s)
  const batches = []
  for (let i = 0; i < 60; i++) {
    const t = performance.now()
    for (let k = 0; k < 100; k++) stage.update(x, z, (100 * i + k) / 60)
    batches.push(10 * (performance.now() - t))
  }
  batches.sort((a, b) => a - b)
  console.log('Update only, µs/frame at', s, { median: batches[30], p95: batches[56] })
}
stage.dispose()
