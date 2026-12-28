import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Box3, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3, type Object3D } from 'three'
import { expect, it } from 'vitest'
import { passages } from '../../tools/clearance/passages'
import { columns, decodeStrip, groundSampler, rows, strips } from '../fernrelief/field'
import { createFerry, exclusions as ferrySites } from '../ferry'
import { terminals } from '../ferry/crossing'
import { approach } from '../ferry/shore'
import { createOldTowns, exclusions as historic } from '../kaiserswerth'
import { exclusions as port } from '../krefeld'
import * as geography from '../long-course'
import { createFairgrounds, exclusions as fair } from '../messe'
import { clearance } from '../nordstadt/clearance'
import { readTiles } from '../nordstadt/tiles'
import type { Pedestrian } from '../promenade-people'
import { horizontal, Path, type XYZ } from '../world/path'
import { layout, type Ground } from './layout'
import { promenade } from './promenade'

const cache = process.env.NORTH_ASSETS
function localGround(): Ground {
  const tiles = Array.from({ length: strips }, (_, i) =>
    decodeStrip(gunzipSync(readFileSync(join(cache!, 'fernrelief', i + '.bin'))), i),
  ).flat()
  return groundSampler({ tiles, width: columns, depth: rows })
}

// Full mesh triangles against continuous 1.04 m wide walking corridors.
// Include the space in front of a stationary visitor for hands and shoes.
// passages adds another 32 cm at both ends and tests hidden LOD details too.
function free(people: Pedestrian[], root: Object3D) {
  root.updateMatrixWorld(true)
  for (const p of people) {
    const reach = p.action === 'sit' ? 0.53 : 0.22
    const front = { x: p.x - reach * Math.sin(p.heading), z: p.z - reach * Math.cos(p.heading), y: p.y }
    const path = new Path([p, ...(p.path ?? [front])], false)
    const box = new Box3()
      .setFromPoints(path.points.map((q) => new Vector3().copy(q)))
      .expandByScalar(2.2)
    const check = passages(path, { left: 0.52, right: 0.52, floor: -0.02, height: 2.1 })
    const hits = check(root, (mesh) => {
      const g = mesh.geometry
      if (!g.boundingBox) g.computeBoundingBox()
      return box.intersectsBox(g.boundingBox!.clone().applyMatrix4(mesh.matrixWorld))
    })
    expect(hits, p.action + ' at ' + p.x + ', ' + p.z).toEqual([])
  }
}

it('keeps rails, lamp posts, stairs, houses and the ferry queue clear at all times', () => {
  const ground = cache ? localGround() : () => 3
  const { people } = layout(geography, ground)
  const town = createOldTowns(geography, ground)
  const ferry = createFerry(geography, ground)
  const grounds = createFairgrounds(geography, ground)
  try {
    free(people, town.root)
    free(people, grounds.root)
    const east = terminals(geography)[1]
    ferry.update(east.x, east.z, 211)
    free(people, ferry.root)
    const slipway = approach(east, ground)
    const queue = new Path(
      Array.from({ length: slipway.length + 1 }, (_, s) => {
        const [x, y, z] = slipway.at(s)
        return { x: east.x + x * east.dz + z * east.dx, y, z: east.z - x * east.dx + z * east.dz }
      }),
      false,
    )
    const gaps = people.map((p) => queue.project(p).separation)
    expect(gaps.filter((gap) => gap < 12)).toHaveLength(2)
    expect(Math.min(...gaps)).toBeGreaterThan(5.5)
  } finally {
    grounds.dispose()
    town.dispose()
    ferry.dispose()
  }
}, 15000)

it('keeps furniture off both wheel paths and supports the seated pose at 46 cm', () => {
  const { people, road, benches } = layout(geography, () => 4)
  const scene = promenade(road, benches)
  try {
    expect(passages(road, { left: 1.32, right: 1.32, floor: -0.08, height: 2.1 })(scene.root)).toEqual(
      [],
    )
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 1)
    for (const p of people.filter((p) => p.action === 'sit')) {
      for (const reach of [0, 0.53]) {
        ray.ray.origin.set(
          p.x - reach * Math.sin(p.heading),
          p.y + 0.75,
          p.z - reach * Math.cos(p.heading),
        )
        const top = ray.intersectObject(scene.root)[0].point.y
        expect(top - p.y).toBeCloseTo(reach ? 0 : 0.46, 2)
      }
    }
  } finally {
    scene.dispose()
  }
})

it.skipIf(!cache)(
  'fits the cached terrain and the complete Nordstadt facades',
  () => {
    const ground = localGround()
    const { people, road, benches } = layout(geography, ground)
    const bytes = gunzipSync(readFileSync(join(cache!, 'nordstadt/stadt.bin')))
    const { tiles } = readTiles(
      Uint8Array.from(bytes).buffer,
      ground,
      clearance(geography, [...port, ...historic, ...fair, ...ferrySites]),
    )
    const city = new Group()
    const material = new MeshBasicMaterial()
    for (const t of tiles) city.add(new Mesh(t.geometry, material))
    const scene = promenade(road, benches)
    try {
      free(people, city)
      const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 1)
      let worst = 0
      function probe(p: XYZ) {
        ray.ray.origin.set(p.x, p.y + 0.25, p.z)
        const paving = ray.intersectObject(scene.root)[0]?.point.y ?? -Infinity
        const floor = Math.max(ground(p.x, p.z), paving)
        worst = Math.max(worst, Math.abs(p.y - floor))
      }
      for (const p of people) {
        if (p.action === 'sit') continue
        probe(p)
        if (p.path) {
          const path = new Path([p, ...p.path], false)
          for (const q of path.sections(0.25)) probe(q)
        }
      }
      expect(worst).toBeLessThan(0.02)
      for (const b of benches)
        expect(people.some((p) => p.action === 'sit' && horizontal(b, p) < 0.5)).toBe(true)
    } finally {
      scene.dispose()
      material.dispose()
      for (const t of tiles) t.geometry.dispose()
    }
  },
  20000,
)
