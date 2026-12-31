import { Color, Mesh, Ray, Vector3, Triangle, Group, MeshStandardMaterial } from 'three'
import { expect, it, vi } from 'vitest'
import { offset, Path } from '../world/path'
import { links } from './streets.json'
import { course, field, cost } from './site.fixture'
import { kind } from '../paderborn/life/kit'
import { createHillRoad } from './road'
import { streets } from './sites.json'
import { streetLife } from './streetLife'
import { landscape } from './terrain'
import { district } from './town'

vi.mock('../pack', () => ({ baseOnly: true }))
const step = async () => {}
async function network() {
  const road = { root: new Group(), asphalt: new MeshStandardMaterial({ vertexColors: true }) }
  const town = await district(field, step, { buildings: [], streets }, road)
  // Measure all three materials in one traversal, including shared asphalt.
  town.root.add(...road.root.children.slice())
  return town
}

it('bounds active side streets, paths and lane markings along the whole ride', async () => {
  const town = await network()
  const total = cost(town.root)
  let triangles = 0,
    draws = 0,
    bytes = 0
  for (const m of town.root.children) {
    if (!(m instanceof Mesh)) continue
    for (const name in m.geometry.attributes) bytes += m.geometry.attributes[name].array.byteLength
    bytes += m.geometry.index!.array.byteLength
  }
  for (const p of course.sections(6)) {
    town.update(p.x, p.z)
    let active = 0,
      calls = 0
    for (const m of town.root.children)
      if (m instanceof Mesh && m.visible) {
        active += m.geometry.drawRange.count / 3
        calls++
      }
    triangles = Math.max(triangles, active)
    draws = Math.max(draws, calls)
  }
  console.info({ total, triangles, draws, bytes })
  town.update(-2000, -5000)
  expect(cost(town.root).draws).toBe(0)
  town.dispose()
  expect(triangles).toBeLessThan(55000)
  expect(draws).toBeLessThanOrEqual(16)
  expect(bytes).toBeLessThan(12000000)
}, 15000)

function faces(mesh: Mesh, visit: (face: Triangle, vertex: number) => void) {
  const {
    index,
    attributes: { position },
  } = mesh.geometry
  const face = new Triangle()
  for (let i = 0; i < index!.count; i += 3) {
    const a = index!.getX(i)
    face.setFromAttributeAndIndices(position, a, index!.getX(i + 1), index!.getX(i + 2))
    visit(face, a)
  }
}

type Sample = {
  p: Vector3
  base: number
  top: number
  road: number
  probe: 'network' | 'riding' | 'frontage'
}
const bin = (x: number) => Math.floor(x / 4)
const key = (i: number, j: number) => i + j * 16384

