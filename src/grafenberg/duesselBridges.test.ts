import { Group, Raycaster, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { disposeGroup } from '../world/geometry'
import { mix } from '../world/path'
import { buildingGround } from './buildingGround'
import { duesselBridges } from './duesselBridges'
import { course, field, cost } from './site.fixture'

function bridges() {
  const root = new Group()
  const updates = duesselBridges(root, buildingGround(field))
  root.updateMatrixWorld()
  return {
    root,
    at(s: number) {
      const { x, z } = course.at(s)
      for (const update of updates) update(x, z)
    },
  }
}

it('carries both paths and the carriageway over the Düssel, with open water below', () => {
  const { root } = bridges()
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  // OSM bridge axes, independent of the skewed outline. Test beyond the
  // mapped ends too, where the normal ground projection slides into the cut.
  for (const [ax, az, bx, bz, start, low, high] of [
    [3223.06, -1336.1, 3239.41, -1309.91, -5, 13.4, 13.8],
    [3216.33, -1338.6, 3231.83, -1313.15, -5, 13.45, 13.95],
    [3414.46, -1170.52, 3403.95, -1157.81, 1, 11.9, 12.65],
  ]) {
    let last = 0
    for (let i = start; i <= 105; i++) {
      const x = mix(ax, bx, i / 100),
        z = mix(az, bz, i / 100)
      ray.ray.origin.set(x, 18, z)
      const hits = ray.intersectObject(root)
      const y = hits[0]?.point.y
      expect(y).toBeGreaterThan(low)
      expect(y).toBeLessThan(high)
      if (last) expect(Math.abs(y - last)).toBeLessThan(0.09)
      if (i === 50) {
        expect(hits.length).toBeGreaterThanOrEqual(2)
        expect(hits.at(-1)!.point.y).toBeGreaterThan(11.4)
      }
      last = y
    }
  }
  disposeGroup(root)
})

it('joins the side path to the approach and switches off both bridges in the distance', () => {
  const { root, at } = bridges()
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  let last = 13.56
  for (let i = -50; i <= 120; i++) {
    if (i < 0) ray.ray.origin.set(mix(3228.8, 3223.1, -i / 50), 18, mix(-1337.6, -1336.1, -i / 50))
    else ray.ray.origin.set(mix(3228.8, 3240.8, i / 120), 18, mix(-1337.6, -1332.85, i / 120))
    const y = ray.intersectObject(root)[0]?.point.y
    expect(Math.abs(y - last), String(i)).toBeLessThan(0.06)
    last = y
  }
  expect(last).toBeCloseTo(field.ground(3240.8, -1332.85) + 0.054, 1)
  at(2744)
  expect(cost(root).draws).toBeLessThanOrEqual(4)
  at(5200)
  expect(cost(root).draws).toBe(0)
  disposeGroup(root)
})
