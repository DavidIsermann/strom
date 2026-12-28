import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Box3, Group, Mesh, Triangle, Vector3 } from 'three'
import { expect, it, vi } from 'vitest'
import buildings from '../../src/city/rhine.json'
import { readRoofs } from '../../src/city/site'
import { createLoerickerBogen } from '../../src/lorickerbogen'
import { createParkLife } from '../../src/rheinpark'
import { decodeField, groundSampler } from '../../src/terrain/field'
import { north } from '../../src/terrain/grid'
import type { Plant } from '../../src/trees'
import { circuits } from '../../src/world/course'
import { relief } from '../../src/world/fallback/relief'
import { Path } from '../../src/world/path'
import { plantBanks } from '../../src/world/planting'
import { passages } from '../clearance/passages'

const course = circuits.north
const assets = process.env.STROM_ASSETS
const plants: Plant[] = []
vi.mock('../../src/trees', () => ({
  createTrees(input: Plant[]) {
    plants.length = 0
    plants.push(...input)
  },
}))

function terrain(full: boolean) {
  if (!full) return relief(course).ground
  const data = gunzipSync(readFileSync(join(assets!, 'terrain', north.file)))
  return groundSampler(decodeField(data, north).heights, north)
}

it('leaves other routes alone, including asset creation', () => {
  const ground = vi.fn(() => 5)
  for (const other of [circuits.city, circuits.havel, circuits.long]) {
    const stage = createLoerickerBogen(other, ground)
    stage.update(-2100, -2050, 0)
    expect(stage.root.children).toHaveLength(0)
    stage.dispose()
  }
  expect(ground).not.toHaveBeenCalled()
})

// Projected OSM reference nodes (© OpenStreetMap contributors, ODbL 1.0).
// Catch a changed alignment or an accidental placement on the other bank.
it('keeps the survey sites on the exclusive lower and upper paths', () => {
  const stage = createLoerickerBogen(course, () => 5)
  try {
    for (const [name, x, z, tolerance] of [
      ['Gartentor', -844.4, -1447.05, 2.1],
      ['Rheinradweg an der Nordbrücke', -1056.98, -1666.95, 2.1],
      ['Erlebnisweg Rheinschiene', -1239.85, -1829.65, 1],
      ['Myriadenstein', -1556.16, -2022.15, 1],
      ['Strandbad · Rheinseite', -1824.61, -2170.81, 1.8],
      ['Altarm · Durchlass', -2698.19, -2561.03, 4],
      ['Sporthafen', -2680.08, -2362.47, 6.3],
      ['Sonnendeck', -2541.55, -2283.96, 2],
      ['Strandbad · Deichzugang', -2063.96, -2037, 1],
      ['Niederkasseler Deich · Blaue Zeder', -1415.3, -1549.4, 1],
    ] as const) {
      const mesh = stage.root.getObjectByName(name) as Mesh
      const pos = mesh.geometry.getAttribute('position')
      let nearest = Infinity
      for (let i = 0; i < pos.count; i++)
        nearest = Math.min(nearest, Math.hypot(pos.getX(i) - x, pos.getZ(i) - z))
      expect(nearest, name).toBeLessThan(tolerance)
      stage.update(x, z, 0)
      expect(mesh.visible).toBe(true)
      expect(mesh.geometry.drawRange.count).toBe(mesh.geometry.index!.count)
    }
    const p = course.position(0)
    stage.update(p.x, p.z, 1)
    expect(stage.root.visible).toBe(false)
  } finally {
    stage.dispose()
  }
})

function buildingEdges(meshes: Mesh[]) {
  // Follow roof boundaries rather than a large upright box around an oblique
  // building. The boxes only select candidate pairs.
  for (const row of buildings)
    for (const { outside } of readRoofs(row)) {
      const bounds = new Box3().setFromPoints(outside.map((p) => new Vector3().copy(p)))
      bounds.min.y = -20
      bounds.max.y = 40
      bounds.expandByScalar(0.35)
      for (const mesh of meshes) {
        if (!bounds.intersectsBox(mesh.geometry.boundingBox!)) continue
        const outline = new Path(outside.map((p) => ({ ...p, y: 0 })))
        expect(passages(outline, { left: 0.32, right: 0.32, floor: -20, height: 40 })(mesh)).toEqual([])
      }
    }
}

