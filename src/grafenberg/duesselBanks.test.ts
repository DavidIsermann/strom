import { Group, InstancedMesh, Mesh, Triangle, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { disposeGroup } from '../world/geometry'
import { Path } from '../world/path'
import { buildingGround } from './buildingGround'
import { duesselBanks } from './duesselBanks'
import { duesselBridges } from './duesselBridges'
import { plotTriangles } from './pathsLawns'
import { water } from './ponds.json'
import { course, field } from './site.fixture'
import { buildings, streets, walks } from './sites.json'
import { garages, links, walks as footpaths, widths } from './streets.json'
import { grain } from './terrain'
import { trees } from './wood.json'

const plants = duesselBanks(field)
const ground = buildingGround(field)
// Full shrub including wind, or widest flared trunk below the branches.
const feet = plants.map((p) => ({
  centre: new Vector3(p.x, 0, p.z),
  radius: p.height * (p.kind === 'bush' ? 1.43 : 0.067),
}))

it('fills distinct gaps along the Düssel, with the whole root ring below the bank', () => {
  const crowns = plants.filter((p) => p.kind === 'plane')
  expect(crowns).toHaveLength(54)
  expect(plants.length - crowns.length).toBe(128)
  const existing = trees.filter(([x, z]) => x > 31000 && x < 36000 && z > -14500 && z < -10000)
  for (const p of crowns) {
    for (const [x, z] of existing)
      if (Math.hypot(p.x - x / 10, p.z - z / 10) <= 4)
        throw new Error('Duplicate crown at ' + [p.x, p.z])
    existing.push([p.x * 10, p.z * 10])
  }
  for (const { x, y, z, kind, height } of plants) {
    const radius = height * (kind === 'bush' ? 0.12 : 0.067)
    let low = Infinity
    for (let i = 0; i < 64; i++) {
      const angle = (i * Math.PI) / 32
      low = Math.min(low, ground(x + radius * Math.cos(angle), z + radius * Math.sin(angle)))
    }
    // The inclined shrub stems start with a tilted cut. The river is at 10 m.
    expect(low).toBeGreaterThan(10)
    expect(y + (kind === 'bush' ? 0.017 * height : 0)).toBeLessThan(low)
    expect(ground(x, z) - y).toBeLessThan(0.18 * height)
  }
})

it('leaves the riding shoulder and side paths clear', () => {
  const measured = new Map(widths.map(([i, dm]) => [i, dm / 10]))
  function way(row: number[], width: number) {
    const nodes = []
    for (let i = 0; i < row.length; i += 2) nodes.push({ x: row[i] / 10, y: 0, z: row[i + 1] / 10 })
    const axis = new Path(nodes, false)
    for (const { centre, radius } of feet)
      if (axis.project(centre).separation <= width / 2 + radius)
        throw new Error('Blocked path at ' + centre.toArray())
  }
  streets.forEach(([w, ...row], i) => way(row, measured.get(i) ?? w))
  for (const [dm, , ...row] of links) way(row, dm / 10)
  for (const row of [...walks, ...footpaths]) way(row, 2.1)
  for (const { centre, radius } of feet) {
    const { distance, separation } = course.project(centre)
    expect(distance).toBeGreaterThan(2690)
    expect(distance).toBeLessThan(3168)
    expect(separation - radius).toBeGreaterThan(3.75)
  }
})

it('keeps both bridge approaches and the river open and crowns away from buildings', () => {
  const closest = new Vector3()
  function clear(face: Triangle, houses = false) {
    for (const [i, { centre, radius }] of feet.entries()) {
      const r = houses ? Math.max(radius, plants[i].height * 0.67) : radius
      if (face.closestPointToPoint(centre, closest).distanceToSquared(centre) < r * r)
        throw new Error('Overlap at ' + centre.toArray())
    }
  }
  const point = ({ x, z }: { x: number; z: number }) => new Vector3(x, 0, z)
  for (const { rings } of water)
    for (const [a, b, c] of plotTriangles(rings[0])) clear(new Triangle(point(a), point(b), point(c)))
  for (const row of [...buildings.map((r) => r.slice(2)), ...garages.map((r) => r.slice(1))]) {
    if (row[0] < 31000 || row[0] > 36500 || row[1] < -15000 || row[1] > -9500) continue
    for (const [a, b, c] of plotTriangles(row)) clear(new Triangle(point(a), point(b), point(c)), true)
  }
  const root = new Group()
  duesselBridges(root, ground, grain(251, 0.51))
  root.updateMatrixWorld()
  root.traverse((mesh) => {
    if (!(mesh instanceof Mesh) || mesh instanceof InstancedMesh) return
    const p = mesh.geometry.attributes.position
    const vertex = (i: number) =>
      new Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).setY(0)
    for (let i = 0; i < p.count; i += 3) clear(new Triangle(vertex(i), vertex(i + 1), vertex(i + 2)))
  })
  disposeGroup(root)
})
