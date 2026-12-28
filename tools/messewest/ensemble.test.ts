import { readFileSync } from 'node:fs'
import { Box3, Mesh, Points, Raycaster, Triangle, Vector3 } from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMesseWest, exclusions, treeExclusions } from '../../src/messewest'
import { Circuit } from '../../src/world/course'
import type { Stage } from '../../src/world/renderer'
import { passages } from '../clearance/passages'

// A few publicly modelled approach points for the self-contained smoke test.
// HAVEL_COURSE exercises every segment of the exported course on the build host.
const sample = [
  [781, -1958],
  [860, -1896],
  [929, -1822],
  [979, -1735],
  [1008, -1643],
  [1031, -1545],
  [1055, -1447],
  [1089, -1352],
  [1127, -1258],
  [1172, -1173],
  [1237, -1096],
  [1277, -1066],
  [1321, -1042.1],
  [1367, -1021.8],
  [1414, -1001.3],
  [1458, -978],
  [1474, -956],
  [1471, -938],
  [1440, -898],
  [1351, -776],
  [664, 121],
  [-1900, 100],
].map(([x, z]) => ({ x, y: 26, z }))
const points = process.env.HAVEL_COURSE
  ? JSON.parse(readFileSync(process.env.HAVEL_COURSE, 'utf8')).route
  : sample
const loop = new Circuit('city', 'Geometrieprobe', points, [{ name: 'Start', index: 0 }])

