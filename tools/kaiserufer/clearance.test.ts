import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Mesh, Triangle, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { circuits, type Circuit } from '../../src/world/course'
import { rideCamera } from '../../src/world/rideCamera'
import { relief } from '../../src/world/fallback/relief'
import { groundSampler } from '../../src/terrain/field'
import { heightPlanes } from '../../src/terrain/heightPlanes'
import { north, rhine } from '../../src/terrain/grid'
import { createKaiserufer } from '../../src/kaiserufer'

function check(course: Circuit, ground: (x: number, z: number) => number) {
  const stage = createKaiserufer(course, ground)
  // Index all three LOD ranges, including the thinnest ironwork. Test the
  // triangles themselves, not just pivots or distances to bounding boxes.
  const bins = new Map<number, Triangle[]>()
  const cell = (n: number) => Math.floor(n / 6)
  const key = (x: number, z: number) => x * 65536 + z
  for (const mesh of stage.root.children as Mesh[]) {
    const g = mesh.geometry,
      p = g.getAttribute('position'),
      ix = g.index!
    const point = (i: number) => new Vector3().fromBufferAttribute(p, ix.getX(i))
    for (let i = 0; i < ix.count; i += 3) {
      const a = point(i),
        b = point(i + 1),
        c = point(i + 2)
      const tri = new Triangle(a, b, c)
      if (!tri.getArea()) continue
      const x0 = cell(Math.min(a.x, b.x, c.x) - 3.4),
        x1 = cell(Math.max(a.x, b.x, c.x) + 3.4)
      const z0 = cell(Math.min(a.z, b.z, c.z) - 3.4),
        z1 = cell(Math.max(a.z, b.z, c.z) + 3.4)
      for (let x = x0; x <= x1; x++)
        for (let z = z0; z <= z1; z++) {
          const id = key(x, z)
          let bin = bins.get(id)
          if (!bin) bins.set(id, (bin = []))
          bin.push(tri)
        }
    }
  }
  const pos = new Vector3(),
    nearest = new Vector3()
  let route = Infinity,
    camera = Infinity
  function distance(q: Vector3) {
    let d2 = Infinity
    for (const t of bins.get(key(cell(q.x), cell(q.z))) ?? []) {
      d2 = Math.min(d2, t.closestPointToPoint(q, nearest).distanceToSquared(q))
    }
    return Math.sqrt(d2)
  }
  for (let m = 0; m < course.length; m += 0.5) {
    const p = course.position(m)
    for (const y of [0, 1.15, 2.4]) route = Math.min(route, distance(pos.copy(p).setY(p.y + y)))
    for (const view of ['side', 'wide', 'cockpit', 'chase'] as const) {
      camera = Math.min(camera, distance(pos.copy(rideCamera(course, m, view).eye)))
    }
  }
  stage.dispose()
  expect(route).toBeGreaterThan(3.2)
  expect(camera).toBeGreaterThan(1.05)
  if (process.env.KAISERUFER_METRICS) console.info(course.id, { route, camera })
}

describe.each([circuits.city, circuits.north])('Kaiserufer clearance · $id', (course) => {
  it('keeps the riding corridor and all four cameras clear on the actual fallback mesh', () => {
    check(course, relief(course).ground)
  }, 60000)
  const assets = process.env.STROM_ASSETS
  it.skipIf(!assets)(
    'stays clear with the local NRW terrain heights',
    () => {
      const grid = course.id === 'city' ? rhine : north
      const raw = gunzipSync(readFileSync(join(assets!, 'terrain', grid.file)))
      const planes = heightPlanes(grid.vertices, () => grid.stride)
      planes.write(raw.subarray(4, 4 + grid.vertices * 2))
      check(course, groundSampler(planes.heights, grid))
    },
    60000,
  )
})
