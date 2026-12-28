import * as T from 'three'
import { afterEach, expect, it, vi } from 'vitest'
import { atLevel, stations } from '../../src/quayside/profile'
import { circuits } from '../../src/world/course'
import { kinds, lightField } from '../../src/world/lamplight'
import type { XYZ } from '../../src/world/path'
import { createQuay } from '../../src/world/quay'
import { pool, visited, type Lamp } from './model'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

type Face = { p: XYZ; n: XYZ; area: number }
/** Every triangle of a surface, with the normal its viewer sees. */
function* faces(mesh: T.Mesh, viewer: (p: XYZ) => XYZ): Generator<Face> {
  const { position } = mesh.geometry.attributes
  const index = mesh.geometry.index!
  const [a, b, c, n, p] = Array.from({ length: 5 }, () => new T.Vector3())
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(position, index.getX(i))
    b.fromBufferAttribute(position, index.getX(i + 1))
    c.fromBufferAttribute(position, index.getX(i + 2))
    p.copy(a).add(b).add(c).divideScalar(3)
    n.subVectors(b, a).cross(c.sub(a))
    const area = n.length() / 2
    if (area < 1e-6) continue
    n.normalize()
    // The stone is double-sided. Three turns its normal towards the camera.
    const { x, y, z } = viewer(p)
    if (n.x * (x - p.x) + n.y * (y - p.y) + n.z * (z - p.z) < 0) n.negate()
    yield { p: { ...p }, n: { ...n }, area }
  }
}

it('keeps the river side of the flood wall out of the light behind it', () => {
  vi.spyOn(T.TextureLoader.prototype, 'load').mockImplementation(() => new T.Texture<HTMLImageElement>())
  const context = new Proxy({}, { get: () => () => {} })
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
  const course = circuits.city
  const quay = createQuay(course)
  const { first, last, at } = stations(course)
  const sides = Array.from({ length: last - first }, (_, i) => at(first + i))
  /** Metres behind the river face of the wall, towards the city. */
  const behind = (p: XYZ) => {
    const side = sides.reduce((a, b) =>
      Math.hypot(a.p.x - p.x, a.p.z - p.z) < Math.hypot(b.p.x - p.x, b.p.z - p.z) ? a : b,
    )
    const o = atLevel(side, 0, 0),
      q = atLevel(side, 1, 0)
    return { side, depth: (p.x - o.x) * (q.x - o.x) + (p.z - o.z) * (q.z - o.z) }
  }
  const upper = new Set(quay.lamps.filter((l) => behind(l).depth > 0).map((l) => Math.fround(l.x)))
  const field = lightField(quay.lamps)
  const light = ({ p, n }: Face, from: 'upper' | 'lower', facing = n) =>
    visited(field, p.x, p.z)
      .filter((l) => upper.has(l.x) === (from === 'upper'))
      .reduce((sum, l) => sum + pool(l, p, facing), 0)
  /** The former sum, which took every surface for paving. */
  const blind = ({ p }: Face, from: 'upper' | 'lower') =>
    visited(field, p.x, p.z)
      .filter((l: Lamp) => l.kind === kinds.street && upper.has(l.x) === (from === 'upper'))
      .reduce((sum, l) => sum + pool(l, p), 0)
  const find = (name: string) => quay.root.getObjectByName(name) as T.Mesh
  const reported = (p: XYZ) => {
    const { side, depth } = behind(p)
    return { depth, here: side.p.distance >= 690 && side.p.distance < 780 }
  }

  const river = { area: 0, before: 0, after: 0, most: 0, relief: 0, lower: 0 }
  let parapet = 0
  for (const face of faces(find('Hochwassermauer'), (p) => ({ ...behind(p).side.p, y: p.y }))) {
    const { depth, here } = reported(face.p)
    if (!here || Math.abs(face.n.y) > 0.1 || depth > 0.1) continue
    const before = blind(face, 'upper')
    river.area += face.area
    river.before += before * face.area
    river.after = Math.max(river.after, light(face, 'upper'))
    river.most = Math.max(river.most, before)
    river.lower = Math.max(river.lower, light(face, 'lower'))
    // A stone tilted by its normal map would still catch the light.
    const { x, y, z } = new T.Vector3(face.n.x, 0.6, face.n.z).normalize()
    river.relief = Math.max(river.relief, light(face, 'upper', { x, y, z }))
  }
  const above = (p: XYZ) => ({ ...p, y: p.y + 9 })
  for (const face of faces(find('Hochwassermauer'), (p) => atLevel(behind(p).side, 5, 0))) {
    const { depth, here } = reported(face.p)
    if (!here || Math.abs(face.n.y) > 0.1 || depth < 0.4) continue
    expect(light(face, 'upper')).toBeCloseTo(blind(face, 'upper'), 3)
    parapet = Math.max(parapet, light(face, 'upper'))
  }
  const paving = { faces: 0, change: 0, most: 0 }
  for (const name of ['Wellenpflaster', 'Kaiabdeckung', 'Mauerkronen'])
    for (const face of faces(find(name), above)) {
      if (face.n.y < 0.9) continue
      paving.faces++
      for (const from of ['upper', 'lower'] as const) {
        paving.most = Math.max(paving.most, light(face, from))
        paving.change = Math.max(paving.change, Math.abs(light(face, from) - blind(face, from)))
      }
    }
  console.info(
    JSON.stringify({ upper: upper.size, river, mean: river.before / river.area, parapet, paving }),
  )
  quay.dispose()
  field.dispose()
  expect(river.area).toBeGreaterThan(200)
  expect(river.most).toBeGreaterThan(0.5)
  expect(river.after).toBe(0)
  expect(river.relief).toBeGreaterThan(0.2)
  // The lamps on the quay stand too far away to reach this stretch.
  expect(river.lower).toBe(0)
  expect(parapet).toBeGreaterThan(0.5)
  expect(paving.faces).toBeGreaterThan(500)
  expect(paving.most).toBeGreaterThan(0.9)
  expect(paving.change).toBeLessThan(1e-6)
})
