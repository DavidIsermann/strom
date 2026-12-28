import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { Frustum, Matrix4, Mesh, PerspectiveCamera, Raycaster, Vector3, type Object3D } from 'three'
import { columns, decodeStrip, groundSampler, rows, strips } from '../../src/fernrelief/field'
import { approach } from '../../src/messe/approach'
import { lanes } from '../../src/landwege/sites'
import { rows as sections, centre } from '../../src/landwege/tracks'
import { createLohausen } from '../../src/lohausen'
import { circuits } from '../../src/world/course'
import { Path } from '../../src/world/path'
import { relief } from '../../src/world/fallback/relief'
import { rideCamera } from '../../src/world/rideCamera'
import { photoRoom } from '../../src/world/photoCamera'
import { inspection } from '../clearance/inspection'
import { passages } from '../clearance/passages'
import { overlap } from '../landwege/overlap'

const route = circuits.long
const assets = process.env.STROM_ASSETS
const file = (name: string) => readFileSync(join(assets!, name))
const solid = (m: Mesh) => m.geometry.hasAttribute('finish')
function realGround() {
  const tiles = Array.from({ length: strips }, (_, i) =>
    decodeStrip(gunzipSync(file('fernrelief/' + i + '.bin')), i),
  ).flat()
  return groundSampler({ tiles, width: columns, depth: rows })
}
// Check the full triangle sets, even behind transparent foliage and beyond
// the current draw ranges. These are sample sightlines, not exclusions on
// the whole skyline. A tree can pass in front of a distant pylon as we move.
function sightlines(root: Object3D, ground: (x: number, z: number) => number) {
  const view = (s: number, to: Vector3) => {
    const eye = new Vector3().copy(rideCamera(route, s, 'cockpit').eye)
    const ray = new Raycaster(eye, to.clone().sub(eye).normalize(), 0, eye.distanceTo(to))
    const blocked = ray.intersectObjects(root.children, false).map((hit) => hit.object.name)
    expect(blocked, 'sightline at ' + s).toEqual([])
  }
  const bridge = route.geography.bridges.find((b) => b.name === 'Flughafenbrücke')!
  for (const p of bridge.pylons)
    for (const s of [30665, 31014, 31272, 4020, 4394]) view(s, new Vector3(p.x, p.y + 22, p.z))
  const plane = approach(ground)
  try {
    for (const s of [31014, 31572, 31752, 32012, 3140]) {
      const p = route.at(s)
      plane.update(p.x, p.z, 49, false)
      expect(plane.jet.visible).toBe(true)
      view(s, plane.jet.position)
    }
  } finally {
    plane.dispose()
  }
}

function survey(ground: (x: number, z: number) => number, full: boolean) {
  const stage = createLohausen(route, ground)
  try {
    const { root } = stage
    sightlines(root, ground)
    const check = inspection(route, true)
    check.scan(root, { foliage: true })
    expect(check.body).toEqual([])
    expect(check.camera).toEqual([])
    expect(check.wind).toEqual([])
    const room = check.room!.bins.filter(([s, l, r]) => {
      for (let i = -4; i <= 8; i++)
        if (photoRoom(route, s + i, false) + 0.38 > l || photoRoom(route, s + i, true) + 0.38 > r)
          return true
      return false
    })
    expect(room).toEqual([])
    // Full 3-D clearance of all branches, buildings and railings, including
    // both lanes and the overpass. Flat paths can meet the road shoulder.
    const free = passages(route, { left: 3.25, right: 3.25, floor: -100, height: 100 })(
      root,
      (m) => !m.geometry.hasAttribute('track'),
    )
    const asphalt = passages(route, { left: 1.6, right: 1.6, floor: 0.002, height: 4 })(root)
    const branches = []
    for (const lane of lanes.filter((lane) => lane[0] > 29000)) {
      const path = new Path(sections(route, ground, lane).map(centre), false)
      const width = lane[3] / 2 + 0.1
      const hits = passages(path, { left: width, right: width, floor: -0.12, height: 2.5 })(root, solid)
      if (hits.length) branches.push({ at: lane[0], hits })
    }
    const conflicts = full
      ? overlap(root, gunzipSync(file('nordstadt/stadt.bin')).buffer as ArrayBuffer, [
          readFileSync('src/nordgruen/sites.csv', 'utf8'),
          file('nordgruen/groves.csv').toString(),
        ])
      : undefined
    const meshes = root.children as Mesh[]
    let calls = 0,
      total = 0,
      peak = 0,
      where = 0,
      totalCalls = 0,
      bytes = 0
    const camera = new PerspectiveCamera(65, 16 / 9, 0.12, 4250)
    const frustum = new Frustum(),
      matrix = new Matrix4(),
      aim = new Vector3()
    for (const { geometry } of meshes) {
      for (const a of Object.values(geometry.attributes)) bytes += a.array.byteLength
      bytes += geometry.index!.array.byteLength
    }
    for (const s of route.distances.slice(0, -1)) {
      const p = route.position(s)
      stage.update(p.x, p.z, s / 8)
      if (!root.visible) continue
      const { eye, target } = rideCamera(route, s, 'cockpit')
      camera.position.copy(eye)
      camera.lookAt(aim.copy(target))
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      )
      let n = 0,
        cost = 0
      for (const m of meshes) {
        if (!m.visible || !frustum.intersectsSphere(m.geometry.boundingSphere!)) continue
        n++
        cost += Math.min(m.geometry.index!.count, m.geometry.drawRange.count) / 3
      }
      calls = Math.max(calls, n)
      if (cost > peak) {
        peak = cost
        where = Math.round(s)
      }
      total += cost
      totalCalls += n
    }
    console.info(
      JSON.stringify({
        full,
        free,
        asphalt,
        branches,
        conflicts,
        bytes,
        peak,
        where,
        calls,
        mean: total / route.points.length,
        meanCalls: totalCalls / route.points.length,
      }),
    )
    expect(free).toEqual([])
    expect(asphalt).toEqual([])
    expect(branches).toEqual([])
    if (conflicts) {
      expect(conflicts.buildings).toBeGreaterThan(5000)
      expect(conflicts.plants).toBeGreaterThan(7000)
      expect(conflicts.overlap).toEqual([])
    }
    expect(calls).toBeLessThanOrEqual(12)
    expect(peak).toBeLessThan(26000)
    expect(bytes).toBeLessThan(6 * 1024 * 1024)
  } finally {
    stage.dispose()
  }
}
it.skipIf(!assets)('DGM1, Nordgrün, Nordstadt and Lohausen', () => survey(realGround(), true), 60000)
it('Procedural terrain and both wheel lines', () => survey(relief(route).ground, false), 60000)