for (const full of [false, true])
  it.skipIf(full && !assets)(
    'checks the complete geometry on ' + (full ? 'DGM1' : 'fallback'),
    () => {
      const ground = terrain(full)
      const start = process.cpuUsage()
      const stage = createLoerickerBogen(course, ground)
      const cpu = process.cpuUsage(start)
      const park = createParkLife(course, ground)
      const scene = new Group()
      scene.add(stage.root)
      try {
        const meshes = stage.root.children.filter((m): m is Mesh => m instanceof Mesh)
        expect(meshes.length).toBeGreaterThan(12)
        expect(new Set(meshes.map((m) => m.material)).size).toBe(1)
        expect(!!stage.root.getObjectByName('Niederkasseler Deich · Treppe')).toBe(full)
        // Includes all static index prefixes. Keep even low props clear of the
        // shoulders, moving chase/side cameras and the full horizontal orbit.
        expect(
          passages(course, { left: 3.06, right: 3.06, floor: -12, height: 12 })(stage.root),
        ).toEqual([])
        for (const p of park.people) {
          if (p.path)
            expect(
              passages(new Path([p, ...p.path], false), {
                left: 1.15,
                right: 1.15,
                floor: -0.4,
                height: 2.4,
              })(stage.root),
            ).toEqual([])
          else
            for (const m of meshes)
              expect(m.geometry.boundingBox!.distanceToPoint(new Vector3().copy(p))).toBeGreaterThan(2)
        }
        buildingEdges(meshes)
        plantBanks(course, ground)
        expect(plants.length).toBeGreaterThan(1000)
        const trunks = plants
          .filter((p) => p.kind !== 'bush')
          .map(
            (p) =>
              new Box3(
                new Vector3(p.x - 0.32, p.y, p.z - 0.32),
                new Vector3(p.x + 0.32, p.y + 3.5, p.z + 0.32),
              ),
          )
        const tri = new Triangle()
        const conflicts = new Set<string>()
        let bytes = 0,
          total = 0
        for (const mesh of meshes) {
          const geo = mesh.geometry,
            pos = geo.getAttribute('position'),
            index = geo.index!
          const local = trunks.filter((box) => box.intersectsBox(geo.boundingBox!))
          expect(mesh.castShadow).toBe(false)
          expect(geo.boundingSphere!.radius).toBeLessThan(90)
          expect(geo.getAttribute('uv').count).toBe(pos.count)
          bytes +=
            index.array.byteLength +
            Object.values(geo.attributes).reduce((sum, a) => sum + a.array.byteLength, 0)
          total += index.count / 3
          for (let i = 0; i < index.count; i += 3) {
            tri.setFromAttributeAndIndices(pos, index.getX(i), index.getX(i + 1), index.getX(i + 2))
            if (!(tri.getArea() > 0)) throw Error(mesh.name + ' degenerate triangle ' + i)
            for (const box of local)
              if (box.intersectsTriangle(tri))
                conflicts.add(mesh.name + ' ' + box.min.x.toFixed(2) + ' ' + box.min.z.toFixed(2))
          }
        }
        let peak = 0,
          triangles = 0
        for (let s = 0; s < course.length; s += 2) {
          const { x, z } = course.at(s)
          stage.update(x, z, s / 8)
          const active = meshes.filter((m) => m.visible)
          peak = Math.max(peak, active.length)
          triangles = Math.max(
            triangles,
            active.reduce((a, m) => a + m.geometry.drawRange.count / 3, 0),
          )
        }
        if (process.env.STROM_REPORT)
          console.info({
            full,
            cells: meshes.length,
            bytes,
            total,
            peak,
            triangles,
            cpu,
            conflicts: [...conflicts],
          })
        expect(bytes).toBeLessThan(2 * 1024 * 1024)
        expect(peak).toBeGreaterThan(0)
        expect(peak).toBeLessThanOrEqual(8)
        expect(triangles).toBeLessThan(15000)
        expect(stage.root.visible).toBe(false)
        expect([...conflicts]).toEqual([])
      } finally {
        stage.dispose()
        park.dispose()
      }
      expect(scene.children).toHaveLength(0)
      expect(stage.root.children).toHaveLength(0)
    },
    30000,
  )
