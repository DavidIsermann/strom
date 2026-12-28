import { runnerImport } from 'vite'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { strict as assert } from 'node:assert'

async function load(path) {
  return (await runnerImport(path, { configFile: false, logLevel: 'error' })).module
}
const { terrain, course, inspectRoots } = await load('./tools/westend/survey.mjs')
const { createWestend } = await load('./src/westend/index.ts')
const { Front } = await load('./src/westend/geometry.ts')
const { landing } = await load('./src/westend/entrances.ts')
const { default: rows } = await load('./src/westend/plots.json')
const { data, streetLevel } = await load('./src/eichkamp/pavement.ts')
const out = process.argv[2]
const survey = out && JSON.parse(readFileSync(join(out, 'survey.json')))

// Independently reconstruct the rear granite edge from the original pavement.
// Check both vertical and horizontal joins after quantising the frontage.
function kerbs(ground) {
  const level = streetLevel(course, ground)
  const edges = []
  function edge([x, z], [a, b]) {
    if (Math.hypot(a - x, b - z) > 3.45) {
      const m = [(x + a) * 0.5, (z + b) * 0.5]
      edge([x, z], m)
      edge(m, [a, b])
    } else if (x !== a || z !== b) {
      edges.push({ x, z, dx: a - x, dz: b - z, y0: level(x, z) + 0.101, y1: level(a, b) + 0.101 })
    }
  }
  for (const [rings] of data.sidewalk) {
    let x = 0,
      z = 0
    for (const ring of rings) {
      const p = []
      for (let i = 0; i < ring.length; i += 2) p.push([(x += ring[i]) * 0.05, (z += ring[i + 1]) * 0.05])
      for (let i = 0; i < p.length; i++) edge(p[i], p[(i + 1) % p.length])
    }
  }
  return ([u, h, v]) => {
    let nearest = Infinity,
      error = Infinity
    for (const { x, z, dx, dz, y0, y1 } of edges) {
      if (Math.abs(x - u) > 3.5 || Math.abs(z - v) > 3.5) continue
      const t = Math.max(0, Math.min(1, ((u - x) * dx + (v - z) * dz) / (dx * dx + dz * dz)))
      const d = Math.hypot(u - x - t * dx, v - z - t * dz)
      if (d < nearest) {
        nearest = d
        error = Math.abs(h - y0 - t * (y1 - y0))
      }
    }
    assert.ok(nearest < 0.015 && error < 0.005, 'apron misses the kerb')
    return error
  }
}

for (const measured of [true, false]) {
  const mode = measured ? 'dgm' : 'base'
  const ground = await terrain(measured)
  const check = kerbs(ground)
  const start = process.cpuUsage()
  const stage = createWestend(course, ground)
  const cpu = process.cpuUsage(start)
  const createdCPUms = Math.round((cpu.system + cpu.user) / 1000)
  const meshes = stage.root.children
  const frames = []
  let bytes = 0,
    triangles = 0,
    doors = 0,
    drives = 0,
    open = 0,
    steps = 0,
    maxSlope = 0,
    maxKerbError = 0
  for (const [i, mesh] of meshes.entries()) {
    const geometry = mesh.geometry
    for (const a of [geometry.index, ...Object.values(geometry.attributes)]) bytes += a.array.byteLength
    triangles += geometry.index.count / 3
    assert.ok(geometry.attributes.position.array.every(Number.isFinite))
    if (out) writeFileSync(join(out, mode + '-' + i + '.f32'), geometry.attributes.position.array)
  }
  for (const row of rows) {
    const f = new Front(row, ground)
    for (const gate of row[8]) {
      const e = landing(
        f,
        gate.map((n) => n * 0.01),
      )
      if (e.open) {
        open++
        continue
      }
      const left = check(f.point(e.l, e.yL, -e.apronL)),
        right = check(f.point(e.r, e.yR, -e.apronR))
      maxKerbError = Math.max(maxKerbError, left, right)
      if (e.drive) {
        drives++
        maxSlope = Math.max(maxSlope, e.apronGrade)
      } else {
        doors++
        const end = e.walk.at(-1)
        const [x, h, z] = f.point(e.u, gate[5] * 0.01, end.v + 0.67)
        assert.ok(h - 0.19 - end.y <= 0.115, 'disconnected front step')
        if (survey)
          assert.ok(
            survey.doors.some(([a, b, y]) => Math.hypot(x - a, z - b, h - y) < 0.025),
            'lost facade anchor',
          )
      }
      for (const [j, p] of e.walk.entries()) {
        if (!j) continue
        const a = e.walk[j - 1]
        if (Math.abs(p.y - a.y) >= 0.078 && !e.drive) steps++
        const slope = Math.abs(p.y - a.y) / (p.v - a.v)
        if (e.drive) maxSlope = Math.max(maxSlope, slope)
      }
    }
  }
  for (let s = 0; s < course.length; s++) {
    const p = course.position(s)
    stage.update(p.x, p.z, s / 8)
    const active = meshes.filter((m) => m.visible)
    const count = active.reduce((a, m) => a + m.geometry.drawRange.count / 3, 0)
    const sun = active.reduce((a, m) => a + (m.castShadow ? m.geometry.drawRange.count / 3 : 0), 0)
    if (count) frames.push({ s, count, calls: active.length, sun })
  }
  frames.sort((a, b) => a.count - b.count)
  console.log(mode, {
    createdCPUms,
    bytes,
    triangles,
    doors,
    drives,
    open,
    steps,
    maxSlope,
    maxKerbError,
    frames: frames.length,
    p95: frames[Math.floor(frames.length * 0.95)],
    max: frames.at(-1),
    withShadow: Math.max(...frames.map((f) => f.count + f.sun)),
  })
  assert.ok(frames.every((f) => f.count <= 32000 && f.calls <= 5))
  assert.ok(doors > 40 && drives > 6)
  assert.ok(maxSlope <= 0.18001)
  stage.dispose()
  const trees = inspectRoots(ground)
  console.log(mode, trees)
  assert.ok(trees.tested > 50 && trees.tested === trees.roadside && trees.floating === 0)
}
