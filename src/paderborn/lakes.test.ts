import * as T from 'three'
import { describe, expect, it, vi } from 'vitest'
import { circuits } from '../world/course'
import { finishGeometry } from '../world/finishLine/model'
import { placement } from '../world/finishLine/placement'
import { offset } from '../world/path'
import { overpasses } from './lake-crossings.json'
import { underpasses } from './underpasses'
import { createField } from './lakeField'
import grid from './lake-relief.json'
import { water } from './lakes.json'
import { lakeGeometry } from './lakes'
import { shoreline } from './shore'
import { landscape } from './lakeTerrain'

// The roadside signs need a canvas and are separate from the bridge structure.
vi.mock('./signs', () => ({ signposts: () => {} }))

const course = circuits.seentour
const field = createField(course, grid, water)

// Shoelace area in square metres for a ring stored in decimetres.
function area(coords: number[]) {
  let total = 0
  for (let i = 0; i < coords.length; i += 2) {
    const next = (i + 2) % coords.length
    total += coords[i] * coords[next + 1] - coords[i + 1] * coords[next]
  }
  return Math.abs(total) / 200
}

describe('Seentour · water levels, islands and bridges', () => {
  it('cuts the same openings in the surface and ground, even across a tile boundary', () => {
    const lakes = [
      {
        level: 31,
        rings: [
          [0, 0, 1000, 0, 1000, 1000, 0, 1000],
          [350, 350, 350, 650, 650, 650, 650, 350],
        ],
      },
      { level: -24, rings: [[1010, 0, 2000, 0, 2000, 1000, 1010, 1000]] },
    ]
    const { bed } = shoreline(grid, lakes)
    const { geo, levelAt } = lakeGeometry(lakes)
    try {
      expect(bed(22, 50, 8)).toBeLessThan(3.1)
      expect(bed(50, 50, 8)).toBe(8)
      expect(bed(102, 50, 8)).toBeLessThan(-2.4)
      expect(bed(220, 50, 8)).toBe(8)
      expect(levelAt(new T.Vector3(36, 9, 50))).toBe(3.1)
      expect(levelAt(new T.Vector3(103, 9, 50))).toBe(-2.4)
      const mesh = new T.Mesh(geo, new T.MeshBasicMaterial())
      const ray = new T.Raycaster(new T.Vector3(50, 10, 50), new T.Vector3(0, -1, 0))
      expect(ray.intersectObject(mesh)).toHaveLength(0)
      ray.ray.origin.x = 22
      expect(ray.intersectObject(mesh)[0].point.y).toBeCloseTo(3.1)
      mesh.material.dispose()
    } finally {
      geo.dispose()
    }
  })

  it('triangulates every surveyed sheet without filling its holes or joining different levels', () => {
    const { geo, basins } = lakeGeometry(water)
    try {
      expect(water.length).toBeGreaterThan(70)
      expect(basins.length).toBeGreaterThan(water.length)
      const indices = geo.getIndex()!
      const positions = geo.getAttribute('position')
      const byHeight = new Map<number, number>()
      const a = new T.Vector3(),
        b = new T.Vector3(),
        c = new T.Vector3()
      for (let k = 0; k < indices.count; k += 3) {
        a.fromBufferAttribute(positions, indices.getX(k))
        b.fromBufferAttribute(positions, indices.getX(k + 1))
        c.fromBufferAttribute(positions, indices.getX(k + 2))
        if (a.y !== b.y || b.y !== c.y) throw Error('sloping water triangle')
        const level = Math.round(a.y * 10)
        const surface = b.sub(a).cross(c.sub(a)).y / 2
        if (surface < -0.001) throw Error('downward face at ' + level)
        byHeight.set(level, (byHeight.get(level) ?? 0) + surface)
      }
      const expected = new Map<number, number>()
      for (const {
        level,
        rings: [outer, ...holes],
      } of water) {
        const surface = area(outer) - holes.reduce((sum, h) => sum + area(h), 0)
        expected.set(level, (expected.get(level) ?? 0) + surface)
      }
      expect(byHeight.size).toBe(expected.size)
      for (const [level, size] of expected) {
        // GPU positions are 32-bit floats at up to 6.3 km from the origin.
        expect(Math.abs(byHeight.get(level)! - size)).toBeLessThan(0.25 + 0.00001 * size)
      }
    } finally {
      geo.dispose()
    }
  })

  it('keeps the Thune below the canal and its culvert covered by the cycle path', () => {
    const { geo } = lakeGeometry(water)
    const mesh = new T.Mesh(geo, new T.MeshBasicMaterial())
    const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0))
    const level = (x: number, z: number) => {
      ray.ray.origin.set(x, 12, z)
      return ray.intersectObject(mesh)[0]?.point.y
    }
    try {
      // The visible reaches of 33508575 and 916863103 end at the buried 106287152.
      expect(level(-4613, -4299)).toBeCloseTo(-4.4)
      expect(level(-4617.5, -4270)).toBeCloseTo(-4.4)
      expect(level(-4615, -4284.5)).toBeCloseTo(-2.5)
      const p = course.at(15251)
      expect(level(p.x, p.z)).toBeUndefined()
      expect(p.y - field.ground(p.x, p.z)).toBeLessThan(0.15)
    } finally {
      mesh.material.dispose()
      geo.dispose()
    }
  })

  it('leaves a mapped channel below every deck, including the six crossings mapped as lines', () => {
    const { geo } = lakeGeometry(water)
    const mesh = new T.Mesh(geo, new T.MeshBasicMaterial())
    const ray = new T.Raycaster()
    const down = new T.Vector3(0, -1, 0)
    try {
      for (const { from, to, name } of course.geography.spans) {
        let below = 0
        for (let s = from; s < to; s += 0.5) {
          const p = course.at(s)
          ray.set(new T.Vector3(p.x, p.y, p.z), down)
          const hit = ray.intersectObject(mesh)[0]
          if (!hit) continue
          expect(hit.distance, name).toBeGreaterThan(0.5)
          if (field.ground(p.x, p.z) < hit.point.y) below++
        }
        expect(below, name).toBeGreaterThan(0)
      }
    } finally {
      mesh.material.dispose()
      geo.dispose()
    }
  })

  it('keeps the banks below both wheel tracks at every sample', () => {
    let peak = -Infinity
    for (const s of course.distances) {
      for (const side of [-1.6, 0, 1.6]) {
        const p = offset(course.at(s), side)
        peak = Math.max(peak, field.ground(p.x, p.z) - p.y)
      }
    }
    expect(peak).toBeLessThan(0)
  })
})

