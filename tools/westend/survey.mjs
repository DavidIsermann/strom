// Run through Vite's runnerImport so the static survey uses the same CSV,
// terrain fitting, pavement and street sites as the renderer.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { model, species } from '../../src/grunewald/growth'
import { render } from '../../src/grunewald/render'
import { Matrix4, Texture, Vector3 } from 'three'
import { circuits } from '../../src/world/course'
import { havelSites } from '../../src/world/havelSites'
import { decode, sampler } from '../../src/havel-terrain/field'
import { fitRoad } from '../../src/havel-terrain/road'
import { refine } from '../../src/havel-terrain/lod'
import { fallback } from '../../src/havel-terrain/fallback'
import { planHavelPeople } from '../../src/havelmenschen/plan'
import { treeExclusions } from '../../src/eichkamp/street'
import { clearance as treeClearance, sites } from '../../src/grunewald/plan'
import { readTiles } from '../../src/nordstadt/tiles'
import { clearance } from '../../src/havelstadt/clearance'

export const course = circuits.havel
const { sections, spans } = course.geography
const { points, distances } = course
const route = { points, distances, sections, spans }
const asset = (path) => readFileSync(join(process.env.STROM_ASSETS, path))

export async function terrain(measured) {
  const field = measured
    ? await decode(
        new Response(asset('havel-terrain/grunewald-v1.bin')).body.pipeThrough(
          new DecompressionStream('gzip'),
        ),
      )
    : fallback(route)
  fitRoad(field, route)
  refine(field)
  return sampler(field)
}

function entries(buildings) {
  const bytes = gunzipSync(asset('havelstadt/stadt.bin'))
  const { tiles } = readTiles(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    () => 0,
    clearance(course, sections, buildings),
  )
  const doors = []
  for (const { geometry } of tiles) {
    const { position: p, northFace: f, northUV: uv } = geometry.attributes
    for (let i = 0; i < p.count - 3; i++) {
      // Havelstadt stores the bottom pair first, 6 m below its sill.
      const id = f.getX(i)
      if (id < 192 || f.getX(i + 1) !== id || uv.getX(i + 1) <= uv.getX(i)) continue
      const seed = f.getY(i),
        bays = f.getW(i)
      const u = Math.floor(bays * (0.18 + 0.64 * ((seed * 0.382) % 1))) + 0.5
      const t = (128 * u - uv.getX(i)) / (uv.getX(i + 1) - uv.getX(i))
      if (t < 0 || t > 1 || !bays) continue
      const dx = p.getX(i + 1) - p.getX(i),
        dz = p.getZ(i + 1) - p.getZ(i)
      const width = Math.hypot(dx, dz)
      if (width < 3.75) continue
      doors.push([
        p.getX(i) + dx * t,
        p.getZ(i) + dz * t,
        p.getY(i) + 6,
        -dz / width,
        dx / width,
        id % 64,
      ])
    }
    geometry.dispose()
  }
  return doors
}

export async function survey() {
  const data = { doors: [], plants: [], lights: [], walks: [], props: treeExclusions }
  const plants = new Map()
  for (const measured of [true, false]) {
    const ground = await terrain(measured)
    const { buildings, trees, lights } = havelSites(course, ground)
    if (measured) data.doors = entries(buildings)
    data.lights.push(...lights.map((p) => [p.x, p.z]))
    const clear = treeClearance(course, sections, trees)
    for (const p of sites()) {
      if (p.x < -2250 || p.x > 1500 || p.z > 40 || p.z < -2750 || !clear(p) || ground(p.x, p.z) <= 0.24)
        continue
      plants.set(p.x + ',' + p.z, [
        p.x,
        p.z,
        p.species === 'S' ? p.height * 1.1 : 0.44 + p.diameter * 0.84,
      ])
    }
    const { people, dogs } = planHavelPeople(course, ground)
    for (const a of [...people, ...dogs]) data.walks.push([a, ...(a.path ?? [])].map((p) => [p.x, p.z]))
  }
  data.plants = [...plants.values()]
  return data
}

// Inspect the actual first ring of the existing roadside trunks off-line.
// Vertical clearance of a tree centre alone misses a root on a cross slope.
export function inspectRoots(ground) {
  const clear = treeClearance(course, sections, havelSites(course, ground).trees)
  const roadside = []
  for (const p of sites()) {
    if (p.species === 'S' || p.x < -2250 || p.x > 1500 || p.z > 40 || p.z < -2750 || !clear(p)) continue
    const { distance: s, separation } = course.project(p)
    if (separation > 18 || !((s >= 16050 && s <= 19120) || (s >= 21020 && s <= 21920))) continue
    const y = ground(p.x, p.z)
    if (y > 0.24) roadside.push({ ...p, y })
  }
  const stage = render(
    roadside,
    species.map((_, i) => model(i)),
    new Texture(),
  )
  const matrix = new Matrix4(),
    v = new Vector3()
  let floating = 0,
    exposed = 0,
    worst = -Infinity
  const tested = new Set()
  for (const tree of roadside) {
    stage.update(tree.x, tree.z, 0)
    for (const mesh of stage.root.children) {
      if (!mesh.name.endsWith('near')) continue
      const { position } = mesh.geometry.attributes
      for (let j = 0; j < mesh.count; j++) {
        mesh.getMatrixAt(j, matrix)
        const key = matrix.elements[12] + ',' + matrix.elements[14]
        if (tested.has(key)) continue
        tested.add(key)
        let low = Infinity,
          high = -Infinity
        for (let i = 0; i < 14; i++) {
          v.fromBufferAttribute(position, i).applyMatrix4(matrix)
          const gap = v.y - ground(v.x, v.z)
          low = Math.min(low, gap)
          high = Math.max(high, gap)
        }
        if (low > 0) floating++
        if (high > 0) exposed++
        worst = Math.max(worst, high)
      }
    }
  }
  stage.dispose()
  return { roadside: roadside.length, tested: tested.size, exposed, floating, worst }
}
