import { readFile } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { Readable } from 'node:stream'
import { runnerImport } from 'vite'
import { Frustum, Matrix4, PerspectiveCamera, Vector3 } from 'three'

const data = JSON.parse(
  await readFile(
    process.env.COURSE || join(homedir(), '.cache/strom-review/berlin-data/course.json'),
    'utf8',
  ),
)
const terrain = process.env.TERRAIN_DIR || 'src/havel-terrain'
const source = async (name) =>
  (await runnerImport(resolve(name + '.ts'), { configFile: false, logLevel: 'error' })).module
const { Path, offset } = await source('src/world/path')
const { createWaldsaum, exclusions } = await source('src/waldsaum/index')
const { arms, places } = await source('src/waldsaum/sites')
const { rows } = await source('src/waldsaum/tracks')
const { passages } = await source('tools/clearance/passages')
const { decode, sampler } = await source(join(terrain, 'field'))
const { fitRoad } = await source(join(terrain, 'road'))
const { fallback } = await source(join(terrain, 'fallback'))
const road = Object.assign(new Path(data.route), { geography: data })
const route = {
  points: road.points,
  distances: road.distances,
  spans: data.spans,
  sections: data.sections,
}
const view = new Frustum(),
  matrix = new Matrix4(),
  camera = new PerspectiveCamera(65, 16 / 9, 0.12, 4250)
const target = new Vector3()
const check = passages(road, { left: 3.6, right: 3.6, floor: -1, height: 4.5 })
const pavement = passages(road, { left: 3.15, right: 1.65, floor: 0.001, height: 3.5 })
const chaussee = data.sections.find((s) => s.kind === 'chaussee')
const checkWide = passages(
  new Path(
    road.points.filter(
      (_, i) => road.distances[i] > chaussee.from + 25 && road.distances[i] < chaussee.to - 25,
    ),
    false,
  ),
  { left: 5.8, right: 1.7, floor: 0.001, height: 3.5 },
)

function verify(ground) {
  const started = performance.now()
  const details = createWaldsaum(road, ground)
  const buildMs = Math.round(performance.now() - started)
  const hits = check(details.root, (m) => m.geometry.hasAttribute('finish'))
  const asphalt = [...pavement(details.root), ...checkWide(details.root)]
  let bytes = 0,
    triangles = 0,
    peak = 0,
    calls = 0,
    total = 0,
    totalCalls = 0,
    station = 0,
    shadowPeak = 0,
    shadowCalls = 0
  for (const { geometry: g } of details.root.children) {
    for (const a of Object.values(g.attributes)) bytes += a.array.byteLength
    bytes += g.index.array.byteLength
    triangles += g.index.count / 3
  }
  for (const s of road.distances.slice(0, -1)) {
    const p = road.at(s)
    details.update(p.x, p.z, 0)
    camera.position.copy(offset(p, 0, 1.57))
    camera.lookAt(target.copy(offset(road.at(s + 15), 0, 1.08)))
    camera.updateMatrixWorld()
    view.setFromProjectionMatrix(
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    let count = 0,
      cost = 0,
      casts = 0,
      shadows = 0
    for (const m of details.root.children) {
      if (!m.visible) continue
      const t = Math.min(m.geometry.index.count, m.geometry.drawRange.count) / 3
      if (m.castShadow) {
        casts++
        shadows += t
      }
      if (view.intersectsSphere(m.geometry.boundingSphere)) {
        count++
        cost += t
      }
    }
    if (cost > peak) {
      peak = cost
      station = Math.round(s)
    }
    calls = Math.max(calls, count)
    total += cost
    totalCalls += count
    shadowPeak = Math.max(shadowPeak, shadows)
    shadowCalls = Math.max(shadowCalls, casts)
  }
  let reversed = 0,
    wet = 0,
    outer = 0,
    buried = 0
  for (const arm of arms) {
    const roadPos = offset(road.at(arm[1]), arm[2])
    if (Math.hypot(roadPos.x - arm[5][0], roadPos.z - arm[5][1]) > 0.04)
      throw Error('Strecke geändert bei ' + arm[1])
    const strip = rows(road, ground, arm)
    for (const [j, row] of strip.entries()) {
      for (const [i, p] of row.entries()) {
        if (!j || !i) continue
        const a = strip[j - 1][i - 1],
          b = row[i - 1],
          d = strip[j - 1][i]
        for (const [q, r] of [
          [b, p],
          [p, d],
        ]) {
          const normal = (q.z - a.z) * (r.x - a.x) - (q.x - a.x) * (r.z - a.z)
          if (normal * Math.sign(arm[2]) <= 0) reversed++
        }
        // Probe the diagonal shared by both faces. Exclude the two
        // purposely buried margins and the far feather of each path.
        if (
          i > 1 &&
          i < row.length - 1 &&
          p.fade <= 0.5 &&
          (a.y + p.y) / 2 <= ground((a.x + p.x) / 2, (a.z + p.z) / 2)
        )
          buried++
        if (p.y <= 0) wet++
        if (j === 3 && p.y <= ground(p.x, p.z)) outer++
      }
    }
  }
  const metrics = {
    buildMs,
    bytes,
    triangles,
    peak,
    station,
    calls,
    mean: Math.round(total / road.points.length),
    meanCalls: +(totalCalls / road.points.length).toFixed(2),
    shadowPeak,
    shadowCalls,
  }
  console.log({
    metrics,
    hits,
    asphalt,
    reversed,
    wet,
    outer,
    buried,
    arms: arms.length,
    places: places.length,
    exclusions: exclusions.length,
  })
  if (hits.length || asphalt.length || reversed || wet || outer || buried || peak > 20000 || calls > 10)
    process.exitCode = 1
  details.dispose()
}
for (const mode of ['base', 'dgm']) {
  console.log(mode)
  const grid =
    mode === 'base'
      ? fallback(route)
      : await decode(
          Readable.toWeb(
            createReadStream(
              process.env.TERRAIN_ASSET ||
                join(homedir(), '.cache/strom-assets/havel-terrain/grunewald-v1.bin'),
            ),
          ).pipeThrough(new DecompressionStream('gzip')),
        )
  fitRoad(grid, route)
  verify(sampler(grid))
}