it('leaves both lanes of Dubelohstraße open under the B 1 and the verge below the asphalt', async () => {
  const structures = underpasses(course, field)
  const terrain = await landscape(field, async () => {})
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0), 0, 12)
  try {
    structures.root.updateMatrixWorld(true)
    terrain.root.updateMatrixWorld(true)
    // Look along both OSM carriageways at driver height, across the skew abutment.
    for (const [x, z, endX, endZ] of [
      [-1298, -2084.1, -1276.8, -2039.7],
      [-1301.9, -2112.9, -1282.3, -2066.3],
    ]) {
      ray.ray.origin.set(x, field.ground(x, z) + 1.6, z)
      ray.ray.direction.set(endX - x, 0, endZ - z)
      ray.far = ray.ray.direction.length()
      ray.ray.direction.normalize()
      expect(ray.intersectObject(structures.root)).toHaveLength(0)
    }
    ray.ray.direction.set(0, -1, 0)
    // A 3 m terrain mesh interpolated the verge 11 cm above the road at this edge.
    const x = -1288.96,
      z = -2090.89
    ray.ray.origin.set(x, 14, z)
    const [ground] = ray.intersectObject(terrain.root)
    expect(ground.point.y).toBeLessThan(field.ground(x, z) + 0.04)
  } finally {
    structures.dispose()
    terrain.dispose()
  }
})

it('supports both finish masts through the west approach to Heierswall', () => {
  for (let s = 25728; s <= 25751; s += 0.5) {
    const { masts } = placement(course, s, field.ground)
    expect(masts, s + ' m').toHaveLength(2)
    // Keep the pair together, including the half-metre step off the bridge joint.
    expect(masts[0].section.distance).toBe(masts[1].section.distance)
    expect(Math.abs(masts[0].section.distance - s)).toBeLessThanOrEqual(0.5)
  }
})

it('keeps the tops of both finish banners below each overhead road and railway', () => {
  const structures = underpasses(course, field)
  const finish = finishGeometry()
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 1, 0), 0, 14)
  try {
    structures.root.updateMatrixWorld(true)
    for (const { name, at } of overpasses) {
      const place = placement(course, at, field.ground)
      expect(place.masts, name).toHaveLength(2)
      finish.write(course, place)
      const positions = finish.geometry.getAttribute('position')
      let top = -Infinity
      // The mesh places the quads for both banners before the road strip.
      for (let i = 0; i < finish.triangles.masts * 2; i++) top = Math.max(top, positions.getY(i))
      for (const { section, pole } of place.masts) {
        const base = offset(section, pole)
        ray.ray.origin.set(base.x, base.y + 0.5, base.z)
        const [beam] = ray.intersectObject(structures.root)
        expect(beam, name).toBeDefined()
        expect(beam.point.y - top, name).toBeGreaterThan(0.05)
      }
    }
  } finally {
    structures.dispose()
    finish.geometry.dispose()
  }
})