describe('Messe West', () => {
  let model: Stage
  const get = (name: string) => model.root.getObjectByName(name) as Mesh
  beforeEach(() => {
    model = createMesseWest(loop, () => 26)
    model.root.updateMatrixWorld()
  })
  afterEach(() => model.dispose())

  it('matches the tower, arena, stand and footbridge at their surveyed anchors', () => {
    const tower = get('Berliner Funkturm')
    const bounds = new Box3().setFromObject(tower)
    expect(bounds.max.y - 26).toBeCloseTo(146.78, 2)
    expect(tower.position.toArray()).toEqual([1910.5, 26, -1671.6])
    expect(get('Messe Berlin · Eingang Süd').position.toArray()).toEqual([1328.7, 26, -1267.4])
    const seats = get('AVUS-Tribüne')
    const corner = seats.localToWorld(new Vector3(120.27, 0, 5))
    expect(corner.distanceTo(new Vector3(1502.6, 26, -960.7))).toBeLessThan(0.35)
    const station = get('Messe Süd · S-Bahn-Zugang')
    expect(
      station.localToWorld(new Vector3(0, 0, 54.7)).distanceTo(new Vector3(1344.3, 26, -953.9)),
    ).toBeLessThan(0.65)
    const ray = new Raycaster()
    model.update(1365, -1019, 3)
    for (const z of [18, 23, 44, 48, 52]) {
      const start = station.localToWorld(new Vector3(0, -10, z))
      ray.set(start, new Vector3(0, 1, 0))
      expect(ray.intersectObject(station)[0].point.y).toBeCloseTo(25.35, 2)
    }
  })

  it('keeps the riding corridor clear even below grade, and isolates the tree windows', () => {
    const hit = passages(loop, { left: 5.5, right: 5.5, floor: -28, height: 180 })
    expect(hit(model.root)).toEqual([])
    expect(exclusions.every((x) => x.radius >= 2 && x.radius <= 3)).toBe(true)
    expect(treeExclusions.every((x) => !exclusions.includes(x))).toBe(true)
    expect(exclusions.every((e) => Math.hypot(e.x - 1340.5, e.z + 946.4) > e.radius + 10)).toBe(true)
  })

  it('keeps the restaurant and the mast in sight on the approach and above the portal', () => {
    const tower = get('Berliner Funkturm')
    const portal = get('Messe Berlin · Eingang Süd')
    const ray = new Raycaster()
    const first = (x: number, z: number, destination: Vector3) => {
      const eye = new Vector3(x, 28, z)
      model.update(x, z, 0)
      ray.set(eye, destination.sub(eye).normalize())
      return ray.intersectObjects(
        model.root.children.filter((m) => m.visible),
        false,
      )[0]?.object
    }
    expect(first(812, -1932, tower.localToWorld(new Vector3(0, 53, 0)))).toBe(tower)
    expect(first(1196, -1147, tower.localToWorld(new Vector3(0, 146.5, 0)))).toBe(tower)
    expect(first(1196, -1147, portal.localToWorld(new Vector3(0, 19, 38.9)))).toBe(portal)
    expect(model.lamps).toHaveLength(9)
  })

  it('has finite attributes, complete nondegenerate faces and compact shared buffers', () => {
    const tri = new Triangle()
    let bytes = 0,
      triangles = 0
    const invalid: string[] = []
    for (const part of model.root.children) {
      const { geometry: g } = part as Mesh
      const p = g.getAttribute('position'),
        index = g.getIndex()!
      for (const attr of Object.values(g.attributes)) {
        expect(attr.count).toBe(p.count)
        expect(attr.array.every(Number.isFinite)).toBe(true)
        bytes += attr.array.byteLength
      }
      bytes += index.array.byteLength
      triangles += index.count / 3
      expect(index.count % 3).toBe(0)
      for (let j = 0; j < index.count; j += 3) {
        tri.a.fromBufferAttribute(p, index.getX(j))
        tri.b.fromBufferAttribute(p, index.getX(j + 1))
        tri.c.fromBufferAttribute(p, index.getX(j + 2))
        if (!(tri.getArea() > 1e-8)) invalid.push(part.name + ' #' + j / 3)
      }
    }
    expect(invalid).toEqual([])
    expect(triangles).toBeLessThan(35000)
    expect(bytes).toBeLessThan(3_500_000)
  })

  it('reduces draw ranges, keeps the approach skyline and releases all owned resources once', () => {
    const tower = get('Berliner Funkturm')
    const light = tower.children[0] as Points
    expect(light.visible).toBe(false)
    model.setDusk?.(true)
    expect(light.visible).toBe(true)
    const budget = (x: number, z: number) => {
      model.update(x, z, 2)
      let calls = 0,
        triangles = 0
      model.root.traverseVisible((node) => {
        if (node instanceof Mesh) {
          calls += node.castShadow ? 2 : 1
          triangles += node.geometry.drawRange.count / 3
        } else if (node instanceof Points) calls++
      })
      return { calls, triangles }
    }
    const near = budget(1320, -1042)
    expect(near.calls).toBeLessThanOrEqual(12)
    expect(near.triangles).toBeGreaterThan(10000)
    let peak = 0
    for (const { x, z } of loop.points) peak = Math.max(peak, budget(x, z).calls)
    expect(peak).toBeLessThanOrEqual(12)
    const approach = budget(812, -1932)
    // Tower, beacons, hub27 and CityCube, plus the rail yard with its fence.
    expect(approach.calls).toBeLessThanOrEqual(5)
    expect(approach.triangles).toBeLessThan(near.triangles)
    expect(tower.visible).toBe(true)
    expect(budget(-3650, 1300).calls).toBe(0)
    model.setDusk?.(false)
    expect(light.visible).toBe(false)
    const resources: { dispose(): void }[] = [
      ...model.root.children.map((o) => (o as Mesh).geometry),
      ...[tower.material, light.material].flat(),
      light.geometry,
    ]
    const disposed = resources.map((resource) => vi.spyOn(resource, 'dispose'))
    model.dispose()
    model.dispose()
    model.update(1320, -1042, 3)
    expect(disposed.every((spy) => spy.mock.calls.length === 1)).toBe(true)
    expect(model.root.children).toHaveLength(0)
    expect(model.root.visible).toBe(false)
  })
})
