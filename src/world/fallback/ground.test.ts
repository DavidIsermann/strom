import { Raycaster, Texture, TextureLoader, Vector3 } from 'three'
import { afterEach, expect, it, vi } from 'vitest'
import { circuits } from '../course'
import { createFallback } from '../ground'
import { offset } from '../path'

afterEach(() => vi.restoreAllMocks())

it.each([
  { id: 'city', stations: [4305, 4041, 8214] },
  { id: 'north', stations: [6300, 7889, 8317] },
  { id: 'long', stations: [19688, 28159, 31460, 4610] },
] as const)('supports the $id road and verges on one surface', ({ id, stations }) => {
  vi.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture<HTMLImageElement>())
  const course = circuits[id]
  const terrain = createFallback(course)
  try {
    // At the old peaks, the narrow bank and both underpasses, test the
    // rendered triangles too. No missing or overlapping banks at the edges.
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
    for (const s of stations) {
      for (const lateral of [-2.35, 0, 2.35]) {
        const { x, y, z } = offset(course.at(s), lateral)
        ray.ray.origin.set(x, y + 100, z)
        const hits = ray.intersectObject(terrain.root)
        const where = `${s} m, ${lateral} m across`
        expect(hits.length, where).toBeGreaterThan(0)
        for (const { point } of hits) {
          expect(point.y, where).toBeLessThan(y - 0.06)
          expect(point.y, where).toBeGreaterThan(y - 0.55)
          expect(point.y, where).toBeCloseTo(terrain.ground(x, z), 3)
        }
      }
    }

    // Include low and high ground, the lap seam and every ramp transition.
    // A flat or deeply trenched replacement also has to fail this test.
    let low = Infinity,
      high = -Infinity
    for (const p of course.sections(4)) {
      if (course.viaduct(p.distance)) continue
      for (const side of [-2.35, 0, 2.35]) {
        const { x, z } = offset(p, side)
        const drop = p.y - terrain.ground(x, z)
        low = Math.min(low, drop)
        high = Math.max(high, drop)
      }
    }
    expect(low).toBeGreaterThan(0.06)
    expect(high).toBeLessThan(0.55)
  } finally {
    terrain.dispose()
  }
})
