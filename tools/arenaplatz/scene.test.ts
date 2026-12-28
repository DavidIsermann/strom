import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Mesh, Raycaster, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { createArenaplatz } from '../../src/arenaplatz'
import { finishes, type Ground } from '../../src/arenaplatz/paths'
import { columns, decodeStrip, groundSampler, rows, strips } from '../../src/fernrelief/field'
import { createFairgrounds, fanSpots } from '../../src/messe'
import { layout } from '../../src/north-walks/layout'
import { cast } from '../../src/supporters/groups'
import { circuits } from '../../src/world/course'
import { Path } from '../../src/world/path'
import { photoRoom } from '../../src/world/photoCamera'
import { rideCamera } from '../../src/world/rideCamera'
import { relief } from '../../src/world/fallback/relief'
import { inspection } from '../clearance/inspection'
import { passages } from '../clearance/passages'
import { overlap } from '../landwege/overlap'

const route = circuits.long
const assets = process.env.STROM_ASSETS
const file = (name: string) => readFileSync(join(assets!, name))

function survey(ground: Ground, full: boolean) {
  const stage = createArenaplatz(route, ground)
  const { root } = stage
  const fair = createFairgrounds(route.geography, ground)
  try {
    const inspectionResult = inspection(route, true)
    inspectionResult.scan(root)
    const { body, camera, room } = inspectionResult
    const blocked = room!.bins.filter(([s, l, r]) => {
      for (let d = -4; d <= 8; d++)
        if (photoRoom(route, s + d, false) + 0.38 > l || photoRoom(route, s + d, true) + 0.38 > r)
          return true
      return false
    })
    const asphalt = passages(route, { left: 1.3, right: 1.3, floor: 0.001, height: 3 })(root)
    const solid = (m: Mesh) => m.geometry.hasAttribute('finish')
    const free = passages(route, { left: 3.25, right: 3.25, floor: -100, height: 100 })(root, solid)
    const walks = []
    for (const { start, end, group } of cast(route.geography.route)) {
      const sample = (p: { x: number; z: number }, dx: number) => ({
        x: p.x + dx,
        y: ground(p.x, p.z),
        z: p.z,
      })
      const path = new Path([sample(start, -0.001), sample(end, 0.001)], false)
      const hits = passages(path, { left: 0.51, right: 0.51, floor: -0.12, height: 2.4 })(root, solid)
      if (hits.length) walks.push({ group, hits })
    }
    // Running shoes must clear even the outer edges of the wild grass.
    for (const p of layout(route.geography, ground).people) {
      if (p.action !== 'run' || !p.path) continue
      const path = new Path([p, ...p.path], false)
      const hits = passages(path, { left: 0.52, right: 0.52, floor: -0.02, height: 2.1 })(
        root,
        (m) => solid(m) || m.geometry.hasAttribute('shoot'),
      )
      if (hits.length) walks.push({ runner: [p.x, p.z], hits })
    }
    const conflicts = full
      ? overlap(root, gunzipSync(file('nordstadt/stadt.bin')).buffer as ArrayBuffer, [
          readFileSync('src/nordgruen/sites.csv', 'utf8'),
          file('nordgruen/groves.csv').toString(),
        ])
      : null
    // Include all static triangles, even the transparent areas on leaf cards.
    const sights: { s: number; label: string; name: string; at: number[] }[] = []
    for (const s of [1850, 1885, 1910, 33370, 33410, 33450]) {
      const { eye } = rideCamera(route, s, 'chase')
      const origin = new Vector3().copy(eye)
      fair.update(eye.x, eye.z, 24 + s / 7)
      fair.root.updateMatrixWorld()
      const aim = (target: Vector3, label: string) => {
        const ray = new Raycaster(
          origin,
          target.clone().sub(origin).normalize(),
          0,
          origin.distanceTo(target),
        )
        const hit = ray.intersectObjects(root.children, false)[0]
        if (hit) sights.push({ s, label, name: hit.object.name, at: hit.point.toArray() })
      }
      const arena = fair.root.getObjectByName('Arena Düsseldorf')!
      for (const z of [-102, 3.6, 102]) aim(arena.localToWorld(new Vector3(-101, 31, z)), 'Arena ' + z)
      const jet = fair.root.getObjectByName('Düsseldorf · Anflug 05L')!
      if (jet.visible) aim(jet.position, '05L')
      if (s === 1885) {
        expect(jet.visible).toBe(true)
        const { x, z } = fanSpots[3]
        aim(new Vector3(x + 2.1, ground(x + 2.1, z - 2.2) + 3.36, z - 2.2), 'Fahne')
        for (const { group, start } of cast(route.geography.route))
          if (group === 3) aim(new Vector3(start.x, ground(start.x, start.z) + 1.55, start.z), 'Fans')
      }
    }
    expect(body).toEqual([])
    expect(camera).toEqual([])
    expect(blocked).toEqual([])
    expect(asphalt).toEqual([])
    expect(free).toEqual([])
    expect(walks).toEqual([])
    expect(sights).toEqual([])
    if (conflicts) expect(conflicts.overlap).toEqual([])
  } finally {
    stage.dispose()
    fair.dispose()
  }
}
it(
  'clears the rider, cameras, fans and stadium on the offline relief',
  () => survey(relief(route).ground, false),
  60000,
)
it.skipIf(!assets)(
  'fits the DGM1 surface, vegetation and city',
  () => {
    const tiles = Array.from({ length: strips }, (_, i) =>
      decodeStrip(gunzipSync(file('fernrelief/' + i + '.bin')), i),
    ).flat()
    survey(groundSampler({ tiles, width: columns, depth: rows }), true)
  },
  60000,
)

// The two rightmost atlas tiles depict shrubs and young trees. Cast down
// from each root to catch planting on carriageways, bays or footpaths.
it('locates shrubs in the gardens and planted rows', () => {
  const stage = createArenaplatz(circuits.long, () => 0)
  const meshes = stage.root.children as Mesh[]
  const roads = meshes.find((m) => m.geometry.hasAttribute('section'))!
  const { position, uv } = meshes.find((m) => m.geometry.hasAttribute('shoot'))!.geometry.attributes
  const types = roads.geometry.getAttribute('section')
  const seen = new Set<string>()
  const overlaps = new Set<string>()
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  for (let i = 0; i < position.count; i += 4) {
    if (uv.getX(i) < 0.5) continue
    const x = (position.getX(i) + position.getX(i + 2)) * 0.5
    const z = (position.getZ(i) + position.getZ(i + 2)) * 0.5
    const key = x.toFixed(1) + ' ' + z.toFixed(1)
    if (seen.has(key)) continue
    seen.add(key)
    ray.ray.origin.set(x, 5, z)
    for (const hit of ray.intersectObject(roads, false)) {
      const type = types.getW(hit.face!.a)
      if (finishes[type] !== 'soil') overlaps.add(type + ' ' + key)
    }
  }
  stage.dispose()
  expect(seen.size).toBeGreaterThan(600)
  expect([...overlaps]).toEqual([])
}, 30000)