it('checks every projected triangle against the assembled ground, lawns, paved frontages and asphalt', async () => {
  const town = await network()
  const cells = new Map<number, Sample[]>()
  function sample(p: Vector3, top = -Infinity, probe: Sample['probe'] = 'network') {
    const k = key(bin(p.x), bin(p.z))
    if (!cells.has(k)) cells.set(k, [])
    cells.get(k)!.push({ p, base: -Infinity, top, road: Infinity, probe })
  }
  for (const mesh of town.root.children)
    if (mesh instanceof Mesh)
      faces(mesh, (t) => {
        const p = t.getMidpoint(new Vector3())
        sample(p, p.y)
      })
  // Test coverage independently. A missing piece has no triangle of its own.
  for (const points of [...streets.map((r) => r.slice(1)), ...links.map((r) => r.slice(2))]) {
    const nodes = []
    for (let i = 0; i < points.length; i += 2)
      nodes.push({ x: points[i] / 10, z: points[i + 1] / 10, y: 0 })
    const axis = new Path(nodes, false)
    const n = Math.ceil(axis.length / 2)
    for (let i = 0; i < n; i++) {
      const { x, z } = axis.position(((i + 0.5) * axis.length) / n)
      sample(new Vector3(x, 0, z))
    }
  }

  // Cast vertically through actual indexed faces, independently of the
  // projection algorithm. Only compare faces and probes sharing a 4 m cell.
  const ray = new Ray(new Vector3(), new Vector3(0, -1, 0)),
    hit = new Vector3()

  // The slabs on raised islands and squares have their own colours.
  const paving = Math.round(new Color(0xb1a696).r * 255)
  function scan(root: Group, layer: 'base' | 'road' | 'top') {
    for (const mesh of root.children) {
      if (!(mesh instanceof Mesh)) continue
      const surface = mesh.geometry.attributes.surface
      if (layer === 'base' && !surface && mesh.name !== 'Grafenberger Wald und Düsseltal') continue
      if (layer === 'road' && mesh.name !== 'Asphalt') continue
      const color = mesh.geometry.attributes.color
      faces(mesh, (face, vertex) => {
        const { a, b, c } = face
        if (surface && surface.getZ(vertex) !== kind.lawn) {
          if (surface.getZ(vertex) !== kind.slabs || color.array[vertex * 3] !== paving) return
          // Sample the actual paving in the opposite direction too. Road
          // centroids alone can miss a partially covered driveway.
          const p = face.getMidpoint(new Vector3())
          sample(p, -Infinity, 'frontage')
          for (const corner of [a, b, c]) sample(p.clone().lerp(corner, 0.4), -Infinity, 'frontage')
        }
        const x1 = bin(Math.max(a.x, b.x, c.x)),
          z1 = bin(Math.max(a.z, b.z, c.z))
        for (let i = bin(Math.min(a.x, b.x, c.x)); i <= x1; i++)
          for (let j = bin(Math.min(a.z, b.z, c.z)); j <= z1; j++) {
            const probes = cells.get(key(i, j))
            if (!probes) continue
            for (const q of probes) {
              if (q.probe === 'frontage' && mesh.name !== 'Nebenstraßen') continue
              ray.origin.set(q.p.x, 200, q.p.z)
              if (ray.intersectTriangle(a, b, c, false, hit))
                q[layer] = layer === 'road' ? Math.min(q.road, hit.y) : Math.max(q[layer], hit.y)
            }
          }
      })
    }
  }
  const land = await landscape(field, step)
  scan(land.root, 'base')
  land.dispose()
  const life = streetLife(course, field)
  scan(life.root, 'base')
  life.dispose()
  const road = createHillRoad(course, undefined, field.ground)
  scan(road.root, 'road')
  road.dispose()
  // Include gravel and paving in the four-metre riding strip, even
  // on stretches with no overlapping asphalt or path centroid.
  for (const p of course.sections(1))
    for (const side of [-1.9, 0, 1.9]) {
      const { x, y, z } = offset(p, side)
      sample(new Vector3(x, y, z), -Infinity, 'riding')
    }
  scan(town.root, 'top')
  town.dispose()

  let low = Infinity,
    high = -Infinity,
    margin = Infinity,
    clearance = Infinity,
    crossings = 0,
    paved = 0,
    pavingGap = Infinity,
    covered = 0,
    missing = 0,
    samples = 0
  for (const probes of cells.values())
    for (const q of probes) {
      if (q.probe === 'frontage') {
        if (Number.isFinite(q.top)) {
          paved++
          pavingGap = Math.min(pavingGap, q.top - q.p.y)
        }
        continue
      }
      if (q.probe === 'riding') {
        if (Number.isFinite(q.top)) {
          clearance = Math.min(clearance, q.p.y - q.top)
          crossings++
        }
        continue
      }
      samples++
      if (!Number.isFinite(q.top)) {
        missing++
        continue
      }
      const h = q.top - q.base
      low = Math.min(low, h)
      high = Math.max(high, h)
      if (Number.isFinite(q.road)) covered++
      margin = Math.min(margin, q.road - q.top)
    }
  console.info({ low, high, margin, covered, missing, samples, clearance, crossings, paved, pavingGap })
  expect(paved).toBeGreaterThan(2000)
  expect(pavingGap).toBeGreaterThan(0.005)
  expect(crossings).toBeGreaterThan(1000)
  expect(clearance).toBeGreaterThan(0.025)
  expect(missing).toBe(0)
  expect(covered).toBeGreaterThan(20000)
  expect(margin).toBeGreaterThan(0.001)
  expect(low).toBeGreaterThan(0.005)
  expect(high).toBeLessThan(0.056)
}, 30000)
